import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Components colour by meaning (`text-bad`, `bg-warn-soft`; layout.css defines them), so a theme
// restyles a meaning and not a hue. A hue straight from Tailwind's palette is out of a theme's reach.
const HUES =
	'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|stone';
const RAW = new RegExp(
	`(?<![\\w-])(?:(?:text|bg|border|ring|fill|stroke|outline|decoration|divide|accent|caret|from|via|to|shadow|placeholder)(?:-[xytrbl])?-(?:${HUES})-\\d+|--color-(?:${HUES})-\\d+)\\b`,
	'g'
);

const root = path.resolve(import.meta.dirname, '../../../..');

/** `file:line: match` for every raw hue in a package's or a host's sources. */
function rawColours(file: string, text: string): string[] {
	return text
		.split('\n')
		.flatMap((line, i) =>
			[...line.matchAll(RAW)].map((m) => `${file}:${i + 1}: ${m[0]}`)
		);
}

describe('colours', () => {
	it('find a raw hue in a class, an @apply or a variable', () => {
		expect(
			rawColours(
				'x.svelte',
				'<p class="text-red-700 dark:bg-amber-950/40">\n@apply ring-emerald-600/20;\ncolor: var(--color-violet-300);'
			)
		).toEqual([
			'x.svelte:1: text-red-700',
			'x.svelte:1: bg-amber-950',
			'x.svelte:2: ring-emerald-600',
			'x.svelte:3: --color-violet-300'
		]);
		expect(
			rawColours('x.svelte', 'text-bad bg-warn-soft ring-good-600/20 text-ink')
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
