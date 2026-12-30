// The clicks on a table's cells with Edit on, answered as those on a card's or an object's value are.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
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
	document.querySelectorAll<HTMLElement>(`.au-row > .au-td[data-key="${key}"]`)[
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

	describe('a change that moves its row or takes it out of view', () => {
		const ORDERS = 'sku,note,qty\nA-1,aaa,1\nB-2,bbb,2\nC-3,ccc,3\nD-4,ddd,4\n';
		const SORTED = {
			$: { sort: [{ by: columnKey('note'), dir: 'asc' as const }] }
		};
		const FILTERED = { note: { filter: ['aaa', 'bbb', 'ccc'] } };
		const said = () => document.querySelector('.au-toast')?.textContent ?? '';
		/** Reads the cell the keyboard is on: its row's first cell, and its column. */
		const at = () =>
			field()?.closest('.au-td')
			?? document.querySelector('.au-td.au-active-cell');
		const where = () => [
			at()?.closest('tr')?.querySelector('.au-td')?.textContent?.trim(),
			at()?.getAttribute('data-key')
		];

		/** Opens the note of the first row and types `zzz` over it, then `keys`; `late`, as VS Code answers. */
		async function typeFirst(
			auiOptions: AuiOptions,
			keys: string,
			late?: number
		) {
			for (const el of document.querySelectorAll('.au-toast')) el.remove();
			const shown = editing(ORDERS, 'a.csv', true, { auiOptions }, late);
			await expect.poll(() => cell(1, 'sku')).toBeTruthy();
			await page.elementLocator(cell(0, 'note')).click();
			await userEvent.keyboard(`zzz${keys}`);
			await expect.poll(() => shown.host.text).toContain('A-1,zzz,1');
			await new Promise((r) => setTimeout(r, 2 * (late ?? 0) + 60));
			return shown;
		}

		for (const late of [undefined, 40]) {
			const host = late
				? 'a host that answers late'
				: 'a host that answers at once';
			it(`goes on to the next cell of its row, with ${host}`, async () => {
				const { host } = await typeFirst(SORTED, '{Tab}', late);
				expect(where()).toEqual(['A-1', 'qty']);
				await userEvent.keyboard('9{Enter}');
				await expect.poll(() => host.text).toContain('A-1,zzz,9');
				await expect.poll(field).toBeNull();
			});

			it(`goes down to the row that was below, with ${host}`, async () => {
				await typeFirst(SORTED, '{Enter}', late);
				expect(field()).toBeNull();
				await userEvent.keyboard('{Enter}');
				await expect.poll(() => field()?.value).toBe('bbb');
			});

			it(`says nothing where a filter hides its row, and goes on with the one after it, with ${host}`, async () => {
				await typeFirst(FILTERED, '{Enter}', late);
				expect(document.querySelectorAll('.au-row')).toHaveLength(2);
				expect(said()).toBe('');
				await userEvent.keyboard('{Enter}');
				await expect.poll(() => field()?.value).toBe('bbb');
			});
		}
	});

	describe('what is typed the way the reader writes it', () => {
		const format = { locale: 'en-GB', timeZone: 'UTC' };
		const toast = () => document.querySelector('.au-toast')?.textContent ?? '';
		const hint = () => document.querySelector('.rename .hint')?.textContent;

		/** Types `typed` over the cell in the column `key` of the row `row`, and gives the file's text then. */
		async function type(
			text: string,
			name: string,
			[row, key]: [number, string],
			typed: string
		) {
			for (const el of document.querySelectorAll('.au-toast')) el.remove();
			const { host } = editing(text, name, true, { format });
			await expect.poll(() => cell(row, key)).toBeTruthy();
			await page.elementLocator(cell(row, key)).click();
			await expect.poll(field).toBeTruthy();
			const shown = { value: field()!.value, hint: hint() };
			await userEvent.keyboard(
				`{Control>}a{/Control}${typed || '{Delete}'}{Enter}`
			);
			await expect.poll(() => host.text).not.toBe(text);
			return { ...shown, text: host.text };
		}

		const US = 'who,when\nAnn,03/03/2026\nBob,04/13/2026\nEva,\n';
		it('a day goes into the order of its column, though the cell could be either', async () => {
			const { value, text } = await type(
				US,
				'a.csv',
				[0, 'when'],
				'04/03/2026'
			);
			expect(value).toBe('03/03/2026');
			expect(text).toContain('Ann,03/04/2026');
		});

		it('a day filled in goes into it too', async () => {
			const { text } = await type(US, 'a.csv', [2, 'when'], '04/03/2026');
			expect(text).toContain('Eva,03/04/2026');
		});

		it('a number with no other spelling says that it shows as written', async () => {
			const text = '[{ "sku": "A-1", "n": 1e3 }, { "sku": "B-2", "n": 2e3 }]';
			const { value, hint } = await type(text, 'a.json', [0, 'n'], '4e3');
			expect(value).toBe('1e3');
			expect(hint).toBe(t('table.editRaw'));
		});

		const PRICES = JSON.stringify([
			{ sku: 'A-1', price: 1249.5, timeout_ms: 3000 },
			{ sku: 'B-2', price: 20, timeout_ms: 1000 }
		]);
		it.each([
			['price', '1,300.50', '"price":1300.5'],
			['timeout_ms', '5 s', '"timeout_ms":5000']
		] as const)(
			'a number stays one: %s typed as %s',
			async (key, typed, now) => {
				const { text } = await type(PRICES, 'a.json', [0, key], typed);
				expect(text).toContain(now);
				expect(toast()).toBe('');
			}
		);

		it.each([
			[
				'about 9',
				'"price":"about 9"',
				t('table.editTextNow', { value: 'about 9' })
			],
			['', '"price":""', t('table.editEmptyNow')]
		])(
			'a number typed over with “%s” is text, and it is said',
			async (typed, now, said) => {
				const { text } = await type(PRICES, 'a.json', [0, 'price'], typed);
				expect(text).toContain(now);
				await expect.poll(toast).toBe(said);
			}
		);
	});

	it('emptying a cell of the first row leaves its column in place, and Tab goes to the next', async () => {
		const { host } = editing('id,name,city\n1,Ann,Oslo\n2,Bob,Brno\n', 'a.csv');
		await expect.poll(() => cell(1, 'name')).toBeTruthy();
		await page.elementLocator(cell(0, 'name')).click();
		await userEvent.keyboard('{Delete}{Tab}Paris{Enter}');
		await expect
			.poll(() => host.text)
			.toBe('id,name,city\n1,,Paris\n2,Bob,Brno\n');
		const heads = [
			...document.querySelectorAll<HTMLElement>('thead th[data-key]')
		];
		expect(heads.map((h) => h.dataset.key)).toEqual(['id', 'name', 'city']);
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
