// Holds what a refused sum of money and a number suggests to the figure a person means: each form written in the
// message is worked out, and gives the figure worked out by hand, or isn't suggested at all.
import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '../aui-options';
import { rowsOf } from '../infer-testing';
import { tryFormula } from './table';
import { FormulaFault, type FaultCode } from './values';
import { faultText } from './words';

type Item = Record<string, unknown>;
type Options = Record<string, FieldOptions>;

const tried = (formula: string, items: Item[], options: Options = {}) =>
	tryFormula(rowsOf(items), Object.keys(items[0]), formula, (c) => options[c], {
		every: true
	});

/** Gives the message of a formula's first failure. */
function message(formula: string, items: Item[], options?: Options): string {
	const { failures } = tried(formula, items, options);
	expect(failures.length, formula).toBeGreaterThan(0);
	const [{ code, detail }] = failures;
	return faultText(new FormulaFault(code as FaultCode, detail));
}

/** Gives a formula's figures whole: `20.59` for 2059 cents. */
function whole(formula: string, items: Item[], options?: Options): number[] {
	const { values, failed, multiplier = 1 } = tried(formula, items, options);
	expect(failed, formula).toBe(0);
	return values.map(({ value }) => {
		const money = value as { amount: number; currency: string } | number;
		const [n, currency] =
			typeof money === 'number' ? [money, ''] : [money.amount, money.currency];
		const scale =
			typeof multiplier === 'number' ? multiplier : multiplier[currency];
		return Number((n * scale).toPrecision(12));
	});
}

const EUR = { currency: 'EUR' };
const cents = [
	{ total_cents: 1999, tax_cents: 100, qty: 2, months: 12, minutes: 3 },
	{ total_cents: 500, tax_cents: 50, qty: 3, months: 1, minutes: 7 }
];
const inEuros = cents.map((i) => ({ ...i, ...EUR }));
const charges = [
	{ object: 'charge', livemode: true, amount: 2000, seats: 2, currency: 'usd' },
	{ object: 'charge', livemode: true, amount: 1200, seats: 4, currency: 'jpy' }
];

describe('a price per piece added to an amount', () => {
	it.each<[string, Item[], string, number[], Options?]>([
		[
			'total_cents + 30 * qty',
			inEuros,
			'(total_cents / qty + 30) * qty',
			[20.59, 5.9]
		],
		[
			'total_cents + 30 * qty',
			cents,
			'(total_cents / qty + 30) * qty',
			[20.59, 5.9]
		],
		[
			'total_cents - qty * 30',
			inEuros,
			'(total_cents / qty - 30) * qty',
			[19.39, 4.1]
		],
		[
			'30 * qty - total_cents',
			inEuros,
			'(30 - total_cents / qty) * qty',
			[-19.39, -4.1]
		],
		[
			'sum([total_cents, 30 * qty])',
			inEuros,
			'(total_cents / qty + 30) * qty',
			[20.59, 5.9]
		],
		[
			'total_cents + 30 * qty * months',
			inEuros,
			'(total_cents / (qty * months) + 30) * qty * months',
			[27.19, 5.9]
		],
		[
			'total_cents - tax_cents + 30 * qty',
			inEuros,
			'((total_cents - tax_cents) / qty + 30) * qty',
			[19.59, 5.4]
		],
		[
			'total_cents / 100 + 0.3 * qty',
			inEuros,
			'((total_cents / 100) / qty + 0.3) * qty',
			[20.59, 5.9]
		],
		[
			'total_cents + 30 * minutes',
			inEuros,
			'(total_cents / minutes + 30) * minutes',
			[20.89, 7.1]
		],
		[
			'price + 5 * qty',
			[{ price: 20, qty: 2, ...EUR }],
			'(price / qty + 5) * qty',
			[30]
		],
		[
			'amount + 30 * seats',
			charges,
			'(amount / seats + 30) * seats',
			[20.6, 1320]
		],
		[
			'paid + 30 * qty',
			[{ paid: 1999, qty: 2, ...EUR }],
			'(paid / qty + 30) * qty',
			[20.59],
			{ paid: { multiplier: 0.01 } }
		],
		[
			'cost_micros + 500000 * clicks',
			[{ cost_micros: 1_500_000, clicks: 2, ...EUR }],
			'(cost_micros / clicks + 500000) * clicks',
			[2.5]
		]
	])('%s', (formula, items, write, figures, options) => {
		expect(message(formula, items, options)).toContain(
			`If it is a count, write ${write}`
		);
		expect(whole(write, items, options)).toEqual(figures);
	});

	it.each([
		// Divided first, the hundred of the percentage would no longer be one, and the figure 100 times too much.
		'total_cents * 21 / 100 + 30 * qty',
		// An average of the two isn't their sum.
		'avg([total_cents, 30 * qty])',
		// Nothing of it is a price per piece.
		'total_cents + 30 / qty',
		'total_cents + qty'
	])('is not suggested for %s', (formula) => {
		const text = message(formula, inEuros);
		expect(text).toContain('If “qty” is an amount of money');
		expect(text).not.toContain('write');
	});
});

describe('a plain column that may be money', () => {
	const items = [
		{ total_cents: 1999, shipping: 5, qty: 2, ...EUR },
		{ total_cents: 500, shipping: 0, qty: 3, ...EUR }
	];
	it.each([
		['total_cents + shipping', [24.99, 5]],
		['total_cents + 1.2 * shipping', [25.99, 5]],
		['total_cents + round(shipping / 2)', [22.99, 5]],
		['sum([total_cents, 1.2 * shipping])', [25.99, 5]]
	])(
		'is named by %s, which is right once its currency is set',
		(formula, figures) => {
			expect(message(formula, items)).toContain(
				'If “shipping” is an amount of money, set its currency option'
			);
			expect(whole(formula, items, { shipping: EUR })).toEqual(figures);
		}
	);
	it('is not named where there are several', () => {
		expect(message('total_cents + qty * shipping', items)).toContain(
			'If a column in “qty * shipping” is an amount of money'
		);
	});

	it.each([
		['total_cents + shipping', [24.99, 5]],
		['sum([total_cents, shipping])', [24.99, 5]],
		['sum([shipping, total_cents])', [24.99, 5]]
	])(
		'leads to the figure in two steps without a currency: %s',
		(formula, figures) => {
			const bare = items.map(({ total_cents, shipping }) => ({
				total_cents,
				shipping
			}));
			expect(message(formula, bare)).toContain('If “shipping” is an amount');
			const one: Options = { shipping: EUR };
			expect(message(formula, bare, one)).toContain(
				'If “total_cents” is an amount'
			);
			const both = { ...one, total_cents: EUR };
			expect(whole(formula, bare, both)).toEqual(figures);
		}
	);
});
