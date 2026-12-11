import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import september from '@arbitrary-ui/examples/comparisons/price-list-changes/price-list.2026-09.csv?raw';
import october from '@arbitrary-ui/examples/comparisons/price-list-changes/price-list.2026-10.csv?raw';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import Preview from './Preview.svelte';
import './layout.css';

const STATUS = new Set(['added', 'removed', 'changed', 'same']);
/** Reads each row's status chip (the status column's key is internal, which CSS can't name). */
const statuses = () =>
	[...document.querySelectorAll('.au-diff-view tbody .au-chip')]
		.map((c) => c.getAttribute('data-value'))
		.filter((v) => STATUS.has(v ?? ''));

/** Sums a column straight from the CSV text (these files have no quoting). */
const sumOf = (csv: string, column: string) => {
	const [head, ...lines] = csv.trim().split('\n');
	const i = head.split(',').indexOf(column);
	return lines.reduce((sum, l) => sum + Number(l.split(',')[i]), 0);
};
/** Formats a price as shown in the table: a number with the column's two decimals, as the list states no currency. */
const amount = (n: number) =>
	n.toLocaleString('en', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
const footer = (column: string) =>
	document.querySelector(`.au-diff-view tfoot td[data-key="${column}"]`);

describe('two exports of a table', () => {
	it('match rows by key, mark them, show what changed cells held before', async () => {
		const c = combineFiles([
			{ name: 'price-list.2026-10.csv', text: october },
			{ name: 'price-list.2026-09.csv', text: september }
		]);
		await render(Preview, {
			value: parseJson(c.text),
			auiOptions: parseAui(
				JSON.stringify({
					...JSON.parse(c.auiText!),
					price: { aggregate: 'sum' }
				})
			).auiOptions
		});
		await expect.poll(() => statuses().length).toBe(10);
		expect(document.querySelector('.au-diff-view')?.textContent).toMatch(
			/price-list\.2026-09 → price-list\.2026-10.*3 added\s*·\s*2 removed\s*·\s*5 changed\s*·\s*11 unchanged/s
		);
		expect(new Set(statuses())).toEqual(
			new Set(['added', 'removed', 'changed'])
		);

		const deskPrice = () =>
			[...document.querySelectorAll('tr')]
				.find((tr) => tr.textContent?.includes('DSK-300'))!
				.querySelector('td[data-key="price"]')!;
		expect(deskPrice().classList.contains('au-diff')).toBe(true);
		expect(deskPrice().querySelector('.au-was')?.textContent).toBe('549.00');
		expect(deskPrice().querySelector('.au-delta')?.textContent).toBe('−50.00');

		expect(
			[...document.querySelectorAll('thead th')].some((th) =>
				th.textContent?.includes(t('diff.columnAdded', { column: 'Discount' }))
			)
		).toBe(true);

		await userEvent.click(
			page.getByRole('button', { name: t('diff.showSame') })
		);
		await expect.poll(() => statuses().length).toBe(21);

		// Unchanged rows add the same to both sides, so the total moves as the whole files' do.
		const moved = sumOf(october, 'price') - sumOf(september, 'price');
		expect(footer('price')?.textContent).toContain(
			amount(sumOf(october, 'price'))
		);
		expect(
			footer('price')?.querySelector('.au-delta')?.textContent?.trim()
		).toBe(`${moved > 0 ? '+' : '−'}${amount(Math.abs(moved))}`);

		await userEvent.click(page.getByRole('button', { name: t('diff.swap') }));
		await expect
			.poll(() => document.querySelector('.au-diff-view')?.textContent)
			.toMatch(
				/price-list\.2026-10 → price-list\.2026-09.*2 added\s*·\s*3 removed\s*·\s*5 changed\s*·\s*11 unchanged/s
			);
		expect(deskPrice().querySelector('.au-was')?.textContent).toBe('499.00');
		expect(deskPrice().querySelector('.au-delta')?.textContent).toBe('+50.00');
		expect(
			[...document.querySelectorAll('thead th')].some((th) =>
				th.textContent?.includes(
					t('diff.columnRemoved', { column: 'Discount' })
				)
			)
		).toBe(true);
	});
});

describe('the key two tables are matched by', () => {
	it('picked, is written by Save view as the comparison’s compare.by; by position, as nothing', async () => {
		const c = combineFiles([
			{ name: 'price-list.2026-10.csv', text: october },
			{ name: 'price-list.2026-09.csv', text: september }
		]);
		let edits: AuiEdit[] = [];
		await render(Preview, {
			value: parseJson(c.text),
			auiOptions: parseAui(c.auiText!).auiOptions,
			onviewedits: (e: AuiEdit[]) => (edits = e)
		});
		await expect.poll(() => statuses().length).toBe(10);
		const select = page.getByRole('combobox', { name: t('diff.matchedBy') });
		const keys = [
			...select.element().querySelectorAll<HTMLOptionElement>('option')
		]
			.map((o) => o.value)
			.filter(Boolean);
		const other = keys.find(
			(k) => k !== (select.element() as HTMLSelectElement).value
		)!;
		await select.selectOptions(other);
		await expect
			.poll(() => edits.filter((e) => e.option === 'compare'))
			.toEqual([
				expect.objectContaining({ option: 'compare', value: { by: other } })
			]);
		await select.selectOptions('');
		await expect.poll(() => statuses().length).toBeGreaterThan(0);
		expect(edits.filter((e) => e.option === 'compare')).toHaveLength(1);
	});
});

describe('a computed column in a comparison', () => {
	it('is worked out on each side, and says what failed only in the first file', async () => {
		const c = combineFiles([
			{ name: 'stock.2026-11.csv', text: 'sku,price\nA,10\nB,ten\nC,7\n' },
			{ name: 'stock.2026-12.csv', text: 'sku,price\nA,12\nB,5\nC,7\n' }
		]);
		const aui = JSON.parse(c.auiText!);
		aui.$ = { ...aui.$, compute: { double: 'price * 2' } };
		await render(Preview, {
			value: parseJson(c.text),
			auiOptions: parseAui(JSON.stringify(aui)).auiOptions
		});
		const cell = (sku: string, key: string) =>
			[...document.querySelectorAll('.au-diff-view tbody tr')]
				.find((tr) => tr.textContent?.includes(sku))
				?.querySelector(`td[data-key="${key}"]`);
		// Price 10 → 12: the doubled price moved with it, and shows what it was.
		await expect
			.poll(() => cell('A', 'double')?.querySelector('.au-was')?.textContent)
			.toBe('20');
		// The first file's price of B isn't a number: a chip says so, and the view stands.
		await expect
			.element(page.getByText(/^double: .* in the first file$/))
			.toBeVisible();
		expect(cell('B', 'double')?.textContent).toContain('10');
	});
});
