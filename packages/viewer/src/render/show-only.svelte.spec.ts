// Show only this: a nested object or list set as the select option from the view, the trail above it
// widening the view again, and the preview's own search inside what it shows.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	auiOf,
	closeMenu,
	rightClick,
	show,
	showReporting
} from './table-testing';
import { box, marked, matchAt, status } from './find/find-testing';
import './layout.css';

const orders = [
	{ id: 1, customer: { name: 'Ann', city: 'Brno' }, total: 120 },
	{ id: 2, customer: { name: 'Bob', city: 'Ostrava' }, total: 80 }
];

/** Finds the cell of column `key` in row `row` of the table. */
const cellAt = (row: number, key: string) =>
	document.querySelectorAll(`.au-td[data-key="${key}"]`)[row];

/** Reads the trail above the part shown: its steps, the last the part itself. */
const trail = () =>
	[...document.querySelectorAll('.au-select-trail li')].map((li) =>
		(li.textContent ?? '').replace(/[›\s]+/g, ' ').trim()
	);

const step = (name: string) =>
	page
		.getByRole('navigation', { name: t('select.trail') })
		.getByRole('button', {
			name,
			exact: true
		});

describe('Show only this', () => {
	it('from a cell holding an object: only it shows, under a trail whose steps widen it again', async () => {
		const edits = await showReporting(orders);
		rightClick(cellAt(0, 'customer'));
		await page.getByRole('menuitem', { name: t('select.showOnly') }).click();
		await expect.poll(trail).toEqual(['$', '#1', 'customer']);
		await expect.element(page.getByText('Brno')).toBeVisible();
		expect(cellAt(1, 'customer')).toBeUndefined();
		// Save view writes it into the aui file, as any view change.
		expect(JSON.stringify(edits())).toContain('$[0].customer');

		await step('#1').click();
		await expect.poll(trail).toEqual(['$', '#1']);
		await step('$').click();
		await expect
			.poll(() => document.querySelector('.au-select-trail'))
			.toBeNull();
		// The whole list again: both orders, a row each.
		await expect.poll(() => cellAt(1, 'customer')).toBeTruthy();
		expect(JSON.stringify(edits())).not.toContain('select');
	});

	it('isn’t offered on a cell holding a plain value', async () => {
		await show(orders);
		rightClick(cellAt(0, 'total'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(
			page.getByRole('menuitem', { name: t('select.showOnly') }).query()
		).toBeNull();
		await closeMenu();
	});

	it('shows the trail for a select option the aui file sets, its $ turning it off', async () => {
		const edits = await showReporting(
			{ shop: 'Brno', orders },
			'{ "$": { "select": "$.orders" } }'
		);
		await expect.poll(trail).toEqual(['$', 'orders']);
		await step('$').click();
		await expect.element(page.getByText('Brno').first()).toBeVisible();
		expect(JSON.stringify(edits())).toContain('select');
	});
});

describe('the preview’s own search, under a select option', () => {
	it('finds and marks a match inside the part shown, by its place in the document', async () => {
		await show(
			{ shop: 'Brno shop', orders },
			auiOf('{ "$": { "select": "$.orders" } }')
		);
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await userEvent.fill(box()!, 'brno');
		// The shop's name is outside the part: one match, the customer's city.
		await expect.poll(status).toBe(matchAt('1', '1'));
		await expect
			.poll(marked)
			.toBe(JSON.stringify(['orders', 0, 'customer', 'city']));
	});
});
