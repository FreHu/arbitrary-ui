// A table's `check` option holds a formula per column the data has: the cells that hold something
// else are flagged, the empty ones show what it gives. A formula named as a column of the data
// offers to become one.
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { heading, show, table } from '../table-testing';

const orders = [
	{ id: 1, qty: 2, price: 10, total: 999 },
	{ id: 2, qty: 3, price: 5, total: 15 },
	{ id: 3, qty: 1, price: 4 }
];

const totals = () => [
	...table().querySelectorAll<HTMLElement>('tbody .au-td[data-key="total"]')
];

const options = (table: Record<string, unknown>) =>
	parseAui(JSON.stringify({ $: table }), 'en').auiOptions;

/** Shows the orders under `table`'s options, and gives the edits Save view would write. */
async function shown(table: Record<string, unknown>) {
	const kept: { edits: AuiEdit[] } = { edits: [] };
	await show(orders, options(table), undefined, {
		onviewedits: (e) => (kept.edits = e)
	});
	return kept;
}

const written = (kept: { edits: AuiEdit[] }, option: string) =>
	kept.edits.find((e) => e.option === option)?.value;

/** Tells whether Save view would take `option` out of the aui file. */
const removed = (kept: { edits: AuiEdit[] }, option: string) =>
	kept.edits.some((e) => e.option === option && e.value === undefined);

describe('a checked column', () => {
	it('flags the cell that holds something else, saying what the formula gives, and fills the empty one', async () => {
		await shown({ check: { total: 'qty * price' } });
		await expect.poll(() => totals().length).toBe(3);
		const [wrong, right, empty] = totals();
		expect(wrong.classList.contains('au-invalid')).toBe(true);
		expect(wrong.dataset.tooltip).toBe(
			t('table.checkDiffers', { value: '20' })
		);
		expect(right.classList.contains('au-invalid')).toBe(false);
		expect(empty.textContent?.trim()).toBe('4');
		expect(empty.classList.contains('au-worked')).toBe(true);
		expect(empty.dataset.tooltip).toBe(t('table.checkFilled'));
	});

	it('counts the items that differ above the table, and its chip removes the check', async () => {
		const kept = await shown({ check: { total: 'qty * price' } });
		const chip = page.getByRole('button', {
			name: t('formula.checkDiffers', { what: 'Total', n: '1', count: 1 })
		});
		await expect.element(chip).toBeVisible();
		await chip.click();
		await page
			.getByRole('menuitem', { name: t('formula.checkRemove') })
			.click();
		await expect
			.poll(() => totals()[0].classList.contains('au-invalid'))
			.toBe(false);
		expect(removed(kept, 'check')).toBe(true);
	});

	it('shows what its formula gives as a column beside it', async () => {
		const kept = await shown({ check: { total: 'qty * price' } });
		await page.getByRole('button', { name: /^Total: 1 item differs/ }).click();
		await page
			.getByRole('menuitem', { name: t('formula.checkAsColumn') })
			.click();
		const name = t('formula.insteadName', { name: 'total' });
		await expect.poll(() => heading(name)).toBeTruthy();
		expect(written(kept, 'compute')).toEqual({ [name]: 'qty * price' });
	});
});

describe('a check that is a condition', () => {
	it('flags the cell of an item that doesn’t meet it, an empty one too, and fills nothing', async () => {
		const formula = 'total == null ? false : total < 100';
		await shown({ check: { total: formula } });
		await expect.poll(() => totals().length).toBe(3);
		const [high, fine, empty] = totals();
		const fails = t('table.checkFails', { formula });
		expect(high.dataset.tooltip).toBe(fails);
		expect(fine.classList.contains('au-invalid')).toBe(false);
		expect(empty.dataset.tooltip).toBe(fails);
		expect(empty.classList.contains('au-worked')).toBe(false);
		await expect
			.element(
				page.getByRole('button', {
					name: t('formula.checkFails', { what: 'Total', n: '2', count: 2 })
				})
			)
			.toBeVisible();
	});
});

describe('a formula named as a column the data has', () => {
	const clash = { compute: { total: 'qty * price' } };
	const chip = () =>
		page.getByRole('button', {
			name: new RegExp(t('formula.columnExists', { name: 'total' }))
		});

	it('becomes a check on that column', async () => {
		const kept = await shown(clash);
		await chip().click();
		await page.getByRole('menuitem', { name: t('formula.clashCheck') }).click();
		await expect
			.poll(() => totals()[0]?.classList.contains('au-invalid'))
			.toBe(true);
		expect(written(kept, 'check')).toEqual({ total: 'qty * price' });
		expect(removed(kept, 'compute')).toBe(true);
	});

	it('shows under a name of its own, the data’s column hidden', async () => {
		const kept = await shown(clash);
		await chip().click();
		await page
			.getByRole('menuitem', { name: t('formula.clashInstead') })
			.click();
		const name = t('formula.insteadName', { name: 'total' });
		await expect.poll(() => heading(name)).toBeTruthy();
		expect(totals()).toEqual([]);
		expect(written(kept, 'compute')).toEqual({ [name]: 'qty * price' });
		expect(written(kept, 'hidden')).toBe(true);
	});

	it('goes away, the data’s column as it was', async () => {
		const kept = await shown(clash);
		await chip().click();
		await page
			.getByRole('menuitem', { name: t('formula.clashRemove') })
			.click();
		await expect.element(chip()).not.toBeInTheDocument();
		expect(removed(kept, 'compute')).toBe(true);
		expect(totals()[0].textContent?.trim()).toBe('999');
	});
});
