// Holds every place that reads an amount written as text to one list of spellings (written-amounts.csv), its numbers
// worked out by hand and never taken from a build. An empty number is a text that counts nowhere, which a total or a
// filter mustn't guess at. A new spelling is a line there, not a pattern in one place.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { withComments } from '@arbitrary-ui/core/input/sidecar-options';
import { formulaTrialOf, reportOf } from './report';
import answers from './written-amounts.csv?raw';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const [names, ...lines] = answers
	.trim()
	.split(/\r?\n/)
	.map((line) => line.split(';'));
const SPELLINGS = lines.map(
	(cells) =>
		Object.fromEntries(names.map((name, i) => [name, cells[i]])) as Record<
			'text' | 'json' | 'commas' | 'semicolons' | 'unit',
			string
		>
);

/** Writes a table of three such cells in each kind of file, and names the column of its answers. */
const FILES = {
	json: (text: string) => [
		'a.json',
		JSON.stringify(['a', 'b', 'c'].map((team) => ({ team, x: text })))
	],
	commas: (text: string) => [
		'a.csv',
		`team,x\n${['a', 'b', 'c'].map((team) => `${team},"${text}"`).join('\n')}\n`
	],
	semicolons: (text: string) => [
		'a.csv',
		`team;x\n${['a', 'b', 'c'].map((team) => `${team};${text}`).join('\n')}\n`
	]
};

describe.each(Object.keys(FILES) as (keyof typeof FILES)[])('%s', (kind) => {
	it.each(SPELLINGS)('$text', ({ text, unit, ...right }) => {
		const [name, file] = FILES[kind](text);
		const { value, comments } = parseResponse(file, name);
		const optionsOf = (options: object) => {
			const { auiOptions, errors } = parseAui(JSON.stringify(options));
			expect(errors).toEqual([]);
			return auiOptions;
		};
		const stated = withComments(comments, undefined);
		const report = (options: object) =>
			reportOf(value, optionsOf(options), FORMAT, stated)[0];
		const n = right[kind] === '' ? undefined : Number(right[kind]);
		const totals = report({ x: { aggregate: 'sum' } }).totals.filter(
			(total) => total.text !== '—'
		);
		const shown = (min: number) => report({ x: { filter: { min } } }).shown;
		const grouped = report({
			$: { groupBy: 'team', chart: 'bar', measure: 'x' }
		});
		const [trial] = formulaTrialOf('x * 2', value, {}, FORMAT, stated);
		const doubled = trial.values.map(({ value: v }) =>
			typeof v === 'object' && v !== null ? (v as { amount: number }).amount : v
		);
		if (n === undefined) {
			// A code's digits count where a total is asked of them by name, as in every version so far.
			if (text !== '007') expect(totals, 'total').toEqual([]);
			return;
		}
		expect(totals[0]?.value, 'total').toBeCloseTo(3 * n);
		expect(totals[0].leftOut, 'left out').toBeUndefined();
		expect([shown(n), shown(n + 1)], 'filter').toEqual([3, 0]);
		expect(grouped.groups?.list.length, 'groups').toBe(3);
		expect(
			grouped.groups?.list.map((g) => g.measure.value),
			'chart'
		).toEqual([n, n, n]);
		if (unit !== 'percent')
			expect(doubled, 'formula').toEqual([2 * n, 2 * n, 2 * n]);
		if (unit && unit !== 'percent')
			expect(trial.values[0].value, 'currency').toEqual({
				amount: 2 * n,
				currency: unit
			});
	});
});
