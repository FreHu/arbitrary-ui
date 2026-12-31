// What is said under a field over a cell shows whole, though the table is a scroll box that ends right there.
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';

const EN = { format: { locale: 'en-US', timeZone: 'UTC' } };
const Z = '2026-06-01T08:00:00Z';
const LONG = 'Leave it with the porter, not at the door. '.repeat(12).trim();

const cell = (row: number, key: string) =>
	document.querySelectorAll<HTMLElement>(`.au-row > .au-td[data-key="${key}"]`)[
		row
	];
const field = () => document.querySelector<HTMLElement>('.rename .field');
const problem = () => document.querySelector<HTMLElement>('.rename .problem');

/** Tells what of `el` the reader can't see: a corner or its middle off the window, or under something else. */
function hidden(el: HTMLElement): string[] {
	const r = el.getBoundingClientRect();
	const points = {
		start: [r.left + 2, r.top + 2],
		end: [r.right - 2, r.bottom - 2],
		middle: [(r.left + r.right) / 2, (r.top + r.bottom) / 2]
	};
	return Object.entries(points)
		.filter(([, [x, y]]) => !el.contains(document.elementFromPoint(x, y)))
		.map(([name]) => name);
}

/** Types a day into the empty cell of `key` in `row`, which its column refuses, and waits for the message. */
async function refused(text: string, row: number, key: string) {
	const shown = editing(text, 'a.csv', true, EN);
	await expect.poll(() => cell(row, key)).toBeTruthy();
	await page.elementLocator(cell(row, key)).click();
	await expect.poll(field).toBeTruthy();
	await userEvent.keyboard('6/20/2026{Enter}');
	await expect.poll(problem).toBeTruthy();
	return shown;
}

describe('on a phone, what is said under a cell’s field', () => {
	beforeEach(() => page.viewport(360, 700));

	it.each([
		['the first row', `id,at,note\n1,,abc\n2,${Z},abc\n3,${Z},abc\n`, 0],
		['the last row', `id,at,note\n1,${Z},abc\n2,${Z},abc\n3,,abc\n`, 2],
		[
			'the last row at the table’s edge',
			`name,city,at\nDaniel Smith,Bratislava,${Z}\nEva Jones,Kosice,${Z}\nKarl Young,Prague,\n`,
			2
		]
	])(
		'shows whole in %s, and leaves the field the keyboard',
		async (_, text, row) => {
			await refused(text, row, 'at');
			const said = problem()!;
			await expect.poll(() => hidden(said)).toEqual([]);
			expect(said.scrollHeight).toBeLessThanOrEqual(said.clientHeight);
			const at = said.getBoundingClientRect();
			expect(at.top).toBeGreaterThanOrEqual(
				field()!.getBoundingClientRect().bottom
			);
			expect(document.activeElement).toBe(field());
			expect(said.getAttribute('role')).toBe('alert');
			expect(field()!.getAttribute('aria-describedby')).toBe(said.id);
		}
	);

	it('goes with the field, away as the table scrolls it out and back with it', async () => {
		// Wide enough that the message has room to move.
		await page.viewport(700, 700);
		const names = Array.from({ length: 14 }, (_, i) => `column ${i}`);
		const wide = `id,at,${names.join()}\n1,,${names.join()}\n2,${Z},${names.join()}\n`;
		await refused(wide, 0, 'at');
		const gap = () =>
			problem()!.getBoundingClientRect().left
			- field()!.getBoundingClientRect().left;
		await expect.poll(() => hidden(problem()!)).toEqual([]);
		const before = gap();
		let box = cell(0, 'at').parentElement!;
		while (
			box.scrollWidth <= box.clientWidth + 1
			|| getComputedStyle(box).overflowX === 'visible'
		)
			box = box.parentElement!;
		const from = box.scrollLeft;
		box.scrollLeft = from + 20;
		await expect.poll(() => box.scrollLeft).toBe(from + 20);
		await expect.poll(gap).toBeCloseTo(before, 0);
		box.scrollLeft = box.scrollWidth;
		await expect.poll(() => problem()!.checkVisibility()).toBe(false);
		box.scrollLeft = from;
		await expect.poll(() => hidden(problem()!)).toEqual([]);
		expect(document.activeElement).toBe(field());
	});

	it('is a hint too, below the cell of a long text as well', async () => {
		const text = `name,note,at\nDaniel Smith,"${LONG}",${Z}\nEva Jones,short,${Z}\n`;
		editing(text, 'a.csv', true, EN);
		await expect.poll(() => cell(0, 'at')).toBeTruthy();
		for (const key of ['at', 'note']) {
			await page.elementLocator(cell(0, key)).click();
			await expect.poll(field).toBeTruthy();
			const hint = () => document.querySelector<HTMLElement>('.rename .hint');
			await expect.poll(hint).toBeTruthy();
			await expect.poll(() => hidden(hint()!)).toEqual([]);
			await userEvent.keyboard('{Escape}');
			await expect.poll(field).toBeNull();
		}
	});
});
