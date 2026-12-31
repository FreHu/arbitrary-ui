// Goes to a find's match where the views show it somewhere other than its own row: in a group of a
// grouped table, in a cell of items, as a card, in a table split into its lists.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { auiOf, show, showDeeplyNested } from '../table-testing';
import { PICKS, pagePicks } from '../picks.svelte';
import { box, current, marked, matchAt, status } from './find-testing';
import '../layout.css';

/** Tells whether the occurrence gone to shows on screen. */
const inView = () => {
	const r = current();
	if (!r) return false;
	const { top, bottom } = r.getBoundingClientRect();
	return top >= 0 && bottom <= window.innerHeight;
};

/** Shows `value` with `options`, then finds `query` in it with the preview's own find. */
async function find(value: unknown, options: string, query: string) {
	await show(value, auiOf(options));
	await userEvent.keyboard('{Control>}f{/Control}');
	await expect.poll(() => document.activeElement === box()).toBe(true);
	await userEvent.fill(box()!, query);
}

const sales = [
	['Jan', 'North', 120],
	['Jan', 'South', 90],
	['Feb', 'North', 150],
	['Feb', 'South', 110],
	['Mar', 'North', 150],
	['Mar', 'South', 95]
].map(([month, region, revenue]) => ({ month, region, revenue }));

/** Finds the line of the grouped table that shows group `name`. */
const groupLine = (name: string) =>
	[...document.querySelectorAll<HTMLElement>('tr')].find(
		(tr) => tr.querySelector('.au-td')?.textContent?.trim() === name
	);
/** Tells whether group `name` shows its items. */
const groupOpen = (name: string) =>
	groupLine(name)
		?.querySelector('[aria-expanded]')
		?.getAttribute('aria-expanded') === 'true';

describe('a find in a grouped table', () => {
	it('opens the group a match is in, marks it in the group’s items, and steps through them', async () => {
		await find(sales, '{ "$": { "groupBy": "region" } }', 'south');
		await expect.poll(marked).toBe(JSON.stringify([1, 'region']));
		expect(groupOpen('South')).toBe(true);
		expect(groupOpen('North')).toBe(false);
		expect(inView()).toBe(true);
		expect(status()).toBe(matchAt('1', '3'));

		await userEvent.keyboard('{Enter}');
		await expect.poll(marked).toBe(JSON.stringify([3, 'region']));
		await userEvent.keyboard('{Enter}');
		await expect.poll(marked).toBe(JSON.stringify([5, 'region']));
	});

	it('opens a group closed again, and goes from one group into another', async () => {
		await find(sales, '{ "$": { "groupBy": "region" } }', 'jan');
		await expect.poll(marked).toBe(JSON.stringify([0, 'month']));
		expect(groupOpen('North')).toBe(true);
		// Closed by the reader: the next step opens it again.
		await userEvent.click(
			groupLine('North')!.querySelector('[aria-expanded]')!
		);
		await expect.poll(() => groupOpen('North')).toBe(false);
		await userEvent.click(box()!);
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(marked).toBe(JSON.stringify([1, 'month']));
		expect(groupOpen('South')).toBe(true);
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(marked).toBe(JSON.stringify([0, 'month']));
		expect(groupOpen('North')).toBe(true);
	});

	it('finds a match in a group of dates grouped by month', async () => {
		const days = Array.from({ length: 40 }, (_, i) => ({
			day: `2026-0${1 + Math.floor(i / 20)}-${String(1 + (i % 20)).padStart(2, '0')}`,
			note: i === 33 ? 'needle' : `note ${i}`
		}));
		await find(
			days,
			'{ "$": { "groupBy": "day", "period": "month" } }',
			'needle'
		);
		await expect.poll(marked).toBe(JSON.stringify([33, 'note']));
		expect(inView()).toBe(true);
	});
});

const orders = Array.from({ length: 30 }, (_, i) => ({
	id: `ORD-${i}`,
	lines: [
		{ sku: `A-${i}`, qty: 1 },
		{ sku: i === 22 ? 'NEEDLE' : `B-${i}`, qty: 2 }
	]
}));

