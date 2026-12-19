// Goes to a find's match where the views show it somewhere other than its own row: in a group of a
// grouped table, in a cell of items, as a card, in a table split into its lists.
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { auiOf, show } from '../table-testing';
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
		(tr) => tr.querySelector('td')?.textContent?.trim() === name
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
		let deep: unknown = { word: 'needle' };
		for (let i = 0; i < 40; i++) deep = { level: i, inner: deep };
		await show(
			[
				{ id: 1, deep },
				{ id: 2, deep: null }
			],
			{}
		);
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
