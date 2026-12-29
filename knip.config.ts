// What `npm run unused` counts as used: whatever is reached from the entry points below, which are each
// app's, the specs, and the scripts run by hand. The packages are private, so an export of theirs that
// nothing here imports is unused (`includeEntryExports`), though `exports` in their package.json names
// every file (`--include-subpath-exports`, in scripts/unused.ts).
import type { KnipConfig } from 'knip';
import { parse } from 'svelte/compiler';

/** Gives a component's scripts whole, read by Svelte's own parser: knip's regex loses some `import()`s. */
function scripts(text: string): string {
	const { instance, module, fragment } = parse(text, { modern: true });
	/** Gives the text a node covers: the parser's types leave the places out of some nodes. */
	const textOf = (node: unknown) => {
		if (!node) return '';
		const { start, end } = node as { start: number; end: number };
		return text.slice(start, end);
	};
	return [
		textOf(module?.content),
		// An instance's exports are its methods, called through bind:this: no import to look for.
		textOf(instance?.content).replace(
			/^\s*export (?=async |const |function )/gm,
			''
		),
		...(textOf(fragment).match(/\bimport\(\s*['"][^'"]+['"]\s*\)/g) ?? [])
	].join(';\n');
}

export default {
	include: ['files', 'exports', 'types', 'dependencies'],
	// Named where knip doesn't look: fonts in a stylesheet, tools started by their path.
	ignoreDependencies: [
		'@fontsource-variable/inter',
		'@fontsource-variable/jetbrains-mono',
		'@vscode/vsce',
		'@typescript/native',
		'jscpd'
	],
	ignoreIssues: {
		// The changelog skill names the list.
		'packages/core/src/changelog/changelog.ts': ['exports'],
		// Copied whole from annotated-screenshots.
		'scripts/screenshots/lib/*.mjs': ['exports']
	},
	ignoreExportsUsedInFile: true,
	compilers: { svelte: scripts },
	workspaces: {
		'.': {
			entry: [
				'scripts/*.ts',
				'scripts/iphone/{pages,simulator}.ts',
				'scripts/screenshots/scenes/*.ts',
				'scripts/repo/*.spec.ts',
				'plugins/*/evals/**/*.mjs'
			],
			project: ['scripts/**/*.{ts,js,mjs}', 'plugins/**/*.mjs']
		},
		'packages/*': {
			entry: ['src/**/*.{spec,bench}.ts', 'scripts/*.{ts,mjs}'],
			project: ['{src,scripts}/**/*.{ts,js,mjs,svelte}'],
			includeEntryExports: true
		},
		'apps/*': {
			entry: ['src/**/*.spec.ts', 'scripts/*.ts'],
			project: ['{src,scripts}/**/*.{ts,svelte}']
		},
		'apps/chrome': {
			entry: ['src/**/*.spec.ts', '*.html', 'public/*.js'],
			project: ['src/**/*.{ts,svelte}', 'public/*.js']
		},
		'apps/dsh': {
			entry: ['src/**/*.spec.ts', 'src/{client,host}.ts', 'scripts/*.ts'],
			project: ['{src,scripts}/**/*.ts']
		},
		'apps/orca': {
			// vite.config.ts puts the no-*.ts files in other modules' places, by path.
			entry: ['src/**/*.spec.ts', 'src/no-*.ts'],
			project: ['src/**/*.ts']
		},
		'apps/vscode': {
			entry: [
				'src/**/*.spec.ts',
				'ui-tests/*.uitest.ts',
				'ui-tests/{timings,markdown-links-walkthrough}.ts'
			],
			project: ['{src,ui-tests}/**/*.ts']
		},
		'apps/web': {
			entry: ['src/**/*.spec.ts', 'src/kit-testing/*.ts'],
			project: ['src/**/*.{ts,svelte}']
		}
	}
} satisfies KnipConfig;