describe('a find where a match hides in a reshaped table', () => {
	it('opens the cell of items it is in', async () => {
		await find(orders, '{}', 'needle');
		await expect.poll(marked).toBe(JSON.stringify([22, 'lines', 1, 'sku']));
		expect(inView()).toBe(true);
	});

	it('opens it in a card', async () => {
		await find(orders, '{ "$": { "cards": true } }', 'needle');
		await expect.poll(marked).toBe(JSON.stringify([22, 'lines', 1, 'sku']));
		expect(inView()).toBe(true);
	});

	it('finds it in a table split into its lists, paged to', async () => {
		await find(orders, '{ "$": { "unnest": ["lines"] } }', 'needle');
		await expect.poll(marked).toBe(JSON.stringify([22, 'lines', 1, 'sku']));
		expect(inView()).toBe(true);
	});

	it('shows a value nested past the depth shown behind a button', async () => {
		await showDeeplyNested('needle');
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await userEvent.fill(box()!, 'needle');
		await expect
			.poll(marked)
			.toBe(JSON.stringify([0, 'deep', ...Array(40).fill('inner'), 'word']));
	});

	it('finds it in a grouped table of a split table', async () => {
		await find(
			orders,
			'{ "$": { "unnest": ["lines"], "groupBy": "qty" } }',
			'needle'
		);
		await expect.poll(marked).toBe(JSON.stringify([22, 'lines', 1, 'sku']));
		expect(inView()).toBe(true);
	});
});

/** Reads the list's matches: their text, and what hides each, if anything. */
const listed = () =>
	[...document.querySelectorAll<HTMLElement>('.au-find-hit')].map((b) =>
		[b.querySelector('.text'), b.querySelector('.why')]
			.map((e) => e?.textContent?.trim())
			.filter(Boolean)
			.join(' | ')
	);
/** Counts the table's rows on show. */
const rowsShown = () =>
	document.querySelectorAll('.au-table tbody tr[data-row]').length;

describe('a find whose match a table’s filter or search hides', () => {
	beforeEach(() => pagePicks.set(PICKS.findList, 'on'));
	afterEach(() => pagePicks.set(PICKS.findList, 'off'));

	it('marks it hidden, steps past it, counts it, and clears the filter only when asked', async () => {
		await find(sales, '{ "region": { "filter": ["North"] } }', 'jan');
		await expect.poll(marked).toBe(JSON.stringify([0, 'month']));
		expect(status()).toBe(matchAtHidden('1', '1', '1'));
		expect(listed()).toEqual(['Jan', `Jan | ${t('find.hiddenByFilter')}`]);

		// The steps stay on the one match on show.
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAtHidden('1', '1', '1'));
		expect(marked()).toBe(JSON.stringify([0, 'month']));
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		expect(marked()).toBe(JSON.stringify([0, 'month']));

		// Picked from the list, it is offered, and the filter stays until the reader agrees.
		await userEvent.click(document.querySelectorAll('.au-find-hit')[1]);
		const clear = page.getByRole('button', {
			name: t('table.clearFiltersButton')
		});
		await expect.element(clear).toBeVisible();
		expect(rowsShown()).toBe(3);
		// Picked, it isn't in view: the count has no position.
		expect(status()).toBe(
			t('find.countHidden', { count: 2, n: '2', hidden: '1' })
		);
		await userEvent.click(clear);
		await expect.poll(marked).toBe(JSON.stringify([1, 'month']));
		expect(rowsShown()).toBe(6);
		expect(status()).toBe(matchAt('2', '2'));
		expect(listed()).toEqual(['Jan', 'Jan']);
	});

	it('counts a row the filter hides once with each word anywhere, and clears the filter when asked', async () => {
		await find(sales, '{ "region": { "filter": ["North"] } }', 'jan 90');
		await userEvent.click(page.getByRole('button', { name: t('find.words') }));
		await expect.poll(status).toBe(t('find.allHidden', { count: 1, n: '1' }));
		expect(listed()).toEqual([`Jan · 90 | ${t('find.hiddenByFilter')}`]);
		await userEvent.click(document.querySelectorAll('.au-find-hit')[0]);
		await userEvent.click(
			page.getByRole('button', { name: t('table.clearFiltersButton') })
		);
		await expect.poll(marked).toBe(JSON.stringify([1, 'month']));
		expect(status()).toBe(matchAt('1', '1'));
	});

	it('marks a match the table’s search box hides, and clears the search when asked', async () => {
		await show(sales, {});
		await userEvent.click(
			page.getByRole('button', { name: t('table.searchItems') })
		);
		await userEvent.keyboard('north{Enter}');
		await expect.poll(rowsShown).toBe(3);
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await userEvent.fill(box()!, 'feb');
		await expect
			.poll(listed)
			.toEqual(['Feb', `Feb | ${t('find.hiddenBySearch')}`]);
		await userEvent.click(document.querySelectorAll('.au-find-hit')[1]);
		await userEvent.click(
			page.getByRole('button', { name: t('common.clearSearch') })
		);
		await expect.poll(marked).toBe(JSON.stringify([3, 'month']));
		expect(rowsShown()).toBe(6);
	});

	it('goes nowhere with every match hidden in a grouped table, and says so', async () => {
		await find(
			sales,
			'{ "$": { "groupBy": "region" }, "region": { "filter": ["North"] } }',
			'south'
		);
		const allHidden = t('find.allHidden', { count: 3, n: '3' });
		await expect.poll(status).toBe(allHidden);
		await userEvent.keyboard('{Enter}');
		expect(marked()).toBeUndefined();
		expect(listed().every((l) => l.endsWith(t('find.hiddenByFilter')))).toBe(
			true
		);
		// Picked from the list, it is offered, not in view: still no position.
		await userEvent.click(document.querySelectorAll('.au-find-hit')[0]);
		await expect
			.element(
				page.getByRole('button', { name: t('table.clearFiltersButton') })
			)
			.toBeVisible();
		expect(status()).toBe(allHidden);
	});

	it('places the match in view among those on show, a hidden one before it not counted', async () => {
		await find(sales, '{ "region": { "filter": ["South"] } }', 'jan');
		await expect.poll(marked).toBe(JSON.stringify([1, 'month']));
		expect(status()).toBe(matchAtHidden('1', '1', '1'));
	});
});

