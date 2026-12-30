// A text its cell cuts opens one way: the arrow before it, and all of it in the row below.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { dragSideways, openHeadingMenu, settled, show } from '../table-testing';

const fits =
	'Labels, formats, hidden columns and charts; saved beside the file as name.aui.json';
/** Holds three lines, short of the four that count as long whatever the column's width. */
const cut =
	'Three lines of it:\nLabels and formats\nhidden columns and charts, saved beside the file';
const long = 'Words of prose, which go on. '.repeat(30).trim();

const td = (row: number, key: string) =>
	document.querySelectorAll<HTMLElement>(
		`.au-table tbody .au-td[data-key="${key}"]`
	)[row];
const arrow = (cell: Element) =>
	cell.querySelector<HTMLButtonElement>(
		'[data-cut] > .au-open-below, .au-open-below.au-shown'
	);
const below = () =>
	[...document.querySelectorAll('.open-cell')].map((e) =>
		e.textContent?.trim()
	);
/** Finds where a cell's text starts, across the page. */
const textLeft = (cell: Element) => {
	const range = document.createRange();
	range.selectNodeContents(cell.querySelector('.au-text')!);
	return range.getClientRects()[0].left;
};

/** Shows a long text its column cuts, beside a short one. */
async function showLong() {
	const rows = [
		{ id: 1, see: long },
		{ id: 2, see: 'Short.' }
	];
	await show(rows, { see: { width: 300 } });
	await expect.poll(() => arrow(td(0, 'see'))).toBeTruthy();
}

describe("a table cell's long text", () => {
	it('has one kind of arrow, whatever its length, and none where all of it shows', async () => {
		await show(
			[
				{ do: 1, see: fits },
				{ do: 2, see: cut },
				{ do: 3, see: long },
				{ do: 4, see: 'Short.' }
			],
			{ see: { width: 420 } }
		);
		await expect
			.poll(() => [0, 1, 2, 3].map((i) => !!arrow(td(i, 'see'))))
			.toEqual([false, true, true, false]);
		const [a, b] = [1, 2].map((i) => arrow(td(i, 'see'))!);
		expect(a.className).toBe(b.className);
		// The texts line up, with an arrow or without.
		const lefts = [0, 1, 2, 3].map((i) => Math.round(textLeft(td(i, 'see'))));
		expect(new Set(lefts).size).toBe(1);

		const height = td(1, 'see').offsetHeight;
		a.click();
		await expect.poll(below).toEqual([cut]);
		expect(a.getAttribute('aria-expanded')).toBe('true');
		// Nothing unfolds in the cell.
		expect(td(1, 'see').offsetHeight).toBe(height);
		b.click();
		await expect.poll(below).toEqual([cut, long]);
		a.click();
		await expect.poll(below).toEqual([long]);
	});

	it('gives the arrow the cell’s height and 24 px', async () => {
		await showLong();
		const box = arrow(td(0, 'see'))!.getBoundingClientRect();
		expect(box.width).toBeGreaterThanOrEqual(24);
		expect(box.height).toBeGreaterThanOrEqual(td(0, 'see').clientHeight - 1);
		// Beside the text, not over it.
		expect(box.right).toBeLessThanOrEqual(textLeft(td(0, 'see')) + 0.5);
	});

	it('follows the column’s width, the text staying where it is', async () => {
		await show([
			{ see: fits, note: 'x' },
			{ see: 'Short.', note: 'y' }
		]);
		await settled();
		expect(arrow(td(0, 'see'))).toBeNull();
		const left = textLeft(td(0, 'see'));
		const grip = document.querySelector('thead th[data-key="see"] .au-resize')!;
		dragSideways(grip, -400);
		await expect.poll(() => !!arrow(td(0, 'see'))).toBe(true);
		expect(textLeft(td(0, 'see'))).toBeCloseTo(left, 1);
		dragSideways(grip, 400);
		await expect.poll(() => !!arrow(td(0, 'see'))).toBe(false);
		expect(textLeft(td(0, 'see'))).toBeCloseTo(left, 1);
	});

	it('opens from anywhere in the cell where nothing can be changed, and not from a drag', async () => {
		await showLong();
		const text = td(0, 'see').querySelector<HTMLElement>('.au-text')!;
		expect(getComputedStyle(text).cursor).toBe('pointer');
		await userEvent.click(text);
		await expect.poll(below).toEqual([long]);
		await userEvent.click(text);
		await expect.poll(below).toEqual([]);

		const at = text.getBoundingClientRect();
		const send = (type: string, x: number) =>
			text.dispatchEvent(
				new MouseEvent(type, {
					bubbles: true,
					detail: 1,
					clientX: at.left + x,
					clientY: at.top + 5
				})
			);
		send('mousedown', 5);
		send('mouseup', 80);
		send('click', 80);
		await settled();
		expect(below()).toEqual([]);
	});

	it('opens from the keyboard: Enter on the table’s cursor cell', async () => {
		await show(
			[
				{ id: 1, tags: { a: { b: 1 } }, see: long },
				{ id: 2, tags: { a: { b: 2 } }, see: 'Short.' }
			],
			{ see: { width: 300 } }
		);
		await expect.poll(() => arrow(td(0, 'see'))).toBeTruthy();
		document.querySelector<HTMLElement>('.au-table')!.focus();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{Enter}');
		await expect.poll(below).toEqual([long]);
		await userEvent.keyboard('{Enter}');
		await expect.poll(below).toEqual([]);
	});

	it('opens in every row that cuts it from Expand all, on the next page too, but where you closed it', async () => {
		// The same text in every row: a page's cells are reused for the next one's.
		await show(
			Array.from({ length: 30 }, (_, i) => ({
				id: i,
				see: i % 2 ? cut : 'Short.'
			})),
			{ see: { width: 420 } }
		);
		await expect.poll(() => arrow(td(1, 'see'))).toBeTruthy();
		const choose = async (item: string) => {
			await openHeadingMenu('See');
			await page
				.getByRole('menuitemradio', { name: item, exact: true })
				.click({ timeout: 3000 });
		};
		await choose(t('menu.expand'));
		await expect.poll(() => below().length).toBe(12);
		arrow(td(1, 'see'))!.click();
		await expect.poll(() => below().length).toBe(11);
		const turn = (name: string) =>
			page.getByRole('button', { name }).first().click();
		await turn(t('table.nextPage'));
		await expect.poll(() => below().length).toBe(3);
		await turn(t('table.previousPage'));
		await expect.poll(() => below().length).toBe(11);
		await choose(t('menu.expand'));
		await expect.poll(() => below().length).toBe(12);
		await choose(t('menu.collapse'));
		await expect.poll(() => below().length).toBe(0);
		await turn(t('table.nextPage'));
		await settled();
		expect(below()).toEqual([]);
	});
});
