import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { auiOf, show } from '../table-testing';

const rows = [
	{ item: 'a', amount: 10.5, size: 1 },
	{ item: 'a', amount: 12.25, size: 2 },
	{ item: 'b', amount: 'about 20', size: 3 },
	{ item: 'b', amount: 4, size: 4 },
	{ item: 'b', amount: null, size: 5 },
	{ item: 'b', amount: 'N/A', size: 6 }
];
const summed = '"$[].amount": { "aggregate": "sum" }';
const counted = (n: number, of: number) =>
	t('table.countedOf', { counted: String(n), total: String(of) });
const notes = () =>
	[...document.querySelectorAll('.au-counted')].map((n) =>
		n.textContent.trim()
	);

describe('a figure that leaves cells out', () => {
	it('says how many it counts in the footer, naming the rest on hover', async () => {
		await show(rows, auiOf(`{ ${summed} }`));
		await expect.poll(notes).toEqual([counted(3, 4)]);
		const total = document.querySelector<HTMLElement>(
			'td.au-tf[data-key="amount"]'
		)!;
		expect(total.textContent).toContain('26.75');
		expect(total.dataset.tooltip).toContain('“about 20”');
	});

	it('says nothing where every cell counts, an empty one and N/A aside', async () => {
		await show(
			rows.filter((r) => r.amount !== 'about 20'),
			auiOf(`{ ${summed}, "$[].size": { "aggregate": "sum" } }`)
		);
		await expect
			.poll(() => document.querySelector('td.au-tf[data-key="size"]'))
			.not.toBeNull();
		expect(notes()).toEqual([]);
	});

	it('says it for a group, its chart and the groups’ total', async () => {
		await show(
			rows,
			auiOf(
				`{ "$": { "groupBy": "item", "chart": "bar", "measure": "amount" }, ${summed} }`
			)
		);
		const cells = () =>
			[
				...document.querySelectorAll<HTMLElement>(
					'tbody .au-td[data-key="amount"]'
				)
			].map((c) => c.textContent.trim());
		await expect.poll(cells).toEqual([`4 · ${counted(1, 2)}`, '22.75']);
		await expect
			.element(page.getByText(new RegExp(`· ${counted(3, 4)}$`)).first())
			.toBeVisible();
	});

	it('says it in the chart of the column', async () => {
		await show(
			rows,
			auiOf('{ "$": { "scatter": { "x": "size", "y": "amount" } } }')
		);
		await expect
			.element(page.getByText(new RegExp(`· ${counted(3, 4)}$`)).first())
			.toBeVisible();
	});
});
