import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '../aui';
import { resolveOptions } from '../aui';
import { EACH } from '../guards';
import { detectShape } from '../shape';
import { computeColumns, tryFormula } from './table';

const ITEM = [
	{
		amount: 10,
		fee: 2,
		cost: 3,
		small: 4,
		qty: 2,
		wait: 4000,
		pause: 2,
		price: 30,
		tax: 5,
		start: '2026-02-01',
		end: '2026-03-05',
		due: '2026-03-09',
		at: '2026-03-05T10:00:00Z',
		seen: '2026-03-06T10:00:00Z',
		paid: true,
		lines: [{ total: 1 }, { total: 2 }]
	}
];
const ROWS = [...ITEM, ...ITEM];

const OPTIONS: AuiOptions = {
	amount: { multiplier: 1000 },
	fee: { multiplier: 1000 },
	cost: { multiplier: 1000000 },
	'$[].lines[].total': { multiplier: 1000 },
	wait: { sourceUnit: 'ms' },
	pause: { sourceUnit: 's' },
	price: { decimals: 3 },
	tax: { decimals: 1 },
	start: { dateFormat: 'month' },
	end: { dateFormat: 'month' },
	at: { dateFormat: 'date' },
	seen: { dateFormat: 'datetime' }
};

/** Gives what the column of `formula` keeps. */
function kept(formula: string, options: AuiOptions = OPTIONS) {
	const shape = detectShape(ROWS);
	if (shape.kind !== 'table') throw new Error(shape.kind);
	const trial = tryFormula(shape.rows, shape.columns, formula, (c, ...below) =>
		resolveOptions(options, [EACH, c, ...below])
	);
	expect(trial.error).toBeUndefined();
	expect(trial.failures).toEqual([]);
	// Which column it reads as is held by as-its-column.spec.ts.
	const look = { ...trial.options };
	delete look.as;
	return look;
}

