// The clicks on a table's cells with Edit on, answered as those on a card's or an object's value are.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';

const NOTE = 'Leave it with the porter, not at the door. '.repeat(12).trim();
const LINES = JSON.stringify(
	[
		{ sku: 'A-1', qty: 2, sold: true, tags: ['new', 'big'], note: NOTE },
		{ sku: 'B-2', qty: 3, sold: false, tags: ['old', 'red'], note: 'short' }
	],
	null,
	1
);

const cell = (row: number, key: string) =>
	document.querySelectorAll<HTMLElement>(`.au-row > td[data-key="${key}"]`)[
		row
	];
const field = () => document.querySelector<HTMLInputElement>('.rename .field');
/** Reads the tooltip shown last. */
const said = () =>
	[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;

async function show(columns: string[], on = true) {
	const shown = editing(LINES, 'lines.json', on, {
		auiOptions: {
			$: {
				compute: { double: 'qty * 2' },
				columns: columns.map(columnKey)
			}
		}
	});
	await expect.poll(() => cell(1, 'sku')).toBeTruthy();
	return shown;
}

describe('with Edit on', () => {
	it('a click on a computed cell or a list says why, and opens no field', async () => {
		const { host } = await show(['sku', 'double', 'tags']);
		cell(0, 'double').click();
		await expect.poll(said).toBe(t('table.editComputed'));
		cell(0, 'tags').click();
		await expect.poll(said).toBe(t('table.editSeveral'));
		expect(field()).toBeNull();
		expect(host.text).toBe(LINES);
	});

	it('Tab goes past what opens no field, on into the next row', async () => {
		await show(['sku', 'sold', 'tags', 'double']);
		await page.elementLocator(cell(0, 'sku')).click();
		await expect.poll(() => field()?.value).toBe('A-1');
		await userEvent.keyboard('{Tab}');
		await expect.poll(() => field()?.value).toBe('B-2');
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		await expect.poll(() => field()?.value).toBe('A-1');
	});

	it.each([true, false])(
		'Ctrl+S writes the field; the browser never saves the page where there is nothing more to save (%s)',
		async (savesAtOnce) => {
			const { host } = editing(
				'sku,qty\nA-1,2\nB-2,3\n',
				'a.csv',
				true,
				{},
				undefined,
				{
					savesAtOnce
				}
			);
			await expect.poll(() => cell(1, 'sku')).toBeTruthy();
			await page.elementLocator(cell(0, 'sku')).click();
			await userEvent.keyboard('mine');
			let kept: boolean | undefined;
			const hear = (e: KeyboardEvent) => void (kept = e.defaultPrevented);
			addEventListener('keydown', hear);
			await userEvent.keyboard('{Control>}s{/Control}');
			removeEventListener('keydown', hear);
			await expect.poll(() => host.text).toBe('sku,qty\nmine,2\nB-2,3\n');
			expect(field()).toBeNull();
			// The Control key is let go after it.
			expect(kept).toBe(savesAtOnce);
		}
	);

	it('a double-click flips a yes or no once', async () => {
		const { host, changes } = await show(['sku', 'sold']);
		await page.elementLocator(cell(0, 'sold')).dblClick();
		await expect.poll(() => host.text).toContain('"sold": false,');
		expect(changes).toHaveLength(1);
		expect(document.querySelector('.table-edit .problem')).toBeNull();
	});

	it('a double-click on a long text leaves its field open in the row below', async () => {
		await show(['sku', 'note']);
		await page.elementLocator(cell(0, 'note')).dblClick();
		await expect.poll(() => field()?.value).toBe(NOTE);
		await new Promise((r) => setTimeout(r, 100));
		expect(document.activeElement).toBe(field());
	});

	it('a drag across a cell’s text selects it', async () => {
		await show(['sku', 'note']);
		const text = cell(1, 'note').querySelector('.au-text')!;
		const { x, y } = text.getBoundingClientRect();
		const at = (type: string, dx: number) =>
			text.dispatchEvent(
				new MouseEvent(type, {
					bubbles: true,
					clientX: x + dx,
					clientY: y + 4,
					detail: 1
				})
			);
		at('mousedown', 2);
		at('mouseup', 30);
		at('click', 30);
		await new Promise((r) => setTimeout(r, 50));
		expect(field()).toBeNull();
	});
});
