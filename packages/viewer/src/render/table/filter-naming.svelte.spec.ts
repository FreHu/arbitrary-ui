// A column's filter names its values (the `values` option) and colors its chips (`tones`), each by
// the value as written, for Save view.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { heading, renderOnce, show, table } from '../table-testing';

const orders = [
	{ id: 1, status: 'paid' },
	{ id: 2, status: 'refunded' },
	{ id: 3, status: 'paid' }
];

const cells = () =>
	[...table().querySelectorAll('tbody td[data-key="status"]')].map((td) =>
		td.textContent?.trim()
	);

/** Opens the Status column's filter. */
async function openFilter() {
	await userEvent.click(heading('Status').querySelector('.au-th-filter')!);
	await expect
		.element(
			page.getByRole('dialog', {
				name: t('filter.title', { column: 'Status' })
			})
		)
		.toBeVisible();
}

describe('naming values in a column’s filter', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(orders, {}, undefined, { onviewedits: (e) => (edits = e) })
	);

	it('a value renamed reads so in every row, and goes to Save view by its value as written', async () => {
		await openFilter();
		await userEvent.click(
			page.getByRole('button', {
				name: t('filter.renameValue', { value: 'paid' })
			})
		);
		const field = page.getByRole('textbox', {
			name: t('filter.renameValueLabel', { value: 'paid' })
		});
		await userEvent.fill(field, 'Settled');
		await userEvent.keyboard('{Enter}');
		await expect.poll(cells).toEqual(['Settled', 'refunded', 'Settled']);
		expect(edits).toContainEqual({
			pattern: '$[].status',
			option: 'values',
			value: { paid: 'Settled' }
		});
	});

	it('Esc in the name drops what was typed and leaves the filter open', async () => {
		await userEvent.click(
			page.getByRole('button', {
				name: t('filter.renameValue', { value: 'refunded' })
			})
		);
		await userEvent.keyboard('Gone{Escape}');
		await expect
			.element(
				page.getByRole('dialog', {
					name: t('filter.title', { column: 'Status' })
				})
			)
			.toBeVisible();
		expect(edits.some((e) => JSON.stringify(e).includes('Gone'))).toBe(false);
	});

	it('a chip gets a color', async () => {
		await userEvent.selectOptions(
			page.getByRole('combobox', {
				name: t('filter.toneOf', { value: 'refunded' })
			}),
			'bad'
		);
		await expect
			.poll(() => edits)
			.toContainEqual({
				pattern: '$[].status',
				option: 'tones',
				value: { refunded: 'bad' }
			});
	});

	it('Only lies over the count, clear of the rename button', async () => {
		await openFilter();
		const only = page
			.getByRole('button', {
				name: t('filter.onlyValue', { value: 'refunded' })
			})
			.element();
		const line = only.closest('li')!;
		const box = (sel: string) =>
			line.querySelector(sel)!.getBoundingClientRect();
		const o = only.getBoundingClientRect();
		expect(o.right).toBeLessThanOrEqual(box('.rename').left);
		expect(o.right).toBeGreaterThanOrEqual(box('.count').right);
		await userEvent.keyboard('{Escape}');
	});
});
