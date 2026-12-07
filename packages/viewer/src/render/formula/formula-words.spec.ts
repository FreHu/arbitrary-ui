import { describe, expect, it } from 'vitest';
import type { Row } from '@arbitrary-ui/core/infer/shape';
import { tryFormula } from '@arbitrary-ui/core/infer/formula/table';
import { FormulaFault } from '@arbitrary-ui/core/infer/formula/values';
import { faultText } from './formula-words';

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
		['tags * qty', 'Can’t use * on “tags” (a list) and “qty” (a number)'],
		['tags < qty', 'Can’t use < on “tags” (a list) and “qty” (a number)'],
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
