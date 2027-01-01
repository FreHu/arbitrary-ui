// A column whose values have names: what it sorts by, and which code a typed name is.
import { describe, expect, it } from 'vitest';
import { columnType } from './column-type';
import { valueCounts } from './filters';
import { readAsShown } from './shown-table';
import { sortRows } from './table';

describe('a column whose values have names', () => {
	const sorted = (
		codes: unknown[],
		values: Record<string, string>,
		dir: 'asc' | 'desc' = 'asc'
	) => {
		const rows = codes.map((c, key) => ({ key, cells: { c } }));
		const { reads } = columnType(rows, 'c', { format: 'text', values });
		return sortRows(rows, 'c', dir, reads, undefined, 'en').map(
			(r) => r.cells.c
		);
	};
	const countries = {
		AD: 'Andorra',
		AE: 'United Arab Emirates',
		AF: 'Afghanistan',
		AX: 'Åland Islands'
	};

	it('sorts by them, a value without one by itself, an empty one last', () => {
		const codes = ['AE', null, 'AD', 'Bhutan', 'AX', 'AF'];
		const up = ['AF', 'AX', 'AD', 'Bhutan', 'AE', null];
		expect(sorted(codes, countries)).toEqual(up);
		expect(sorted(codes, countries, 'desc')).toEqual([
			...up.slice(0, -1).reverse(),
			null
		]);
	});

	it('sorts by codes that are all numbers', () => {
		const levels = { 1: 'Low', 2: 'Medium', 10: 'High' };
		expect(sorted([10, 1, 2], levels)).toEqual([1, 2, 10]);
		expect(sorted(['10', '1', '2'], levels)).toEqual(['1', '2', '10']);
	});

	it('sorts by numbers though a code beside them is none, which comes after', () => {
		const levels = { 1: 'Low', 2: 'Medium', 3: 'High', unknown: 'Any' };
		expect(sorted([3, 1, 2, 3], levels)).toEqual([1, 2, 3, 3]);
		expect(sorted(['3', 'unknown', null, '1', '2'], levels)).toEqual([
			'1',
			'2',
			'3',
			'unknown',
			null
		]);
	});

	it.each([
		['P1', 'P2', 'P10'],
		['sev-1', 'sev-2', 'sev-10']
	])('sorts codes alike but for their number by it: %s, %s, %s', (a, b, c) => {
		const names = { [a]: 'Urgent', [b]: 'High', [c]: 'Low', none: 'Any' };
		expect(sorted([c, 'none', a, b], names)).toEqual([a, b, c, 'none']);
	});

	it('sorts words by their names beside a number, or beside codes of other letters', () => {
		const names = { AT: 'Austria', BE: 'Belgium', 7: 'Aruba' };
		expect(sorted(['BE', '7', 'AT'], names)).toEqual(['7', 'AT', 'BE']);
		const rooms = { A1: 'Kitchen', B2: 'Attic', C3: 'Hall' };
		expect(sorted(['A1', 'B2', 'C3'], rooms)).toEqual(['B2', 'C3', 'A1']);
	});

	it('sorts two codes of one name by their codes, and yes or no by its name', () => {
		expect(
			sorted(['PD', 'O', 'P'], { P: 'Paid', PD: 'Paid', O: 'Open' })
		).toEqual(['O', 'P', 'PD']);
		expect(sorted([false, true], { true: 'Active', false: 'Retired' })).toEqual(
			[true, false]
		);
	});

	it('sorts a list of them by the names it shows', () => {
		expect(sorted([['AE'], ['AD', 'AE'], ['AF']], countries)).toEqual([
			['AF'],
			['AD', 'AE'],
			['AE']
		]);
	});

	it('keeps the order of amounts and dates beside one named word', () => {
		const none = { none: 'A word' };
		expect(sorted([30, 'none', 4], none)).toEqual([4, 30, 'none']);
		expect(
			sorted(['2026-02-01', 'none', '2025-12-01'], none).slice(0, 2)
		).toEqual(['2025-12-01', '2026-02-01']);
	});

	it('under a mask keeps the order the mask gives', () => {
		const value = readAsShown([{ c: 'AE' }, { c: 'AF' }, { c: 'AD' }], {
			c: { mask: 'redact' }
		}).doc as {
			c: string;
		}[];
		expect(
			sorted(
				value.map((r) => r.c),
				countries
			)
		).toEqual(value.map((r) => r.c));
	});

	it('is counted in its filter by them, where counts are equal', () => {
		const rows = ['AE', 'AD', 'AF', 'AD'].map((c, key) => ({
			key,
			cells: { c }
		}));
		const { names } = columnType(rows, 'c', { values: countries }).reads;
		expect(
			valueCounts(rows, 'c', undefined, 'en', names).map((v) => v.key)
		).toEqual(['AD', 'AF', 'AE']);
		const levels = ['P2', 'P10', 'P1'].map((c, key) => ({ key, cells: { c } }));
		const values = { P1: 'Urgent', P2: 'High', P10: 'Low' };
		const reads = columnType(levels, 'c', { values }).reads;
		expect(
			valueCounts(levels, 'c', undefined, 'en', reads.names).map((v) => v.key)
		).toEqual(['P1', 'P2', 'P10']);
	});
});
