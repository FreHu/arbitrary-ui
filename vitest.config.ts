// Runs every package's specs from one place: `npm test` here, `--project <name>` for one package's node
// specs, `--project browser <path>` for its rendering specs.
// Pure TypeScript specs (`*.spec.ts`) run in node; specs that render (`*.svelte.spec.ts`) in
// headless Chromium. The web app's specs use the Svelte plugins alone, without SvelteKit, which
// wants to be started from the app's own folder.
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { componentPlugins as plugins } from './scripts/vite-common.ts';
import RunLogReporter from './scripts/lib/run-log-reporter.ts';

// Lets specs in node and in Chromium tell a CI run (timing-testing.ts skips wall-clock budgets there).
process.env.VITE_CI ??= process.env.CI ? '1' : '';

const node = (name: string, root: string, specs = 'src', asClient = false) => ({
	plugins: plugins(asClient),
	root,
	// Binary examples a spec reads whole (`?inline`), which Vite doesn't know as assets.
	assetsInclude: ['**/*.xlsx', '**/*.parquet'],
	test: {
		name,
		environment: 'node' as const,
		// Vitest empties CSS imports in node, `?raw` ones too: a theme's text names it.
		css: { include: [/\.theme\.css/] },
		include: [`${specs}/**/*.{test,spec}.{js,ts}`],
		exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
	}
});

/** Runs every package's rendering specs in one Chromium, which takes one port. */
const browser = {
	plugins: plugins(),
	// Scans every component and worker for dependencies before the first spec, beside the spec files
	// vitest scans. A dependency Vite finds only mid-run makes it reload every spec's page, and on a
	// cold cache (CI, a changed lockfile) whole spec files then fail to load. The spec files alone miss
	// two kinds of import:
	// - the `import()` in a component's `<script module>` when the component has a snippet
	//   (`Value.svelte`'s lazy views): Vite reads such a script for its static imports only.
	// - a worker (`./x.worker?worker&inline`): Vite doesn't follow an import with a query.
	optimizeDeps: {
		entries: [
			'{packages,apps}/*/src/**/*.svelte',
			'{packages,apps}/*/src/**/*.worker.ts'
		]
	},
	// SvelteKit's modules, for the app page's spec: stand-ins that use the browser's history.
	resolve: {
		alias: Object.fromEntries(
			['navigation', 'paths', 'state'].map((m) => [
				`$app/${m}`,
				fileURLToPath(
					new URL(`apps/web/src/kit-testing/${m}.ts`, import.meta.url)
				)
			])
		)
	},
	test: {
		name: 'browser',
		// A poll waits as long as `expect.element` does (Playwright's default), not vitest's 1 s: work
		// in a worker (select, search, the schema check) takes longer than that to answer while the
		// whole suite runs. A poll that passes still returns the moment it does.
		expect: { poll: { timeout: 15_000 } },
		// After every node project has finished, not beside them: with both at once, their workers and
		// Chromium's pages compete for the CPU, and one or two waits per run ran past their limit, a
		// different spec each time.
		sequence: { groupOrder: 1 },
		browser: {
			enabled: true,
			// A click that finds nothing fails after this long, as a poll does, not at the test's own limit.
			provider: playwright({ actionTimeout: 15_000 }),
			instances: [{ browser: 'chromium' as const, headless: true }]
		},
		// Above the dev server's 5317. Vitest's default, 63315, falls in ranges Windows reserves
		// for Hyper-V, which move at boot. Where it is taken (another worktree's run), Vite moves to
		// the next free port: strictPort stays off.
		api: { port: 5320 },
		setupFiles: ['packages/viewer/src/render/browser-setup.ts'],
		include: ['{packages,apps}/*/src/**/*.svelte.{test,spec}.{js,ts}']
	}
};

export default defineConfig({
	test: {
		expect: { requireAssertions: true },
		// Each run's time, where it went and on what machine, in run-log/runs.ndjson (docs/testing.md).
		reporters: ['default', new RunLogReporter()],
		projects: [
			node('core', 'packages/core'),
			node('viewer', 'packages/viewer'),
			node('music', 'packages/music'),
			node('images', 'packages/images'),
			node('video', 'packages/video'),
			node('pdf', 'packages/pdf'),
			node('math', 'packages/math'),
			node('diagrams', 'packages/diagrams'),
			node('spreadsheets', 'packages/spreadsheets'),
			node('parquet', 'packages/parquet'),
			node('shipped', 'packages/shipped'),
			node('examples', 'packages/examples'),
			node('node', 'packages/node'),
			node('web', 'apps/web'),
			node('vscode', 'apps/vscode'),
			node('orca', 'apps/orca'),
			node('dsh', 'apps/dsh'),
			node('chrome', 'apps/chrome'),
			// Compiled as the command is built: its report reads a whole table's state.
			node('cli', 'apps/cli', 'src', true),
			node('element', 'apps/element'),
			// Checks on the repository's files rather than a package's code, with Node's types.
			// Rooted below the config's folder: rooted at it, a shell that names the drive `d:` (Git
			// Bash's `/d/…`) loads vitest twice, and every spec fails to find its suite.
			node('repo', 'scripts', 'repo'),
			browser
		]
	}
});
