// A pinned cell is opaque, to cover what scrolls under it, and still shows the color of the cells
// beside it: on the page, in a card, on a group's line, in an opened row, under the pointer.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { bodyRows, show, table } from '../table-testing';

/** Holds an editor theme's background, far from the viewer's own in light and dark. */
const CANVAS = { light: '#f3e2b8', dark: '#3b1f4a' };

/** Paints `colors` over each other, the first at the bottom, and reads what shows. */
function painted(colors: string[]): number[] {
	const g = document
		.createElement('canvas')
		.getContext('2d', { willReadFrequently: true })!;
	for (const c of colors) {
		g.fillStyle = c;
		g.fillRect(0, 0, 1, 1);
	}
	return [...g.getImageData(0, 0, 1, 1).data];
}

/** Lists the background colors from the preview's root down to `el`, over the theme's own. */
function layers(el: Element): string[] {
	const out: string[] = [];
	for (let e: Element | null = el; e; e = e.parentElement) {
		out.unshift(getComputedStyle(e).backgroundColor);
		if (e.matches('.au-root')) break;
	}
	return [canvas, ...out];
}

let canvas = '';

/** Expects the row's pinned cells opaque, and the color of its other cells to a rounding step. */
function expectOneColor(row: Element) {
	const cells = [...row.querySelectorAll(':scope > :is(td, th)')];
	const pinned = cells.filter((td) => td.matches('.pinned'));
	const others = cells.filter((td) => !td.matches('.pinned'));
	expect(pinned.length).toBeGreaterThan(0);
	expect(others.length).toBeGreaterThan(0);
	const beside = painted(layers(others[0]));
	for (const td of pinned) {
		expect(painted([getComputedStyle(td).backgroundColor])[3]).toBe(255);
		const own = painted(layers(td));
		const off = Math.max(...own.map((v, i) => Math.abs(v - beside[i])));
		expect(off, `${own} beside ${beside}`).toBeLessThanOrEqual(1);
	}
}

const compared = {
	staging: {
		name: 'Shop',
		terms: 'Goods are returned within a month. '.repeat(20)
	},
	production: {
		name: 'Store',
		terms: 'Goods are returned within a week. '.repeat(20)
	}
};
const orders = [
	{ id: 1, city: 'Brno', total: 5 },
	{ id: 2, city: 'Brno', total: 7 },
	{ id: 3, city: 'Praha', total: 9 }
];

describe.each(['light', 'dark'] as const)('a pinned cell, %s', (scheme) => {
	let before: string | undefined;
	beforeEach(() => {
		const root = document.documentElement;
		before = root.dataset.colorScheme;
		root.dataset.colorScheme = scheme;
		canvas = CANVAS[scheme];
	});
	afterEach(() => {
		document.documentElement.dataset.colorScheme = before;
	});
	/** Puts the theme's background under the viewer, as VS Code's preview page does. */
	const themed = () =>
		document
			.querySelector<HTMLElement>('.au-root')!
			.style.setProperty('--color-canvas', canvas);
	const leaf = () => bodyRows().find((r) => r.matches('.au-row'))!;

	it('has the color of its row on the page, and under the pointer', async () => {
		await show(compared);
		themed();
		expectOneColor(leaf());
		await userEvent.hover(leaf().querySelector('.au-td[data-key="staging"]')!);
		await expect.poll(() => leaf().matches(':hover')).toBe(true);
		expectOneColor(leaf());
	});

	it('has the color of the card its table is in', async () => {
		await show(
			{ name: 'Shop', orders },
			{ 'orders[].id': { pinned: 'start' } }
		);
		themed();
		expect(table().closest('.au-section.card')).not.toBeNull();
		expectOneColor(leaf());
	});

	it('has the color of its group’s line', async () => {
		await show(
			[
				{ path: 'docs/a.md', size: 10 },
				{ path: 'docs/b.md', size: 20 }
			],
			{
				$: { tree: columnKey('path') },
				path: { pinned: 'start' },
				size: { aggregate: 'sum' }
			}
		);
		themed();
		expectOneColor(
			table().querySelector('td.group-cell.pinned')!.closest('tr')!
		);
	});

	it('has the color of the opened row it is in', async () => {
		await show(compared);
		themed();
		await userEvent.click(table().querySelector('.au-open-below')!);
		const opened = () => table().querySelector('td.opened')?.closest('tr');
		await expect.poll(opened).toBeTruthy();
		expectOneColor(opened()!);
	});
});
