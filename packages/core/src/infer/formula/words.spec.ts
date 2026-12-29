import { describe, expect, it } from 'vitest';
import type { Row } from '../shape';
import { tryFormula } from './table';
import { FormulaFault } from './values';
import { faultText } from './words';

const cells = {
	name: 'Ann',
	tags: ['a', 'b'],
	qty: 2,
	when: '2026-01-05',
	price: 1.5
};
const rows: Row[] = [{ key: 0, cells }];

/** Says why the formula failed for the first item, as the chip above the table does. */
function whyFailed(formula: string): string {
	const trial = tryFormula(rows, Object.keys(cells), formula, () => undefined);
	const failure = trial.failures[0];
	expect(failure, formula).toBeDefined();
	return faultText(new FormulaFault(failure.code as never, failure.detail));
}

describe('faultText', () => {
	it.each([
		['tags.startsWith("a")', 'startsWith needs text, but “tags” is a list'],
		['round(name)', 'round needs a number, but “name” is text'],
		['-name', '- needs a number, but “name” is text'],
		['year(qty)', 'year needs a date, but “qty” is a number'],
		['tags * qty', "Can't use * on “tags” (a list) and “qty” (a number)"],
		['tags < qty', "Can't use < on “tags” (a list) and “qty” (a number)"],
		['count(qty)', '“qty” needs to be a list here, not a number'],
		['qty[0]', '“qty” needs to be a list here, not a number']
	])('says what %s needed, what it found and where', (formula, text) => {
		expect(whyFailed(formula)).toBe(text);
	});
	it('names the part that failed, not the first one read', () => {
		expect(whyFailed('name.startsWith("B") || tags.startsWith("a")')).toBe(
			'startsWith needs text, but “tags” is a list'
		);
		expect(whyFailed('name.contains(tags)')).toBe(
			'contains needs text, but “tags” is a list'
		);
	});
	it('keeps the name an inner part gave, and names a part by what was written', () => {
		expect(whyFailed('upper(tags).startsWith("A")')).toBe(
			'upper needs text, but “tags” is a list'
		);
		expect(whyFailed('round(name + "x")')).toBe(
			'round needs a number, but “name + "x"” is text'
		);
	});
	it('reads a fault without the kinds as something else', () => {
		expect(faultText(new FormulaFault('wrong_kinds', { op: 'since' }))).toBe(
			'since needs another value, not something else'
		);
	});
});

describe('a number that reads two ways', () => {
	const counts: Row[] = [
		{ '6 November': '28,893', then: '181,691', lines: ['6,420'], n: 2 },
		{ '6 November': '1188', then: '1977', lines: ['1'], n: 3 },
		{ '6 November': '10,435', then: '663', lines: ['2'], n: 4 }
	].map((cells, key) => ({ key, cells }));
	const trial = (formula: string) =>
		tryFormula(counts, Object.keys(counts[0].cells), formula, () => undefined);
	const why = (formula: string) => {
		const [f] = trial(formula).failures;
		return faultText(new FormulaFault(f.code as never, f.detail));
	};

	it('names the value, both numbers and what to write', () => {
		const text = (
			value: string,
			whole: string,
			decimal: string,
			field: string
		) =>
			`${value} could be ${whole} or ${decimal}. Write replace(${field}, ',', '') for ${whole}, or replace(${field}, ',', '.') for ${decimal}`;
		const november = ['28,893', '28893', '28.893', '`6 November`'] as const;
		for (const formula of [
			'n * `6 November`',
			'`6 November` + n',
			'`6 November` > n',
			'-`6 November`',
			'round(`6 November`)'
		])
			expect(why(formula), formula).toBe(text(...november));
		expect(why('then - `6 November`')).toBe(
			text('181,691', '181691', '181.691', 'then')
		);
	});

	it('names no part to write where a list holds it', () => {
		expect(why('sum(lines)')).toBe(
			'6,420 could be 6420 or 6.420. Use replace() to take the comma out for 6420, or to turn it into a dot for 6.420'
		);
	});

	it('gives every item once written so', () => {
		const t = trial("replace(then, ',', '') - replace(`6 November`, ',', '')");
		expect(t.values.map((v) => v.value)).toEqual([152798, 789, -9772]);
	});
});