const failures = [
	{ test: 'adds', message: null, trace: null },
	{
		test: 'rounds',
		message: 'expected 121 to be 120',
		trace: 'AssertionError: expected 121\n    at totals.spec.ts:8:26'
	},
	{
		test: 'refuses',
		message: 'Connection refused',
		trace: 'Error: Connection refused\n    at cart.spec.ts:14:3'
	}
];
const closedTrace = '{ "trace": { "detail": "closed" } }';
/** Finds the closed trace under the `n`th failed test: a test with no trace has none. */
const traceOf = (n: number) =>
	document.querySelectorAll<HTMLDetailsElement>('details.closed-detail')[n];

describe('a closed detail', () => {
	it('shows under each row that has one, closed under its heading, and opens on a click', async () => {
		await show(failures, auiOf(closedTrace));
		await expect.poll(() => traceOf(0)?.open).toBe(false);
		expect(document.querySelectorAll('details.closed-detail').length).toBe(2);
		expect(document.querySelector('th[data-key="trace"]')).toBeNull();
		const heading = traceOf(1).querySelector('summary')!;
		expect(heading.textContent?.trim()).toBe('Trace');
		await userEvent.click(heading);
		await expect.poll(() => traceOf(1)?.open).toBe(true);
		expect(traceOf(0)?.open).toBe(false);
	});

	it('opens when a find’s match is inside it, so no match counted is left hidden', async () => {
		await find(failures, closedTrace, 'cart.spec');
		await expect.poll(marked).toBe(JSON.stringify([2, 'trace']));
		expect(traceOf(1)?.open).toBe(true);
		expect(traceOf(0)?.open).toBe(false);
		expect(inView()).toBe(true);
		expect(status()).toBe(matchAt('1', '1'));
	});

	it('counts a word inside it for its row with each word anywhere, and opens it on the way', async () => {
		await find(failures, closedTrace, 'refuses cart');
		await userEvent.click(page.getByRole('button', { name: t('find.words') }));
		await expect.poll(status).toBe(matchAt('1', '1'));
		await expect.poll(marked).toBe(JSON.stringify([2, 'test']));
		expect(traceOf(1)?.open).toBe(false);
		await userEvent.keyboard('{Enter}');
		await expect.poll(marked).toBe(JSON.stringify([2, 'trace']));
		expect(traceOf(1)?.open).toBe(true);
		expect(status()).toBe(matchAt('1', '1'));
	});

	it('marks a match on an open detail’s line too', async () => {
		await find(failures, '{ "trace": { "detail": true } }', 'cart.spec');
		await expect.poll(marked).toBe(JSON.stringify([2, 'trace']));
		expect(status()).toBe(matchAt('1', '1'));
	});
});

const matchAtHidden = (at: string, n: string, hidden: string) =>
	t('find.matchAtHidden', { at, n, hidden });
