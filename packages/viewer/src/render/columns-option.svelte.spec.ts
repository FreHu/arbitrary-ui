import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { auiOf, show } from './table-testing';
import './layout.css';

const rows = [
	{ id: 1, name: 'Ann', city: 'Brno' },
	{ id: 2, name: 'Ben', city: 'Vienna' }
];
const headings = () =>
	[...document.querySelectorAll('.au-table thead th[data-key]')].map((th) =>
		th.getAttribute('data-key')
	);

describe('a columns option written oddly', () => {
	it('shows a column named twice once, and reads only the first "..."', async () => {
		await show(
			rows,
			auiOf('{ "$": { "columns": ["city", "...", "city", "id", "..."] } }')
		);
		await expect.element(page.getByText('Vienna')).toBeVisible();
		expect(headings()).toEqual(['city', 'name', 'id']);
	});

	it('reads "…", as an editor may turn three dots into, as "..." too', async () => {
		await show(rows, auiOf('{ "$": { "columns": ["city", "…"] } }'));
		await expect.element(page.getByText('Vienna')).toBeVisible();
		expect(headings()).toEqual(['city', 'id', 'name']);
	});

	it('reads "..." as the rest even where the data has a field of that name, which still shows among them', async () => {
		const odd = rows.map((r) => ({ ...r, '...': 'x', '…': 'y' }));
		await show(odd, auiOf('{ "$": { "columns": ["city", "..."] } }'));
		await expect.element(page.getByText('Vienna')).toBeVisible();
		expect(headings()).toEqual(['city', 'id', 'name', '...', '…']);
	});

	it('shows a column named twice in a list without "..." once', async () => {
		await show(rows, auiOf('{ "$": { "columns": ["id", "id", "name"] } }'));
		await expect.element(page.getByText('Ann')).toBeVisible();
		expect(headings()).toEqual(['id', 'name']);
	});
});
