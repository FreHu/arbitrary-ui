import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// A component's <style> can reach the page before the stylesheet that orders the layers (a host's
// entry imports components first; the <arbitrary-ui> tag's sheet is adopted, so it comes after
// every <style> in its shadow root). Whichever arrives first sets the order, so a component that
// uses a layer declares the order itself (docs/styling.md).
const ORDER = '@layer reset, base, components;';

const root = path.resolve(import.meta.dirname, '../..');

/** Lists the <style> blocks of a component that use a layer but don't open with the order. */
function unordered(file: string, text: string): string[] {
	return [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
		.map((m) => m[1].trim())
		.filter((css) => css.includes('@layer') && !css.startsWith(ORDER))
		.map(() => file);
}

describe('component styles', () => {
	it('find a layered <style> that does not open with the order', () => {
		expect(
			unordered(
				'x.svelte',
				'<style>\n@layer components { .a { color: red } }\n</style>'
			)
		).toEqual(['x.svelte']);
		expect(
			unordered(
				'x.svelte',
				`<style>\n\t${ORDER}\n\t@layer components {}\n</style>`
			)
		).toEqual([]);
		expect(unordered('x.svelte', '<style>.a { color: red }</style>')).toEqual(
			[]
		);
	});

	it('declare the layer order before using a layer', () => {
		const files = globSync('{packages,apps}/*/src/**/*.svelte', {
			cwd: root,
			exclude: (f) => /[\\/]node_modules[\\/]/.test(f)
		});
		const found = files.flatMap((f) =>
			unordered(
				f.replaceAll('\\', '/'),
				readFileSync(path.join(root, f), 'utf8')
			)
		);
		expect(found).toEqual([]);
	});
});
