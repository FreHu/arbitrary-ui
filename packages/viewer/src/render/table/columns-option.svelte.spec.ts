import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { auiOf, show } from '../table-testing';
import '../layout.css';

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
});
