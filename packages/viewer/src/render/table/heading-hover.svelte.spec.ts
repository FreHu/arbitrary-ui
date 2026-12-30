// F2 over a column's heading changes the heading, wherever the keyboard is: a click there sorts instead.
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';

const CSV = 'sku,price\nA-1,10\nB-2,20\n';
const th = (key: string) =>
	document.querySelector<HTMLElement>(`.au-table th[data-key="${key}"]`)!;
const field = (key: string) =>
	th(key).querySelector<HTMLTextAreaElement>('.rename .field');
const order = () =>
	[...document.querySelectorAll('.au-table .au-td[data-key=sku]')].map((td) =>
		td.textContent?.trim()
	);

describe('F2 over a heading', () => {
	it.each([false, true])(
		'changes the heading and sorts nothing, with Edit %s',
		async (on) => {
			const { changes } = editing(CSV, 'stock.csv', on, {
				saveView: () => {}
			});
			await expect.poll(() => th('price')).toBeTruthy();
			// The keyboard is in the page, on the table.
			document.querySelector<HTMLElement>('.au-table')!.focus();
			await userEvent.hover(th('price').querySelector('.au-th-sort')!);
			await userEvent.keyboard('{F2}');
			await expect.poll(() => field('price')).toBeTruthy();
			await userEvent.keyboard('{Control>}a{/Control}Cost{Enter}');
			await expect.poll(() => th('price').textContent).toContain('Cost');
			expect(th('price').ariaSort).toBeNull();
			expect(order()).toEqual(['A-1', 'B-2']);
			expect(changes).toEqual([]);
		}
	);

	it('is the table cell’s once the arrows were used since the mouse moved', async () => {
		editing(CSV, 'stock.csv', true, { saveView: () => {} });
		await expect.poll(() => th('price')).toBeTruthy();
		await userEvent.hover(th('price').querySelector('.au-th-sort')!);
		document.querySelector<HTMLElement>('.au-table')!.focus();
		await userEvent.keyboard('{ArrowRight}{F2}');
		await expect
			.poll(() => document.querySelector('.au-table .au-td .rename'))
			.toBeTruthy();
		expect(field('price')).toBeNull();
	});
});
