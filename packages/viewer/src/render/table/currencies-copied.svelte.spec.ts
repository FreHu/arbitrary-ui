// Holds every way a group's total in several currencies leaves the table to what its cell says: a figure
// per currency, never a sum across them.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { watchCopies } from '../clipboard-testing';
import { watchSaves } from '../download-testing';
import { auiOf, rightClick, show, table, text } from '../table-testing';

const SHOPS = (
	[
		['North', 10, 'EUR'],
		['North', 54, 'EUR'],
		['North', 26, 'USD'],
		['South', 5, 'EUR'],
		['South', 7, 'USD'],
		['South', 9, 'EUR'],
		['West', 9, 'EUR']
	] as const
).map(([shop, price, currency], i) => ({ id: i + 1, shop, price, currency }));
const NORTH = '€64.00 · $26.00';
const SOUTH = '€14.00 · $7.00';

const prices = () => [
	...document.querySelectorAll('.au-grouped ~ * tbody .au-td[data-key="price"]')
];
const showShops = async (rows: object[] = SHOPS, more: object = {}) => {
	await show(
		rows,
		auiOf(
			JSON.stringify({
				$: { groupBy: 'shop', ...more },
				'$[].price': { aggregate: 'sum' }
			})
		)
	);
	await expect.poll(() => prices().length).toBe(3);
};

let watch: ReturnType<typeof watchCopies>;
beforeEach(() => {
	watch = watchCopies();
});
afterEach(() => watch.restore());

/** Picks a choice of the first price's right-click menu. */
async function choose(name: string) {
	rightClick(prices()[0]);
	await page.getByRole('menuitemradio', { name, exact: true }).click();
}
const last = () => watch.lastText()?.replaceAll('\r', '');

describe('a group’s total in several currencies', () => {
	it.each([
		['common.value', NORTH],
		['menu.copyOnePerLine', `${NORTH}\n${SOUTH}\n€9.00`],
		['menu.copyCommaSeparated', `${NORTH}, ${SOUTH}, €9.00`]
	] as const)('is copied as its cell reads: %s', async (name, copied) => {
		await showShops();
		await choose(t(name));
		await expect.poll(last).toBe(copied);
	});

	it('is copied so where the amounts carry their currency themselves', async () => {
		await showShops(
			SHOPS.map(({ price, currency, ...s }) => ({
				...s,
				price: { amount: price, currency }
			}))
		);
		await choose(t('menu.copyCommaSeparated'));
		await expect.poll(last).toBe(`${NORTH}, ${SOUTH}, €9.00`);
	});

	it.each([
		['CSV', [`North,${NORTH},`, 'West,€9.00,']],
		['TSV', [`North\t${NORTH}\t`]],
		['Markdown', [`| North | ${NORTH} |`]],
		['table.copyMarkdownAsWritten', [`| North | ${NORTH} |`]],
		[
			'JSON',
			['"price": {\n      "EUR": 64,\n      "USD": 26\n    }', '"EUR": 9\n']
		],
		['HTML', [`>${NORTH}</td>`]],
		['common.table', [`North\t${NORTH}\t`]]
	] as const)('leaves with the items as %s', async (name, holds) => {
		await showShops();
		await choose(t('menu.copyItemsAs'));
		await page
			.getByRole('menuitem', {
				name:
					name === 'common.table' || name === 'table.copyMarkdownAsWritten'
						? t(name)
						: name
			})
			.first()
			.click();
		for (const one of holds) await expect.poll(last).toContain(one);
		const { text: plain, html = '' } = watch.copies.at(-1)!;
		expect(plain + html).not.toMatch(/\b90\b/);
	});

	it('is downloaded so', async () => {
		await showShops();
		const saved = watchSaves();
		await choose(t('menu.download'));
		await expect.poll(saved).toBeTruthy();
		expect(await saved()!.text()).toContain(`North,${NORTH},`);
	});

	it('is copied so from picked items, whose bar adds up no currencies', async () => {
		await showShops();
		prices()[0].dispatchEvent(
			new MouseEvent('mousedown', { bubbles: true, buttons: 1 })
		);
		for (const type of ['mouseover', 'mouseup'])
			prices()[1].dispatchEvent(
				new MouseEvent(type, { bubbles: true, buttons: 1 })
			);
		await expect
			.poll(text)
			.toContain(t('table.pickedCells', { n: '2', count: 2 }));
		expect(text()).not.toContain('111');
		table().focus();
		await userEvent.keyboard('{Control>}c{/Control}');
		await expect.poll(last).toContain(`${NORTH}\n${SOUTH}\n`);
	});

	it('goes into a chart’s data one currency at a time', async () => {
		await showShops(SHOPS, { chart: 'bar', measure: 'price' });
		await expect.poll(() => document.querySelector('.au-bars')).toBeTruthy();
		rightClick(document.querySelector('.au-bars')!);
		await page
			.getByRole('menuitemradio', { name: t('common.copy'), exact: true })
			.last()
			.click();
		await expect.poll(last).toContain('North,64');
		expect(last()).toContain('EUR');
		expect(last()).not.toMatch(/\b90\b/);
	});
});

it('a group’s total in the one currency of all stays a number', async () => {
	await showShops(SHOPS.map((s) => ({ ...s, currency: 'EUR' })));
	await choose(t('menu.copyCommaSeparated'));
	await expect.poll(last).toBe('90, 21, 9');
});
