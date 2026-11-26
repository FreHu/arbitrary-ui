import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Components color by role (`--color-bad`, `--color-warn-soft`; tokens.css mixes them from a few
// colors a theme sets), so a theme restyles a meaning and not a hue. tokens.css has no scale of
// steps: `--color-red-500` or `--color-accent-700` would draw nothing.
const RAW = /(?<![\w-])--color-[a-z]+-\d+\b/g;

const root = path.resolve(import.meta.dirname, '../..');

/** Lists `file:line: match` for every raw hue in a package's or a host's sources. */
function rawColors(file: string, text: string): string[] {
	return text
		.split('\n')
		.flatMap((line, i) =>
			[...line.matchAll(RAW)].map((m) => `${file}:${i + 1}: ${m[0]}`)
		);
}

describe('colors', () => {
	it('find a step of a scale in a variable', () => {
		expect(
			rawColors(
				'x.svelte',
				'color: var(--color-violet-300);\nbackground: var(--color-bad-tint);'
			)
		).toEqual(['x.svelte:1: --color-violet-300']);
		expect(
			rawColors('x.css', 'color: var(--color-accent-700); --color-ink: #000;')
		).toEqual(['x.css:1: --color-accent-700']);
		expect(rawColors('x.css', 'color: var(--color-accent-soft);')).toEqual([]);
	});

	it('come from roles in components, stylesheets and hosts', () => {
		const files = globSync(
			'{packages,apps}/*/src/**/*.{svelte,ts,css,html,js}',
			{
				cwd: root,
				exclude: (f) => /\.spec\.ts$|[\\/]node_modules[\\/]/.test(f)
			}
		).concat(globSync('apps/chrome/public/*.{js,html}', { cwd: root }));
		const found = files.flatMap((f) =>
			rawColors(
				f.replaceAll('\\', '/'),
				readFileSync(path.join(root, f), 'utf8')
			)
		);
		expect(found).toEqual([]);
	});
});
