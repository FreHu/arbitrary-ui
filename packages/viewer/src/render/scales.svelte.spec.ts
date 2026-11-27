import { describe, expect, it } from 'vitest';
import numbers from '@arbitrary-ui/examples/blocks/values-that-read-themselves/numbers.json';
import numbersOptions from '@arbitrary-ui/examples/blocks/values-that-read-themselves/numbers.hints.json?raw';
import { auiOf, show } from './table-testing';

/** Lists each cell's color layer in a column, by row, in whichever table has that heading. */
function layers(column: string): string[] {
	const th = [...document.querySelectorAll('thead th')].find((t) =>
		t.textContent?.trim().startsWith(column)
	);
	if (!th) throw new Error(`no heading "${column}"`);
	const table = th.closest('table')!;
	const i = [...table.querySelectorAll('thead th')].indexOf(th);
	return [...table.querySelectorAll('tbody tr')].map(
		(tr) =>
			(tr.children[i] as HTMLElement | undefined)?.style.getPropertyValue(
				'--scale-bg'
			) ?? ''
	);
}

describe('a color scale’s range', () => {
	// Ratings out of 5 that all came in high: by their own spread, 3.8 would read as the worst.
	const ratings = [
		{ shop: 'Brno', rating: 3.8 },
		{ shop: 'Prague', rating: 4.9 },
		{ shop: 'Ostrava', rating: 6 }
	];
	const ts = () =>
		[...document.querySelectorAll('tbody td[data-key="rating"]')].map((td) =>
			(td as HTMLElement).style.getPropertyValue('--t')
		);

	it('runs over the option’s range, a value past it held at the end', async () => {
		await show(ratings, { rating: { scale: 'shade', range: [1, 5] } });
		expect(ts()).toEqual(['0.7000', '0.9750', '1.0000']);
		expect(layers('Rating')[0]).toContain('38.5%');
	});

	it('runs over the column’s own values without one', async () => {
		await show(ratings, { rating: { scale: 'shade' } });
		expect(ts()).toEqual(['0.0000', '0.5000', '1.0000']);
	});
});

describe('color scales', () => {
	it('profit diverges red below zero and blue above; visits get bars', async () => {
		await show(numbers, auiOf(numbersOptions));
		// Every cell, whole: the colors each side of zero, the bars, and their shares.
		expect({
			profit: layers('Profit'),
			visits: layers('Visits')
		}).toMatchSnapshot();
	});
});
