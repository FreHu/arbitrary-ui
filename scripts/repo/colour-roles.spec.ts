import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Components colour by meaning (`--color-bad`, `--color-warn-soft`; tokens.css defines them), so a
// theme restyles a meaning and not a hue. tokens.css has no variable for a hue: `--color-red-500`
// would draw nothing.
const HUES =
	'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|stone';
const RAW = new RegExp(`(?<![\\w-])--color-(?:${HUES})-\\d+\\b`, 'g');

const root = path.resolve(import.meta.dirname, '../..');

/** Lists `file:line: match` for every raw hue in a package's or a host's sources. */
function rawColours(file: string, text: string): string[] {
	return text
		.split('\n')
		.flatMap((line, i) =>
			[...line.matchAll(RAW)].map((m) => `${file}:${i + 1}: ${m[0]}`)
		);
}

describe('colours', () => {
	it('find a raw hue in a variable', () => {
		expect(
			rawColours(
				'x.svelte',
				'color: var(--color-violet-300);\nbackground: var(--color-bad-tint);'
			)
		).toEqual(['x.svelte:1: --color-violet-300']);
		expect(
			rawColours('x.css', 'color: var(--color-accent-700); --color-ink: #000;')
		).toEqual([]);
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
			rawColours(
				f.replaceAll('\\', '/'),
				readFileSync(path.join(root, f), 'utf8')
			)
		);
		expect(found).toEqual([]);
	});
});
