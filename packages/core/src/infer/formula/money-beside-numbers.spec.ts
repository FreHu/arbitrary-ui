// Lists every operation that takes an amount, and what it gives beside a plain number: for one in cents (Stripe's
// 2000 is $20.00) and one in whole units. An amount counts by the file's number and is given whole, so a plain
// number written beside one in cents is a number of cents. A number of the data keeps what it is: a percentage, a
// count, a length.
import { describe, expect, it } from 'vitest';
import { rowsOf } from '../infer-testing';
import { tryFormula, type FormulaTrial } from './table';

const FAILS = 'fails';
/** Holds each operation over an amount `A` of 2000, and what it gives in cents, then in whole units; one where they are alike. */
const TABLE: [string, unknown, unknown?][] = [
	// Added to or taken from a written number, which counts as the file does. A column without a unit says nothing.
	['A + 0', '$20', '$2000'],
	['A + 10', '$20.1', '$2010'],
	['10 + A', '$20.1', '$2010'],
	['A - 10', '$19.9', '$1990'],
	['10 - A', '$-19.9', '$-1990'],
	['sum([A, 10])', '$20.1', '$2010'],
	['avg([A, 10])', '$10.05', '$1005'],
	['A + n', FAILS],
	['sum([A, n])', FAILS],
	['10 / A', FAILS],
	['300 % A', FAILS],
	// Scaled.
	['A * 10', '$200', '$20000'],
	['10 * A', '$200', '$20000'],
	['A / 10', 200, '$200'],
	['A % 300', '$2', '$200'],
	['-A', '$-20', '$-2000'],
	['A / 3', '$6.66666666667', '$666.666666667'],
	['round(A / 3)', '$6.67', '$667'],
	['floor(A / 3)', '$6.66', '$666'],
	['A * 0.0092', '$0.184', '$18.4'],
	// Made whole by hand, once, whichever side the hundred is on.
	['A / 100', '$20'],
	['A * 0.01', '$20'],
	['0.01 * A', '$20'],
	['(no ? A : 1000) / 100', '$10'],
	// Compared by the file's number.
	['A == 2000', true],
	['A > 1500', true],
	['1500 < A', true],
	['A in [2000]', true],
	// Picked: the number beside an amount counts as it does.
	['max(A, 5000)', '$50', '$5000'],
	['max(5000, A)', '$50', '$5000'],
	['max([A, 5000])', '$50', '$5000'],
	['min(A, 10)', '$0.1', '$10'],
	['firstOf(gone, A)', '$20', '$2000'],
	['firstOf(A, 0)', '$20', '$2000'],
	['first([10, A])', '$0.1', '$10'],
	['last([A, 10])', '$0.1', '$10'],
	['yes ? A : 0', '$20', '$2000'],
	['no ? A : 0', '$0'],
	['no ? A : 10', '$0.1', '$10'],
	['no ? A : yes ? 10 : A', '$0.1', '$10'],
	['no ? A : null', null],
	["no ? A : 'none'", 'none'],
	['l.(no ? A : 5)', ['$0.05'], ['$5']],
	['max(l[].A) + A', '$23', '$2300'],
	// With no amount beside it, a number is one.
	['no ? gone : 0', 0],
	['yes ? n : 0', 7],
	// Taken apart, or written.
	['amount(A)', 2000],
	['A / A', 1],
	['string(A)', '20 USD', '2000 USD'],
	['[A, 10]', ['$20', 10], ['$2000', 10]]
];

/** Writes an amount as its cell would show it, by how much one of its numbers stands for. */
const written = (
	v: unknown,
	multiplier: FormulaTrial['multiplier'] = 1
): unknown => {
	if (Array.isArray(v)) return v.map((x) => written(x));
	if (typeof v !== 'object' || v === null || !('amount' in v)) return v;
	const { amount, currency } = v as { amount: number; currency: string };
	const by = typeof multiplier === 'number' ? multiplier : multiplier[currency];
	return `$${Number((amount * by).toPrecision(12))}`;
};

describe('an amount beside a plain number', () => {
	it.each(TABLE)('%s', (formula, inCents, whole = inCents) => {
		const given = (name: string, more: object) => {
			const flags = { ...more, yes: true, no: false, currency: 'usd' };
			const item = {
				...flags,
				[name]: 2000,
				n: 7,
				percent_off: 3000,
				seats: 3000,
				took_ms: 3000,
				gone: null,
				l: [{ ...flags, [name]: 300 }]
			};
			const { values, failed, multiplier } = tryFormula(
				rowsOf([item]),
				Object.keys(item),
				formula.replace(/\bA\b/g, name),
				() => undefined,
				{ every: true }
			);
			return failed ? FAILS : written(values[0].value, multiplier);
		};
		expect(given('amount', { object: 'charge', livemode: true })).toEqual(
			inCents
		);
		expect(given('total', {})).toEqual(whole);
	});
});