describe('what a formula’s column keeps of its inputs’ options', () => {
	it.each([
		'amount * 2',
		'2 * amount',
		'amount / 4',
		'amount + fee',
		'amount - fee',
		'amount * qty',
		'-amount',
		'abs(amount - fee)',
		'round(amount / 3, 1)',
		'floor(amount)',
		'ceil(amount)',
		'min(amount, fee)',
		'max(amount - fee, 0)',
		'qty > 1 ? amount : fee',
		'qty > 1 ? amount : 0',
		'firstOf(amount, fee)',
		'sum(lines[].total)',
		'sum(lines.(total * 2))',
		'sum(lines[total > 1].total) + amount',
		'amount + 5',
		'amount % 3'
	])('keeps the multiplier in %s', (formula) => {
		expect(kept(formula)).toEqual({ multiplier: 1000 });
	});

	it.each([
		'amount - qty',
		'amount / fee',
		'100 / amount',
		'qty * qty',
		'count(lines) + 1',
		'amount > fee',
		'string(amount)'
	])('keeps no multiplier in %s', (formula) => {
		expect(kept(formula)).toEqual({});
	});

	it.each([
		['amount + cost', 1000],
		['cost - amount', 1000],
		['amount * fee', 1_000_000],
		['amount * cost', 1_000_000_000]
	])('brings two scales together in %s', (formula, multiplier) => {
		expect(kept(formula)).toEqual({ multiplier });
	});

	it('leaves a ratio of two amounts no scale', () => {
		expect(kept('amount / cost')).toEqual({});
	});

	it.each<[string, object]>([
		['wait * 2', { sourceUnit: 'ms' }],
		['wait + wait', { sourceUnit: 'ms' }],
		['max(wait, 0)', { sourceUnit: 'ms' }],
		['wait + pause', { sourceUnit: 'ms' }],
		['wait + qty', {}],
		['wait / wait', {}],
		['wait * wait', {}],
		['price - price', { decimals: 3 }],
		['price - tax', { decimals: 3 }],
		['price * 1.21', { decimals: 3 }],
		['price + 1', { decimals: 3 }],
		['price * qty', { decimals: 3 }],
		['price - qty', {}],
		['round(price, 1)', {}],
		['price * tax', {}],
		['price / tax', {}]
	])('keeps of units and decimals in %s', (formula, expected) => {
		expect(kept(formula)).toEqual(expected);
	});

	it.each<[string, object]>([
		['wait + wait', { sourceUnit: 'percent', format: 'percent' }],
		['wait * 2', { sourceUnit: 'percent' }],
		['1200 * wait', { sourceUnit: 'percent' }],
		// As much of what the other column counts.
		['wait * qty', {}]
	])('shows a percentage as one until a product: %s', (formula, expected) => {
		expect(kept(formula, { wait: { sourceUnit: 'percent' } })).toEqual(
			expected
		);
	});

	it.each<[string, object]>([
		['max(start, end)', { dateFormat: 'month' }],
		['start + 7d', { dateFormat: 'month' }],
		['addMonths(start, 1)', { dateFormat: 'month' }],
		['min(start, due)', {}],
		['max(start, today())', {}],
		['max(at, seen)', { dateFormat: 'datetime' }],
		['max(seen, at)', { dateFormat: 'datetime' }],
		['max(at, at)', { dateFormat: 'date' }],
		['end - start', {}]
	])('keeps the date style in %s', (formula, expected) => {
		expect(kept(formula)).toEqual(expected);
	});

	/** Works the columns of `compute` out over the rows. */
	function computed(
		compute: Record<string, string>,
		options: (column: string) => object | undefined = (c) => OPTIONS[c]
	) {
		const shape = detectShape(ROWS);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		return new Map(
			[
				...computeColumns(shape.rows, shape.columns, compute, options).types
			].map(([name, { options }]) => [name, options])
		);
	}

	it.each([
		'wait / 1000',
		'wait * 1000',
		'wait / (60 * 1000)',
		'1000 * wait',
		'wait * 0.001',
		'wait / -1000',
		'pause * 3600',
		'(wait + wait) / 1000',
		'round(wait / 1000, 1)',
		'price / 1000 + wait / 86400000',
		'amount / 1000',
		'amount * 1000'
	])('keeps nothing where a written number may convert: %s', (formula) => {
		const got = kept(formula);
		expect(got.sourceUnit).toBeUndefined();
		expect(got.multiplier).toBeUndefined();
	});

	it('takes the steps of a column’s own unit alone', () => {
		// 1000 is no step of a percentage, nor 100 of a time.
		expect(kept('wait * 100')).toEqual({ sourceUnit: 'ms' });
		expect(kept('amount * 100')).toEqual({ multiplier: 1000 });
		const rate = {
			wait: { format: 'percent', sourceUnit: 'fraction' }
		} as const;
		expect(kept('wait * 1000', rate)).toEqual({ sourceUnit: 'fraction' });
		expect(kept('wait * 100', rate)).toEqual({});
		const size = { wait: { format: 'bytes', decimals: 2 } } as const;
		expect(kept('wait / 1024', size)).toEqual({});
		expect(kept('wait / 8', size)).toEqual({ decimals: 2 });
	});

	it('keeps what a column before it kept', () => {
		const kept = computed({
			twice: 'amount * 2',
			four: 'twice * 2',
			plain: 'twice / fee'
		});
		expect(Object.fromEntries(kept)).toEqual({
			twice: { multiplier: 1000 },
			four: { multiplier: 1000 },
			plain: {}
		});
	});

	it('takes the input’s option as the one set on a column before it', () => {
		const kept = computed({ twice: 'amount * 2', four: 'twice * 2' }, (c) =>
			c === 'twice' ? { multiplier: 1 } : OPTIONS[c]
		);
		expect(kept.get('four')).toEqual({});
	});
});
