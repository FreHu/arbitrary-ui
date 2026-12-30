// The chevron in a cell of items or a nested record: it shows whether the cell is open, and is part
// of the cell's one button, so it opens and closes what a click on the cell does.
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { auiOf, show, showDeeplyNested } from '../table-testing';
import { box } from '../find/find-testing';
import { editing } from '../../document/value-edits-testing';

const orders = [
	{
		id: 1,
		region: 'North',
		lines: [{ sku: 'A', qty: 1 }],
		to: { city: 'Brno' }
	},
	{
		id: 2,
		region: 'South',
		lines: [{ sku: 'B', qty: 2 }],
		to: { city: 'Praha' }
	},
	{ id: 3, region: 'South', lines: [], to: { city: 'Ostrava' } }
];

/** Finds the buttons that open a cell: one per cell of items or record. */
const opens = () => [
	...document.querySelectorAll<HTMLButtonElement>('.au-td button.au-expand')
];
/** Finds the button of the cell in column `key` of the first row whose text includes `row`. */
const cellButton = (row: string, key: string) =>
	[...document.querySelectorAll('tr')]
		.find((tr) => tr.textContent?.includes(row))
		?.querySelector<HTMLButtonElement>(
			`.au-td[data-key="${key}"] button.au-expand`
		);
const chevron = (b: Element) => b.querySelector('.au-expand-chevron')!;
/** Reads how far the chevron has turned, once its turn has ended. */
const turn = (b: Element) => getComputedStyle(chevron(b)).rotate;

describe('the chevron in a cell that opens', () => {
	it('shows in every cell of items or record, closed, as part of the cell’s one button', async () => {
		await show(orders, {});
		const buttons = opens();
		// Lines of two rows and every row's record; an empty list has nothing to open.
		expect(buttons).toHaveLength(5);
		for (const b of buttons) {
			expect(chevron(b)).toBeTruthy();
			expect(chevron(b).getAttribute('aria-hidden')).toBe('true');
			expect(b.getAttribute('aria-expanded')).toBe('false');
			expect(b.closest('.au-td')!.querySelectorAll('button')).toHaveLength(1);
		}
		expect(turn(buttons[0])).toBe('none');
	});

	it('opens and closes the cell as a click on its label does, keeping its width', async () => {
		await show(orders, {});
		const b = cellButton('Brno', 'lines')!;
		// The chevron turns without taking more room: a square, laid out before it turns.
		const room = () => {
			const r = chevron(b).getBoundingClientRect();
			return [r.width, r.height];
		};
		const closed = room();

		await userEvent.click(chevron(b));
		await expect.poll(() => b.getAttribute('aria-expanded')).toBe('true');
		await expect.poll(() => turn(b)).toBe('90deg');
		expect(document.querySelector('.open-cell')).toBeTruthy();
		// Near enough: the turn reads 90deg a moment before it ends, and a box not quite turned is a hair taller.
		room().forEach((side, i) => expect(side).toBeCloseTo(closed[i], 1));

		// The label closes it again, and the chevron turns back.
		await userEvent.click(b.querySelector('span:not(.au-bracket)')!);
		await expect.poll(() => b.getAttribute('aria-expanded')).toBe('false');
		await expect.poll(() => turn(b)).toBe('none');

		// The keyboard opens it from the same button.
		b.focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => b.getAttribute('aria-expanded')).toBe('true');
	});

	it('turns open in a group row when its group opens, by click or by a find', async () => {
		await show(orders, auiOf('{ "$": { "groupBy": "region" } }'));
		/** Finds the button that opens group `name`'s items. */
		const group = (name: string) =>
			[...document.querySelectorAll('tr')]
				.find((tr) => tr.querySelector('.au-td')?.textContent?.trim() === name)
				?.querySelector<HTMLButtonElement>('button.au-expand');
		const north = group('North')!;
		expect(chevron(north)).toBeTruthy();
		expect(north.getAttribute('aria-expanded')).toBe('false');

		await userEvent.click(chevron(north));
		await expect
			.poll(() => group('North')?.getAttribute('aria-expanded'))
			.toBe('true');
		await expect.poll(() => turn(group('North')!)).toBe('90deg');

		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await userEvent.fill(box()!, 'praha');
		await expect
			.poll(() => group('South')?.getAttribute('aria-expanded'))
			.toBe('true');
		await expect.poll(() => turn(group('South')!)).toBe('90deg');
	});

	// Cards show a nested value in full, so they have no such cell.
	it('shows in a table split into its lists', async () => {
		const parcels = orders.map((o) => ({
			...o,
			lines: [{ sku: 'A', serials: [{ n: 1 }, { n: 2 }] }]
		}));
		await show(parcels, auiOf('{ "$": { "unnest": ["lines"] } }'));

		expect(opens().length).toBeGreaterThan(0);
		expect(opens().every((b) => chevron(b))).toBe(true);
	});

	it('marks a value nested past the depth shown as one that opens', async () => {
		await showDeeplyNested('end');
		document
			.querySelector<HTMLElement>('.au-td[data-key="deep"] button.au-expand')!
			.click();
		// Opens the sections one level at a time, down to where the depth shown ends.
		for (let i = 0; i < 40 && !document.querySelector('button.deep'); i++) {
			const closed = document.querySelector<HTMLElement>(
				'.open-cell details:not([open]) > summary'
			);
			closed?.click();
			await new Promise((r) => requestAnimationFrame(r));
		}
		const button = document.querySelector('button.deep')!;
		expect(button).toBeTruthy();
		expect(button.getAttribute('aria-expanded')).toBe('false');
		expect(button.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
	});
});

/** Finds the line an element's text stands on. */
function baseline(el: Element): number {
	const probe = document.createElement('span');
	probe.style.cssText = 'display: inline-block; width: 0; height: 0';
	el.append(probe);
	const { bottom } = probe.getBoundingClientRect();
	probe.remove();
	return bottom;
}

describe('the braces and brackets around a cell’s label', () => {
	const text = (v: unknown) => JSON.stringify(v).replaceAll('"', '""');
	const csv = [
		'id,meta,lines',
		...[1, 2, 3].map((id) =>
			[
				id,
				`"${text({ source: 'search', device: 'tablet' })}"`,
				`"${text([{ sku: 'A' }, { sku: 'B' }])}"`
			].join(',')
		)
	].join('\n');

	it.each([
		['a button', false],
		['text to change, with Edit on', true]
	])('stand on the line of their text: %s', async (_, on) => {
		editing(csv, 'orders.csv', on);
		await expect
			.poll(() => document.querySelectorAll('.au-td .au-bracket').length)
			.toBe(12);
		await document.fonts.ready;
		for (const key of ['meta', 'lines']) {
			const cell = document.querySelector(`.au-td[data-key="${key}"]`)!;
			const label = cell.querySelector('.au-bracket')!.parentElement!;
			expect(label.matches('button')).toBe(!on);
			const [open, words, close] = [
				...label.querySelectorAll(':scope > span')
			].map(baseline);
			expect(open).toBeCloseTo(words, 1);
			expect(close).toBeCloseTo(words, 1);
			// The chevron is centered on the capitals, about 5px above the line, give or take a pixel.
			const icon = chevron(cell).getBoundingClientRect();
			const above = words - (icon.top + icon.bottom) / 2;
			expect(above, key).toBeGreaterThan(4);
			expect(above, key).toBeLessThan(6.5);
		}
	});
});
