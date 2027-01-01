import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import september from '@arbitrary-ui/examples/fixtures/price-list-changes/price-list.2026-09.csv?raw';
import october from '@arbitrary-ui/examples/fixtures/price-list-changes/price-list.2026-10.csv?raw';
import { parseAui, type FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { watchCopies } from './clipboard-testing';
import Preview from './Preview.svelte';
import './layout.css';

const STATUS = ['added', 'removed', 'changed', 'same'] as const;
/** Reads each row's status chip by its text (the status column's key is internal). */
const statuses = () => {
	const words: string[] = STATUS.map((s) => t(`diff.${s}`));
	return [...document.querySelectorAll('.au-diff-view tbody .au-chip')]
		.map((c) => c.textContent.trim())
		.filter((text) => words.includes(text));
};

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

describe('what each file says of itself', () => {
	/** Shows files opened together as a host does: their aui files over what they state. */
	async function open(files: Record<string, string>) {
		const c = openTogether(
			Object.entries(files).map(([name, text]) => ({ name, text }))
		);
		await render(Preview, {
			value: parseJson(c.text),
			auiOptions: c.optionsIn('en'),
			schemaOptions: c.statedIn('en'),
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
	}
	const cell = (row: string, column: string) =>
		[...document.querySelectorAll('.au-table tbody tr')]
			.find((tr) => tr.textContent?.includes(row))
			?.querySelector(`.au-td[data-key="${column}"]`)?.textContent;

	it('two logs show their levels by name, before and after', async () => {
		const log = (level: number) =>
			`{"id":1,"level":${level},"time":1766400000000,"msg":"slow"}\n{"id":2,"level":30,"time":1766400000000,"msg":"ok"}\n`;
		await open({ 'a.ndjson': log(40), 'b.ndjson': log(50) });
		await expect
			.poll(() => cell('slow', 'level'))
			.toMatch(/^\s*warn\s*error\s*$/);
	});

	it('two objects show each value as its own file says, in its own column', async () => {
		await open({
			'eu.json': '{"status":"P","total":12.5}',
			'us.json': '{"status":"O","total":13.5}',
			'eu.aui.json': '{"total":{"currency":"EUR"}}',
			'us.aui.json': '{"total":{"currency":"USD"}}',
			'both.aui.json': '{"status":{"values":{"P":"Paid","O":"Open"}}}'
		});
		await expect.poll(() => cell('total', 'eu')).toContain('€12.50');
		expect(cell('total', 'us')).toContain('$13.50');
		expect(cell('status', 'eu')).toContain('Paid');
		expect(cell('status', 'us')).toContain('Open');
	});
});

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
				.querySelector('.au-td[data-key="price"]')!;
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

describe('a column only one of two tables has', () => {
	const PAYOUTS = [1, 2, 3].map((id) => ({
		id,
		name: `N${id}`,
		iban: `CZ${id}`
	}));
	const text = () =>
		document
			.querySelector('.au-diff-view')
			?.textContent?.replace(/\s+/g, ' ')
			.trim() ?? '';
	const show = (after: object[], options: FieldOptions = {}) =>
		render(Preview, {
			value: { before: PAYOUTS, after },
			auiOptions: { $: { view: 'diff', ...options } }
		});
	const without = PAYOUTS.map(({ id, name }) => ({ id, name }));
	const removed = t('patch.columnRemoved', { column: 'IBAN' });

	it('is said beside the counts, its items unchanged, and never “No differences.”', async () => {
		await show(without);
		await expect
			.poll(text)
			.toContain(t('diff.count.same', { count: 3, n: '3' }));
		expect(
			document.querySelector('.au-diff-view .counts')?.textContent
		).toContain(removed);
		expect(text()).not.toContain(t('diff.noChanges'));
		expect(text()).toContain(t('diff.noOtherChanges'));
		await userEvent.click(page.getByRole('button', { name: t('diff.swap') }));
		await expect
			.poll(text)
			.toContain(t('patch.columnAdded', { column: 'IBAN' }));
	});

	it('renamed, is one added and one removed', async () => {
		await show(PAYOUTS.map(({ iban, ...r }) => ({ ...r, account: iban })));
		await expect.poll(text).toContain(removed);
		expect(text()).toContain(t('patch.columnAdded', { column: 'Account' }));
	});

	it('is named with the others of its side', async () => {
		await show(PAYOUTS.map(({ id }) => ({ id })));
		await expect
			.poll(text)
			.toContain(t('diff.columnsRemoved', { columns: 'Name and IBAN' }));
	});

	it('that a rule leaves out isn’t named', async () => {
		await render(Preview, {
			value: { before: PAYOUTS, after: without },
			auiOptions: { $: { view: 'diff' }, iban: { compare: false } }
		});
		await expect.poll(text).toContain(t('diff.noChanges'));
		expect(text()).not.toContain(removed);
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
		].map((o) => o.value);
		const other = keys.find(
			(k) => k !== (select.element() as HTMLSelectElement).value
		)!;
		await select.selectOptions(other);
		await expect
			.poll(() => edits.filter((e) => e.option === 'compare'))
			.toEqual([
				expect.objectContaining({ option: 'compare', value: { by: other } })
			]);
		await select.selectOptions(t('diff.byPosition'));
		await expect.poll(() => statuses().length).toBeGreaterThan(0);
		expect(edits.filter((e) => e.option === 'compare')).toHaveLength(1);
	});

	/** Shows two exports whose rows for extra images have no SKU, one product added, one price changed. */
	async function showExports(by?: string) {
		const row = (
			p: number,
			position: number,
			sku?: string,
			price?: number
		) => ({
			handle: `product-${p}`,
			position,
			...(sku && { sku, price })
		});
		const old = [1, 2, 3, 4].flatMap((p) => [
			row(p, 1, `S-${p}a`, 10),
			row(p, 2, `S-${p}b`, 10),
			row(p, 3)
		]);
		const now = [row(9, 1, 'N-1', 5), ...structuredClone(old)];
		now[2].price = 12;
		await render(Preview, {
			value: { old, now },
			auiOptions: { $: { view: 'diff', ...(by && { compare: { by } }) } }
		});
		await expect.poll(() => statuses().length).toBeGreaterThan(0);
	}
	const picker = () =>
		page
			.getByRole('combobox', { name: t('diff.matchedBy') })
			.element() as HTMLSelectElement;
	const notes = () =>
		[...document.querySelectorAll('.au-key-unused')].map((n) =>
			n.textContent.trim()
		);

	it('that a few items lack matches the others, those without it by what they hold', async () => {
		await showExports('sku');
		expect(statuses()).toHaveLength(2);
		expect(picker().value).toBe('sku');
		expect(notes()).toEqual([]);
		await page
			.getByRole('combobox', { name: t('diff.matchedBy') })
			.selectOptions(t('diff.byPosition'));
		await expect.poll(() => statuses().length).toBe(13);
		await page
			.getByRole('combobox', { name: t('diff.matchedBy') })
			.selectOptions(t('diff.byValues'));
		await expect.poll(() => statuses().length).toBe(2);
	});

	it('copies what differs with the decimals of the files', async () => {
		const c = combineFiles([
			{ name: 'old.csv', text: 'sku,price\nA,16.90\nB,2.00\n' },
			{ name: 'pro.csv', text: 'sku,price\nA,17.40\nB,2.00\n' }
		]);
		const { copies, restore } = watchCopies();
		try {
			await render(Preview, {
				value: parseJson(c.text),
				text: { text: c.text, format: 'json' },
				auiOptions: parseAui(c.auiText!).auiOptions
			});
			for (const as of ['patch.asMarkdown', 'patch.asJsonPatch'] as const) {
				await page.getByRole('button', { name: t('patch.copy') }).click();
				await page.getByRole('menuitem', { name: t(as) }).click();
			}
			await expect.poll(() => copies.length).toBe(2);
			expect(copies[0].text).toContain('`16.90` → `17.40`');
			expect(copies[1].text).toContain('"value": 17.40\n');
		} finally {
			restore();
		}
	});

	it('that can’t be used is said, with the reason and what matches instead', async () => {
		await showExports('position');
		expect(notes()).toEqual([
			"Items can't be matched by “Position”: 4 items in old have “1”. They are matched by “SKU” instead."
		]);
		expect(picker().value).toBe('sku');
	});
});

describe('the reader’s choices on a comparison’s table', () => {
	const old = [
		{ sku: 'A', name: 'Lamp', price: 30 },
		{ sku: 'B', name: 'Desk', price: 20 },
		{ sku: 'C', name: 'Chair', price: 10 }
	];
	const now = [
		{ sku: 'A', name: 'Lamp', price: 31 },
		{ sku: 'B', name: 'Desk', price: 21 },
		{ sku: 'C', name: 'Chair', price: 11 }
	];
	const skus = () =>
		[
			...document.querySelectorAll('.au-diff-view tbody .au-td[data-key="sku"]')
		].map((td) => td.textContent.trim());
	const headings = () =>
		[...document.querySelectorAll<HTMLElement>('.au-diff-view thead th')].map(
			(th) => th.innerText.trim()
		);

	/** Shows the two lists compared; gives the edits Save view would write. */
	async function compared() {
		let edits: AuiEdit[] = [];
		await render(Preview, {
			value: { old, now },
			auiOptions: { $: { view: 'diff' } },
			onviewedits: (e: AuiEdit[]) => (edits = e)
		});
		await expect.poll(skus).toEqual(['A', 'B', 'C']);
		return () => edits;
	}

	it('sort by a click on a heading, kept by Save view', async () => {
		const edits = await compared();
		await page.getByRole('button', { name: 'Price', exact: true }).click();
		await expect.poll(skus).toEqual(['C', 'B', 'A']);
		await page.getByRole('button', { name: 'Price', exact: true }).click();
		await expect.poll(skus).toEqual(['A', 'B', 'C']);
		expect(edits()).toEqual([
			expect.objectContaining({
				option: 'sort',
				value: [{ by: 'price', dir: 'desc' }]
			})
		]);
	});

	it('show as cards, and group', async () => {
		const shown = (options: FieldOptions) =>
			render(Preview, {
				value: { old, now },
				auiOptions: { $: { view: 'diff', ...options } }
			});
		await shown({ cards: true });
		await expect
			.poll(() => document.querySelector('.au-diff-view .au-cards'))
			.not.toBeNull();
		cleanup();
		await shown({ groupBy: columnKey('name') });
		await expect
			.poll(() => document.querySelector('.au-diff-view')?.textContent)
			.toContain('Desk');
		expect(skus()).toEqual([]);
	});

	it('order the columns, the Change column before them', async () => {
		await render(Preview, {
			value: { old, now },
			auiOptions: {
				$: {
					view: 'diff',
					columns: ['price', 'sku', '...'].map(columnKey)
				}
			}
		});
		await expect
			.poll(headings)
			.toEqual([t('diff.status'), 'Price', 'SKU', 'Name']);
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
				?.querySelector(`.au-td[data-key="${key}"]`);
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
