// A big table's search runs a slice at a time; the reader can stop it and keep what it found.
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { show, text } from '../table-testing';

/**
 * Holds enough rows that a search takes many slices. The query below is in an amount's shown text
 * only ("12,512"), not in its raw value, so matches keep coming as the shown text is indexed.
 */
const rows = Array.from({ length: 300_000 }, (_, i) => ({
	city: i % 2 ? 'Vienna' : 'Prague',
	amount: i
}));
const readout = () => /([\d,]+) of 300,000 · stopped at (\d+)%/.exec(text());

it('stops a big table’s search on the reader’s word, keeping the rows found so far', async () => {
	await show(rows);
	await page.getByRole('button', { name: 'Search items' }).click();
	const box = page.getByPlaceholder(/^Search [\d,]+ items?…$/);
	await box.fill(',5');
	const stop = page.getByRole('button', { name: 'Stop' });
	await expect.element(stop).toBeVisible();
	// In the page, at once: a click sent from outside may come after the search is through.
	(stop.element() as HTMLElement).click();

	await expect.poll(readout).not.toBeNull();
	expect(stop.query()).toBeNull();
	const [, found, percent] = readout()!;
	expect(Number(percent)).toBeLessThan(100);
	// Nothing more comes in after the stop.
	await new Promise((r) => setTimeout(r, 500));
	expect(readout()?.[1]).toBe(found);

	// Another query starts over, and runs to the end.
	await box.fill('Vienna');
	await expect.poll(text, { timeout: 30_000 }).toContain('150,000 of 300,000');
	expect(text()).not.toMatch(/stopped/);
}, 60_000);
