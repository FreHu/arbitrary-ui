import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// `var(--color-text)` with nothing named so draws nothing, and no tool says it: the declaration falls
// away as the page is drawn. So each `var()` either names a variable we set, or says what to
// draw without it. That is also what tells a host's variables (`--vscode-…`) and a theme author's from a
// mistake: we can't count on theirs, so they have a fallback.

const root = path.resolve(import.meta.dirname, '../..');

interface Source {
	file: string;
	text: string;
}

/** Takes the comments out, their line breaks left, so a line keeps its number. */
const withoutComments = (text: string) =>
	text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/.*$/gm, (c) =>
		c.replace(/[^\n]/g, '')
	);

/**
 * Matches a variable set: in CSS or a style attribute (`--x: 1px`), Svelte's `style:--x`, `@property --x`, and
 * a script's `setProperty('--x', …)` or `{ '--x': … }`. A name may be put together: `--scale-${tone}`.
 */
const SET =
	/(?:style:|@property\s+|setProperty\(\s*['"`])(--[\w-]+)|(?<![\w-])(--[\w-]+)['"`]?\s*:/g;

/** Matches a variable read, and what follows its name: `)` where it has no fallback, `$` where the name goes on. */
const READ =
	/(?:\bvar\(\s*|getPropertyValue\(\s*['"`])(--[\w-]+)['"`]?\s*([,)$])/g;

/** Names where a source is from: `packages`, or its app. A package can't count on what an app sets. */
const home = (file: string) => /^(?:packages|apps\/[^/]+)/.exec(file)![0];

/** Lists `file:line: name` for every variable read that nothing sets and that has no fallback. */
function undefinedVariables(sources: Source[]): string[] {
	const read = sources.map((s) => ({ ...s, text: withoutComments(s.text) }));
	const sets = new Map<string, Set<string>>();
	for (const { file, text } of read)
		for (const m of text.matchAll(SET)) {
			const at = home(file);
			if (!sets.has(at)) sets.set(at, new Set());
			sets.get(at)!.add(m[1] ?? m[2]);
		}
	return read.flatMap(({ file, text }) => {
		const known = [
			...(sets.get('packages') ?? []),
			...(sets.get(home(file)) ?? [])
		];
		return [...text.matchAll(READ)]
			.filter(([, name, next]) =>
				next === '$'
					? !known.some((k) => k.startsWith(name))
					: next === ')' && !known.includes(name)
			)
			.map(
				(m) => `${file}:${text.slice(0, m.index).split('\n').length}: ${m[1]}`
			);
	});
}

describe('CSS variables', () => {
	it('are found missing in a stylesheet, a component and a string', () => {
		const css = { file: 'packages/a/x.css', text: ':root { --ink: #000; }' };
		const missing = (file: string, text: string) =>
			undefinedVariables([css, { file, text }]);
		expect(missing('packages/a/y.css', 'a {\n\tcolor: var(--inc);\n}')).toEqual(
			['packages/a/y.css:2: --inc']
		);
		expect(
			missing('packages/a/Y.svelte', '<i style="color: var(--inc)"></i>')
		).toEqual(['packages/a/Y.svelte:1: --inc']);
		expect(missing('packages/a/y.ts', 'fill = `var(--shade-${n})`')).toEqual([
			'packages/a/y.ts:1: --shade-'
		]);
		expect(missing('packages/a/y.css', 'a { color: var(--ink); }')).toEqual([]);
		expect(missing('packages/a/y.css', '/* var(--inc) */')).toEqual([]);
	});

	it('of a host or a theme need a fallback, itself ours or a value', () => {
		const missing = (text: string) =>
			undefinedVariables([{ file: 'packages/a/x.css', text }]);
		expect(missing('a { color: var(--vscode-ink, #000); }')).toEqual([]);
		expect(missing('a { color: var(--vscode-ink, var(--inc)); }')).toEqual([
			'packages/a/x.css:1: --inc'
		]);
	});

	it('that an app sets don’t count for a package', () => {
		const app = { file: 'apps/web/x.css', text: ':root { --bar: 1px; }' };
		const reads = (file: string) =>
			undefinedVariables([app, { file, text: 'a { top: var(--bar); }' }]);
		expect(reads('packages/a/x.css')).toEqual(['packages/a/x.css:1: --bar']);
		expect(reads('apps/orca/x.css')).toEqual(['apps/orca/x.css:1: --bar']);
		expect(reads('apps/web/y.css')).toEqual([]);
	});

	it('are each set somewhere, or have a fallback', () => {
		const sources = globSync(
			[
				'{packages,apps}/*/src/**/*.{svelte,ts,css,html,js}',
				'apps/*/{public,demo}/**/*.{js,css,html}',
				'apps/*/*.html'
			],
			{
				cwd: root,
				exclude: (f) => /\.spec\.ts$|-testing\.|[\\/]node_modules[\\/]/.test(f)
			}
		).map((f) => ({
			file: f.replaceAll('\\', '/'),
			text: readFileSync(path.join(root, f), 'utf8')
		}));
		expect(sources.length).toBeGreaterThan(0);
		expect(undefinedVariables(sources)).toEqual([]);
	});
});
