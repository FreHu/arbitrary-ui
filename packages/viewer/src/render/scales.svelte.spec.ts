import { describe, expect, it } from 'vitest';
import numbers from '@arbitrary-ui/examples/03-text-and-encodings/24-numbers-in-disguise.json';
import numbersHints from '@arbitrary-ui/examples/03-text-and-encodings/24-numbers-in-disguise.hints.json?raw';
import { hintsOf, show } from './table-testing';

/** Each cell's colour layer in a column, by row, in whichever table has that heading. */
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

describe('colour scales', () => {
	it('profit diverges red below zero and blue above; visits get bars', async () => {
		await show(numbers, hintsOf(numbersHints));
		const profit = layers('Profit');
		expect(profit.some((l) => l.includes('var(--scale-neg)'))).toBe(true);
		expect(profit.some((l) => l.includes('var(--scale-pos)'))).toBe(true);
		const visits = layers('Visits');
		expect(visits.every((l) => l.startsWith('linear-gradient(to right'))).toBe(
			true
		);
		// Every cell, whole, so a change to the shares or the CSS shows in the diff.
		expect({ profit, visits }).toMatchSnapshot();
	});
});
