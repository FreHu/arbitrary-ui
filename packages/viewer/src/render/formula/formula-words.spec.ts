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
		['tags.startsWith("a")', 'startsWith needs text, not a list'],
		['round(name)', 'round needs a number, not text'],
		['-name', '- needs a number, not text'],
		['year(qty)', 'year needs a date, not a number'],
		['tags * qty', 'Can’t use * on a list and a number'],
		['tags < qty', 'Can’t use < on a list and a number'],
		['count(qty)', 'A list was needed here, not a number']
	])('says what %s needed and what it found', (formula, text) => {
		expect(whyFailed(formula)).toBe(text);
	});
	it('reads a fault without the kinds as something else', () => {
		expect(faultText(new FormulaFault('wrong_kinds', { op: 'since' }))).toBe(
			'since needs another value, not something else'
		);
	});
});
