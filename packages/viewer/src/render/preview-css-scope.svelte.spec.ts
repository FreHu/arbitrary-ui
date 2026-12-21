// A file's CSS restyles its own preview only: another viewer on the same page (the web app's Files
// pane) keeps its looks.
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

const rows = [
	{ name: 'a', size: 1 },
	{ name: 'b', size: 2 },
	{ name: 'c', size: 3 }
];

/** Reads how the headings in the `n`th preview on the page are cased. */
const casing = (n: number) => {
	const th = document.querySelectorAll('.au-root')[n]?.querySelector('th');
	return th ? getComputedStyle(th).textTransform : undefined;
};

it("keeps a file's CSS inside its own preview", async () => {
	await render(Preview, { value: rows });
	await render(Preview, {
		value: rows,
		css: '.au-th { text-transform: uppercase; }',
		theme: 'th { text-transform: lowercase; }'
	});
	await expect.poll(() => casing(1)).toBe('uppercase');
	expect(casing(0)).toBe('none');
});
