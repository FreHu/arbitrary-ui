import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { show, table } from './table-testing';
import './layout.css';

const order = {
	orderId: 'ORD-5000',
	name: 'Ann Novak',
	markdownDescription: 'Ships **today**',
	placedAt: '2026-04-13T18:28:47.376Z',
	paid: true,
	status: 'delivered',
	email: 'ann.novak@example.com',
	website: 'https://example.com/orders/5000',
	quantity: 3,
	amount: 387,
	currency: 'EUR',
	deliveryTime: 'PT36H',
	customer: { city: 'Brno', country: 'CZ' },
	tags: ['gift', 'express'],
	notes: null
};

/** Reads each field's kind, as shown by its icon; `''` for one that shows none. */
const EXPECTED = {
	orderId: 'id',
	name: 'text',
	markdownDescription: 'markdown',
	placedAt: 'date',
	paid: 'bool',
	status: 'chip',
	email: 'email',
	website: 'link',
	quantity: 'number',
	amount: 'money',
	currency: 'chip',
	deliveryTime: 'duration',
	customer: 'object',
	tags: 'list'
};

/** Reads, per field in `within`, the kind its icon shows. */
const kinds = (within: Element, field: string) =>
	Object.fromEntries(
		[...within.querySelectorAll(field)].map((f) => [
			f.getAttribute('data-key'),
			f.querySelector('.au-kind')?.getAttribute('data-kind') ?? ''
		])
	);

/** Measures the heights of the fields' lines, with the icons shown and then taken away. */
function heightsWithAndWithout(lines: () => Element[]) {
	const heights = () => lines().map((l) => l.getBoundingClientRect().height);
	const shown = heights();
	const off = document.createElement('style');
	off.textContent = '.au-kind { display: none }';
	document.head.append(off);
	const hidden = heights();
	off.remove();
	return { shown, hidden };
}

describe('the kind of each field, as an icon before its label', () => {
	it('in a card, the same per column in every card, and no taller', async () => {
		const second = {
			...order,
			orderId: 'ORD-5001',
			notes: 'Leave at the door'
		};
		const detail = Object.fromEntries(
			Object.keys(order).map((k) => [k, { detail: true }])
		);
		await show([order, second], detail);
		await expect.poll(() => table().classList.contains('au-cards')).toBe(true);
		const [first, next] = [...table().querySelectorAll('tr.au-detail')];
		expect(kinds(first, '.details > [data-key]')).toEqual(EXPECTED);
		// The column's kind, from its first filled value: the same icon in each card.
		expect(kinds(next, '.details > [data-key]')).toEqual({
			...EXPECTED,
			notes: 'text'
		});
		const { shown, hidden } = heightsWithAndWithout(() => [
			...first.querySelectorAll('.details > [data-key]')
		]);
		expect(shown).toEqual(hidden);
	});

	it('in an object’s fields, and no taller', async () => {
		await page.viewport(1400, 1000);
		await render(Preview, {
			value: order,
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		const fields = () => document.querySelector('.au-fields')!;
		await expect.poll(() => document.querySelector('.au-fields')).toBeTruthy();
		// The customer is a section of its own, its fields with their own icons; an empty field none.
		const inline: Record<string, string> = { ...EXPECTED, notes: '' };
		delete inline.customer;
		expect(kinds(fields(), ':scope > .au-field')).toEqual(inline);
		const section = document.querySelector('[data-key="customer"]')!;
		expect(kinds(section, '.au-field')).toEqual({
			city: 'text',
			country: 'chip'
		});
		// Hidden from screen readers: the label names the field.
		expect(
			[...document.querySelectorAll('.au-kind')].every(
				(i) => i.getAttribute('aria-hidden') === 'true'
			)
		).toBe(true);
		const { shown, hidden } = heightsWithAndWithout(() => [
			...fields().querySelectorAll(':scope > .au-field')
		]);
		expect(shown).toEqual(hidden);
	});

	it('names its kind when hovered; an empty field’s blank icon names none', async () => {
		await render(Preview, {
			value: order,
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await expect.poll(() => document.querySelector('.au-fields')).toBeTruthy();
		const named = (key: string) =>
			document
				.querySelector(`.au-fields > .au-field[data-key="${key}"] .au-kind`)
				?.getAttribute('data-tooltip');
		expect(named('placedAt')).toBe('Date and time');
		expect(named('status')).toBe('Category');
		expect(named('amount')).toBe('Amount of money');
		expect(named('notes')).toBeNull();
	});
});
