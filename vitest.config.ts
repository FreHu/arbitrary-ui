// Runs every package's specs from one place: `npm test` here, `--project <name>` for one package's node
// specs, `--project browser <path>` for its rendering specs.
// Pure TypeScript specs (`*.spec.ts`) run in node; specs that render (`*.svelte.spec.ts`) in
// headless Chromium. The web app's specs use the Svelte plugins alone, without SvelteKit, which
// wants to be started from the app's own folder.
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { componentPlugins as plugins } from './scripts/vite-common.ts';
import RunLogReporter from './scripts/lib/run-log-reporter.ts';

// Lets specs in node and in Chromium tell a CI run (timing-testing.ts skips wall-clock budgets there).
process.env.VITE_CI ??= process.env.CI ? '1' : '';

/**
 * Lists the viewer's specs that only build tables and read them, never change one: compiled as the
 * page's code is (`svelteRunes`), a table is worked out once, not at every read, which takes a tenth
 * of the time. They run as `viewer-report`, which `--project viewer` includes (viewerIsBoth). A spec that
 * changes a table's state stays in `viewer`: Node has the server's `svelte/reactivity`, whose maps tell
 * compiled client code nothing.
 */
const READS_TABLES = [
	'src/as-its-column.spec.ts',
	'src/column-types.spec.ts',
	'src/one-scale.spec.ts',
	'src/union.spec.ts',
	'src/converted-amounts.spec.ts',
	'src/random-columns.spec.ts',
	'src/report.spec.ts',
	'src/text-amounts.spec.ts'
];

const node = (name: string, root: string, specs = 'src', asClient = false) => ({
	plugins: [
		...plugins(asClient),
		// Vitest keeps compiled modules by a project's folder and its plugins' names, not their options:
		// without a name of its own, a client project gets the server code of another on that folder.
		...(asClient ? [{ name: 'runes-as-client' }] : [])
	],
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

type NodeProject = ReturnType<typeof node>;
/** Leaves `specs` out of a project, for another to run. */
const without = (p: NodeProject, specs: string[]): NodeProject => ({
	...p,
	test: { ...p.test, exclude: [...p.test.exclude, ...specs] }
});
/** Has a project run `specs` alone. */
const only = (p: NodeProject, specs: string[]): NodeProject => ({
	...p,
	test: { ...p.test, include: specs }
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

/**
 * Has `--project viewer` run `viewer-report` too, and `--project '!viewer'` leave both out: they are one
 * package's specs. Vitest puts the command line's filter in the config before it picks the projects, though its
 * types leave it out.
 */
const viewerIsBoth: Plugin = {
	name: 'viewer-is-both',
	config({ test }) {
		const { project = [] } = (test ?? {}) as { project?: string | string[] };
		const more = [project]
			.flat()
			.filter((p) => p === 'viewer' || p === '!viewer')
			.map((p) => `${p}-report`);
		return { test: { project: more } as object };
	}
};

export default defineConfig({
	plugins: [viewerIsBoth],
	test: {
		expect: { requireAssertions: true },
		// Each run's time, where it went and on what machine, in run-log/runs.ndjson (docs/testing.md).
		reporters: ['default', new RunLogReporter()],
		projects: [
			node('core', 'packages/core'),
			without(node('viewer', 'packages/viewer'), READS_TABLES),
			only(node('viewer-report', 'packages/viewer', 'src', true), READS_TABLES),
			node('music', 'packages/music'),
			node('images', 'packages/images'),
			node('video', 'packages/video'),
			node('pdf', 'packages/pdf'),
			node('math', 'packages/math'),
			node('diagrams', 'packages/diagrams'),
			node('spreadsheets', 'packages/spreadsheets'),
			node('parquet', 'packages/parquet'),
			// Its specs only read what they build: see READS_TABLES.
			node('shipped', 'packages/shipped', 'src', true),
			node('examples', 'packages/examples'),
			node('node', 'packages/node'),
			node('web', 'apps/web'),
			node('vscode', 'apps/vscode'),
			node('orca', 'apps/orca'),
			node('chat', 'apps/chat'),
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
