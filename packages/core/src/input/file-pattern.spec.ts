import { describe, expect, it } from 'vitest';
import { entryPatterns, matchesName } from './file-pattern';

describe('matchesName', () => {
	it('matches a whole name, * as any run and ? as one character', () => {
		expect(matchesName(['statement-*.csv'], 'statement-2026-12.csv')).toBe(
			true
		);
		expect(matchesName(['statement-*.csv'], 'statement-.csv')).toBe(true);
		expect(matchesName(['statement-*.csv'], 'old-statement-1.csv')).toBe(false);
		expect(matchesName(['statement-*.csv'], 'statement-1.csv.bak')).toBe(false);
		expect(matchesName(['q?.json'], 'q3.json')).toBe(true);
		expect(matchesName(['q?.json'], 'q10.json')).toBe(false);
	});

	it('reads every other character as itself, dots and brackets included', () => {
		expect(matchesName(['orders.json'], 'orders.json')).toBe(true);
		expect(matchesName(['orders.json'], 'ordersXjson')).toBe(false);
		expect(matchesName(['[draft] notes.json'], '[draft] notes.json')).toBe(
			true
		);
		expect(matchesName(['(a)+b.json'], '(a)+b.json')).toBe(true);
	});

	it('ignores letter case', () => {
		expect(matchesName(['statement-*.csv'], 'Statement-1.CSV')).toBe(true);
	});

	it('matches when any pattern of a list does', () => {
		const list = ['statement-*.csv', 'statement-*.xlsx'];
		expect(matchesName(list, 'statement-1.xlsx')).toBe(true);
		expect(matchesName(list, 'statement-1.json')).toBe(false);
		expect(matchesName([], 'statement-1.csv')).toBe(false);
	});
});

describe('entryPatterns', () => {
	it('reads a pattern or a list, and refuses an empty one and one that names a folder', () => {
		expect(entryPatterns('statement-*.csv')).toEqual(['statement-*.csv']);
		expect(entryPatterns(['a.json', 'b.json'])).toEqual(['a.json', 'b.json']);
		for (const no of [
			' ',
			'2026/statement-*.csv',
			'**\\*.csv',
			[],
			['a', ''],
			3
		])
			expect(entryPatterns(no), String(no)).toBeUndefined();
	});
});
