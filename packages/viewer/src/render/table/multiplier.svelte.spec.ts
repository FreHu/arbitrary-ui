// Shows a column under a `multiplier`: every figure the page works out from it is on the scale of its cells.
import { describe, expect, it } from 'vitest';
import { auiOf, show } from '../table-testing';

const rows = [
	{ city: 'Brno', day: '2026-01-05', load: 1234, size: 2 },
	{ city: 'Brno', day: '2026-02-05', load: 1500, size: 3 },
	{ city: 'Praha', day: '2026-01-07', load: 1357, size: 5 },
	{ city: 'Praha', day: '2026-02-07', load: 1111, size: 8 }
];
const load = { multiplier: 10_000, aggregate: 'sum' };

/** Shows the rows with `$`'s options, and gives all the page says, a tooltip's text among it. */
async function said(root: object, column: object = load) {
	await show(
		rows,
		auiOf(JSON.stringify({ $: root, load: { ...load, ...column } })),
		{ locale: 'en-US', timeZone: 'UTC' }
	);
	const text = () =>
		[...document.querySelectorAll('td, text, .tick, figcaption, span, tfoot *')]
			.filter((e) => !e.children.length)
			.map((e) => e.textContent?.trim() ?? '');
	return text;
}
/** Finds figures on the scale the data is written in: thousands, where every cell shows millions. */
const unscaled = (texts: string[]) =>
	texts.filter((t) => /^[≥≤−+]?\s?\d,\d{3}(?:\.\d+)?$/.test(t));

describe('a column under a multiplier', () => {
	it('has its total on the scale of its cells', async () => {
		const text = await said({});
		await expect.poll(text).toContain('52,020,000');
		expect(unscaled(text())).toEqual([]);
	});

	it.each(['bar', 'pie', 'treemap', 'boxPlot', 'line'])(
		'and what a %s chart of its groups says',
		async (chart) => {
			const text = await said({
				groupBy: chart === 'line' ? 'day' : 'city',
				measure: 'load',
				chart
			});
			await expect
				.poll(() => document.querySelector('figure svg, figure'))
				.toBeTruthy();
			await expect
				.poll(() => text().some((t) => /\d0,000$/.test(t)))
				.toBe(true);
			expect(unscaled(text())).toEqual([]);
		}
	);

	it('and the axes of a scatter', async () => {
		const text = await said({ scatter: { x: 'size', y: 'load' } });
		await expect
			.poll(() => document.querySelectorAll('figure svg circle').length)
			.toBeGreaterThan(3);
		expect(unscaled(text())).toEqual([]);
		expect(text().some((t) => /^\d+,\d{3},000$/.test(t))).toBe(true);
	});

	it('and the figures under Spread', async () => {
		const text = await said({}, { valueDistribution: true });
		await expect
			.poll(() => document.querySelector('.au-distribution, thead svg'))
			.toBeTruthy();
		expect(unscaled(text())).toEqual([]);
	});

	it('and its color scale takes the numbers as written', async () => {
		await said({}, { scale: 'shade', range: [1000, 2000] });
		await expect
			.poll(
				() =>
					new Set(
						[...document.querySelectorAll<HTMLElement>('.au-td.au-scaled')].map(
							(td) => td.style.getPropertyValue('--scale-bg')
						)
					).size
			)
			.toBeGreaterThan(2);
	});
});