describe('a number of the data picked from beside an amount', () => {
	it.each(['percent_off', 'seats', 'took_ms'])(
		'%s stays what it is',
		(other) => {
			const items = [
				{
					object: 'coupon',
					livemode: true,
					no: false,
					amount: 2000,
					[other]: 3000,
					gone: null,
					currency: 'usd'
				},
				{
					object: 'coupon',
					livemode: true,
					no: false,
					amount: null,
					[other]: 3000,
					gone: null,
					currency: null
				}
			];
			for (const [formula, small] of [
				['max(A, N)'],
				['max([N, A])'],
				['firstOf(gone, N, A)'],
				['firstOf(N, 0)'],
				['first([N, A])'],
				['last([A, N])'],
				['no ? A : N'],
				['N != null ? N : A'],
				['no ? A : no ? 0 : N'],
				['min(A, N)', true]
			] as const) {
				const { values, failed, multiplier } = tryFormula(
					rowsOf(items),
					Object.keys(items[0]),
					formula.replace(/\bA\b/g, 'amount').replace(/\bN\b/g, other),
					() => undefined,
					{ every: true }
				);
				expect(failed, formula).toBe(0);
				// The highest of an amount and a number without a unit is of one kind, and it is held against the amount
				// as the file counts: 3000 is $30. Chosen by a condition, a number stays what it is.
				const compared = /^(min|max)/.test(formula) && other === 'seats';
				const plain = compared ? '$30' : 3000;
				expect(
					values.map(({ value }) => written(value, multiplier)),
					formula
				).toEqual([small ? '$20' : plain, 3000]);
			}
		}
	);
});

describe('a column of amounts', () => {
	const column = (
		formula: string,
		items: Record<string, unknown>[]
	): [string | undefined, unknown[]] => {
		const { kind, values, multiplier } = tryFormula(
			rowsOf(items),
			Object.keys(items[0]),
			formula,
			() => undefined,
			{ every: true }
		);
		return [kind, values.map(({ value }) => written(value, multiplier))];
	};

	it('holds no bare number, where an item has no amount to tell by', () => {
		const items = [
			{
				object: 'charge',
				livemode: true,
				paid: true,
				amount: 2000,
				currency: 'usd'
			},
			{
				object: 'charge',
				livemode: true,
				paid: false,
				amount: null,
				currency: 'eur'
			},
			{
				object: 'charge',
				livemode: true,
				paid: false,
				amount: 500,
				currency: 'usd'
			}
		];
		expect(column('paid ? amount : 0', items)).toEqual([
			'money',
			['$20', '$0', '$0']
		]);
		expect(column('firstOf(amount, 700)', items)).toEqual([
			'money',
			['$20', '$7', '$5']
		]);
	});

	it('takes the currency and the scale the missing amount would have had', () => {
		const items = [
			{
				object: 'charge',
				livemode: true,
				amount: 2000,
				amount_EUR: 18,
				currency: 'usd'
			},
			{
				object: 'charge',
				livemode: true,
				amount: null,
				amount_EUR: null,
				currency: 'usd'
			},
			{
				object: 'charge',
				livemode: true,
				amount: null,
				amount_EUR: null,
				currency: 'jpy'
			}
		];
		expect(column('firstOf(amount_EUR, 0)', items)).toEqual([
			'money',
			['$18', '$0', '$0']
		]);
		expect(column('firstOf(amount, 1000)', items)).toEqual([
			'money',
			['$20', '$10', '$1000']
		]);
	});

	it('leaves a number bare that may be another of the data', () => {
		const items = [
			{ percent_off: 25, amount_off: null, currency: 'usd' },
			{ percent_off: null, amount_off: 5, currency: 'usd' }
		];
		expect(column('firstOf(percent_off, amount_off)', items)[1]).toEqual([
			25,
			'$5'
		]);
	});

	it('keeps its texts and its gaps, and one of plain numbers stays one', () => {
		const items = [
			{ paid: true, total: 20, qty: 2, currency: 'EUR' },
			{ paid: false, total: 10, qty: 3, currency: 'EUR' }
		];
		expect(column("paid ? total : 'open'", items)[1]).toEqual(['$20', 'open']);
		expect(column('paid ? total : null', items)[1][1]).toBeNull();
		expect(column('paid ? qty : 0', items)).toEqual(['number', [2, 0]]);
	});
});
