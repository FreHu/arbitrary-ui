import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { show } from './table-testing';

const customers = Array.from({ length: 30 }, (_, i) => ({
	name: `Customer ${i}`,
	iban: `CZ65 0800 0000 1920 0014 54${String(i).padStart(2, '0')}`
}));

const rows = () =>
	[...document.querySelectorAll('.au-table tbody tr')].map((r) =>
		r.textContent?.trim()
	);

describe('a masked column', () => {
	it('shows only the mask, and search can’t find what it hides', async () => {
		await show(customers, { iban: { mask: 'redact' } });
		const table = document.querySelector('.au-table')!;
		expect(table.textContent).not.toContain('CZ65');
		expect(
			table.querySelectorAll('td[data-key="iban"]')[0].textContent?.trim()
		).toBe(REDACTED);
		await page.getByRole('button', { name: 'Search items' }).click();
		await userEvent.keyboard('1920');
		await expect
			.poll(rows)
			.toEqual([expect.stringMatching(/^No matches\s*Clear search$/)]);
	});
});
