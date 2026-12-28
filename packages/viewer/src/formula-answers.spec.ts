// Holds formulas to the answer a person means by them, worked out by hand and never taken from a build
// (formula-answers.csv, over the items in formula-answers.json): `right`, whole, an answer per item. `0.21.0` is what
// that version gave, as its command line told it. `gives` stands where the app gives something else than the answer, and `why` says why; `open` waits for a decision.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { formulaTrialOf, type TableTrial } from './report';
import answers from './formula-answers.csv?raw';
import data from './formula-answers.json';

const { value } = parseResponse(answers, 'formula-answers.csv');
const rows = value as Record<string, string | null>[];
const of = (name: string) =>
	rows
		.filter((r) => r.data === name)
		.map(({ formula, right, gives, why }) => ({
			formula: formula!,
			right: right!,
			gives: gives ?? '',
			why: why ?? ''
		}));

const number = (n: number) => String(Number(n.toPrecision(12)));

/** Says a value whole: `EUR 24.99`, `8%`, `1800s`, `true`. */
function whole(v: unknown, { unit, multiplier = 1 }: TableTrial): string {
	if (v === null || v === undefined) return 'none';
	const scale = (currency: string) =>
		typeof multiplier === 'number' ? multiplier : (multiplier[currency] ?? 1);
	if (isPlainObject(v)) {
		const { amount, currency } = v as { amount: number; currency: string };
		return `${currency} ${number(amount * scale(currency))}`;
	}
	if (typeof v !== 'number')
		return typeof v === 'string' ? v : JSON.stringify(v);
	if (unit === 'ms') return `${number(v / 1000)}s`;
	return number(v * scale('')) + (unit === 'percent' ? '%' : '');
}

describe.each(
	Object.entries<{ items: object[]; options?: object; anyCurrency?: boolean }>(
		data
	)
)('%s', (name, { items, options = {}, anyCurrency }) => {
	const { auiOptions } = parseAui(JSON.stringify(options));
	it.each(of(name))('$formula', ({ formula, right, gives, why }) => {
		const [trial] = formulaTrialOf(formula, items, auiOptions, {
			locale: 'en-US',
			timeZone: 'UTC'
		});
		const given = new Map(trial.values.map((x) => [x.key, x.value]));
		const said = items.map((_, i) =>
			given.has(i) ? whole(given.get(i), trial) : 'fails'
		);
		// The second reviewer's answers say no currency.
		const told = said.join(' | ');
		expect(anyCurrency ? told.replace(/\b[A-Z]{3} (?=-?\d)/g, '') : told).toBe(
			gives || right
		);
		// What is marked as another answer has a reason, and is one.
		expect(!gives).toBe(!why);
		expect(gives).not.toBe(right);
	});
});
