import { describe, expect, it } from 'vitest';
import type { Row } from '../shape';
import { addConvertedColumns } from '../values/convert';
import { REDACTED } from '../values/mask-one';
import { checkColumns, computeColumns, tryFormula } from './table';

const rows = (...cells: Record<string, unknown>[]): Row[] =>
	cells.map((c, key) => ({ key, cells: c }));
const none = () => undefined;

describe('a time with no zone', () => {
	const times = rows({ at: '2026-02-01T00:30:00' });
	const dayIn = (timeZone: string, sourceZone?: string) =>
		computeColumns(
			times,
			['at'],
			{ day: 'date(at)' },
			() => (sourceZone ? { sourceZone } : undefined),
			{ timeZone }
		).rows[0].cells.day;

	it('falls on the day written, or on the day it shows where sourceZone names its zone', () => {
		for (const zone of ['Europe/Prague', 'America/New_York']) {
			expect(dayIn(zone)).toBe('2026-02-01');
			expect(dayIn(zone, 'Asia/Tokyo')).toBe('2026-01-31');
		}
	});
});

describe('an amount in cents', () => {
	// Stripe's amounts: 2000 is $20.00.
	const charges = rows(
		{
			object: 'charge',
			livemode: true,
			amount: 2000,
			fee: 90,
			currency: 'usd'
		},
		{ object: 'charge', livemode: true, amount: 1000, fee: 0, currency: 'usd' }
	);
	const tried = (formula: string) =>
		tryFormula(charges, Object.keys(charges[0].cells), formula, none);
	const given = (formula: string) =>
		tried(formula).values.map(
			({ value }) => (value as { amount?: number } | null)?.amount ?? value
		);

	it('counts as the file writes it, and says how much one number stands for', () => {
		expect(given('amount')).toEqual([2000, 1000]);
		expect(given('amount * 2')).toEqual([4000, 2000]);
		expect(tried('amount * 2')).toMatchObject({
			kind: 'money',
			multiplier: 0.01
		});
		expect(given('amount - fee')).toEqual([1910, 1000]);
		expect(tried('fee / amount').multiplier).toBeUndefined();
		expect(given('fee / amount')).toEqual([0.045, 0]);
		expect(given('amount > 1500')).toEqual([true, false]);
		expect(given('string(amount)')).toEqual(['20 USD', '10 USD']);
	});

	it('is made whole once: by a formula that divides by 100 itself', () => {
		expect(given('amount / 100')).toEqual([20, 10]);
		expect(given('amount * 0.01')).toEqual([20, 10]);
		expect(given('(amount - fee) / 100')).toEqual([19.1, 10]);
		expect(tried('amount / 100').multiplier).toBeUndefined();
	});

	it('meets an amount in whole units in its own', () => {
		const items = rows({ amount_minor: 1250, total: 20, currency: 'EUR' });
		const { values, multiplier } = tryFormula(
			items,
			Object.keys(items[0].cells),
			'total - amount_minor',
			none
		);
		expect(values[0].value).toEqual({ amount: 750, currency: 'EUR' });
		expect(multiplier).toBe(0.01);
	});
});

describe('checkColumns', () => {
	const orders = rows(
		{ qty: 2, price: 10, total: 999 },
		{ qty: 3, price: 5, total: 15 },
		{ qty: 1, price: 4 }
	);
	const columns = ['qty', 'price', 'total'];

	it('finds the cells that hold something else, and fills the empty ones', () => {
		const run = checkColumns(orders, columns, { total: 'qty * price' }, none);
		const check = run.checks.get('total')!;
		expect([...check.differ]).toEqual([[0, 20]]);
		expect([...check.filled]).toEqual([2]);
		expect(run.rows.map((r) => r.cells.total)).toEqual([999, 15, 4]);
		expect(orders[2].cells.total).toBeUndefined();
		expect(run.problems).toEqual([]);
	});

	it('gives the rows back as they came when no cell is filled', () => {
		const full = orders.slice(0, 2);
		expect(
			checkColumns(full, columns, { total: 'qty * price' }, none).rows
		).toBe(full);
	});

	it('takes numbers by their value: what binary fractions lose, and text written as a number', () => {
		const run = checkColumns(
			rows({ a: 0.1, b: 0.2, sum: 0.3 }, { a: 1, b: 2, sum: '3' }),
			['a', 'b', 'sum'],
			{ sum: 'a + b' },
			none
		);
		expect(run.checks.get('sum')!.differ.size).toBe(0);
	});

	it('leaves an item the formula gives nothing for, and counts the ones it fails for', () => {
		const run = checkColumns(
			rows({ qty: 2, total: 5 }, { qty: 'two', price: 3, total: 6 }),
			columns,
			{ total: 'qty * price' },
			none
		);
		expect(run.checks.get('total')!.differ.size).toBe(0);
		expect(run.problems.map((p) => [p.name, p.failed])).toEqual([['total', 1]]);
	});

	it('checks nothing with a formula that has a mistake, or on a column the table lacks', () => {
		const run = checkColumns(
			orders,
			columns,
			{ total: 'qty *', margin: 'price - 1' },
			none
		);
		expect(run.checks.size).toBe(0);
		expect(run.problems.map((p) => [p.name, p.error?.code])).toEqual([
			['total', 'syntax'],
			['margin', 'no_column']
		]);
	});

	it('takes a formula that gives true or false as a condition: the items it is false for, an empty cell among them', () => {
		const run = checkColumns(
			rows(
				{ status: 'paid', paidAt: '2026-12-02' },
				{ status: 'paid' },
				{ status: 'open' }
			),
			['status', 'paidAt'],
			{ paidAt: "status == 'paid' ? paidAt != null : true" },
			none
		);
		const check = run.checks.get('paidAt')!;
		expect(check.condition).toBe(true);
		expect([...check.differ]).toEqual([[1, false]]);
		expect(check.filled.size).toBe(0);
		expect(run.rows[1].cells.paidAt).toBeUndefined();
	});

	it('reads a computed column as its formula gave it', () => {
		const computed = computeColumns(
			rows({ placed: '2026-12-01', delivered: '2026-12-05', late: false }),
			['placed', 'delivered', 'late'],
			{ 'lead time': 'delivered - placed' },
			none
		);
		const run = checkColumns(
			computed.rows,
			['placed', 'delivered', 'late', 'lead time'],
			{ late: '`lead time` > 3d' },
			none,
			{ types: computed.types }
		);
		// A column of true and false: the formula says what it should hold, not a condition.
		expect(run.checks.get('late')!.condition).toBe(false);
		expect([...run.checks.get('late')!.differ]).toEqual([[0, true]]);
	});
});

describe('computeColumns', () => {
	it('adds a column per formula, in order, each reading the ones before it', () => {
		const run = computeColumns(
			rows({ price: 2, qty: 3 }, { price: 1.5, qty: 2 }),
			['price', 'qty'],
			{ total: 'price * qty', 'with VAT': 'round(total * 1.21, 2)' },
			none
		);
		expect(run.columns).toEqual(['total', 'with VAT']);
		expect(run.rows.map((r) => r.cells['with VAT'])).toEqual([7.26, 3.63]);
		expect(run.types.get('total')?.kind).toBe('number');
		expect(run.problems).toEqual([]);
	});

	it('reads a computed duration as a duration in a later formula, though its cells hold ms', () => {
		const run = computeColumns(
			rows(
				{ placed: '2026-12-01', delivered: '2026-12-05' },
				{ placed: '2026-12-01', delivered: '2026-12-02' }
			),
			['placed', 'delivered'],
			{ 'lead time': 'delivered - placed', slow: '`lead time` > 3d' },
			none
		);
		expect(run.rows.map((r) => r.cells.slow)).toEqual([true, false]);
		expect(run.problems).toEqual([]);
	});

	it('says what a formula holds, a duration among them, though its cells hold ms', () => {
		const run = computeColumns(
			rows({ placed: '2026-12-01', delivered: '2026-12-05' }),
			['placed', 'delivered'],
			{ 'lead time': 'delivered - placed', due: 'placed + 14d' },
			none
		);
		expect(run.rows[0].cells['lead time']).toBe(4 * 86_400_000);
		expect(run.types.get('lead time')?.kind).toBe('duration');
		expect(run.types.get('due')?.kind).toBe('day');
		expect(run.rows[0].cells.due).toBe('2026-12-15');
	});

	it('reads an amount whose currency sits beside it as money', () => {
		const run = computeColumns(
			rows({ total: 10, currency: 'EUR' }, { total: 4, currency: 'USD' }),
			['total', 'currency'],
			{ 'with VAT': 'total * 1.21' },
			none
		);
		// The cells are numbers, and the type says what they are.
		expect(run.rows.map((r) => r.cells['with VAT'])).toEqual([12.1, 4.84]);
		expect(run.types.get('with VAT')).toMatchObject({
			kind: 'money',
			options: { as: 'total' }
		});
		// The data's own cell stays as written.
		expect(run.rows[0].cells.total).toBe(10);
	});

	it('adds no column for a formula with a mistake, or named as a column the table has', () => {
		const run = computeColumns(
			rows({ price: 2 }),
			['price'],
			{ price: 'price * 2', broken: 'price *', fine: 'price + 1' },
			none
		);
		expect(run.columns).toEqual(['fine']);
		expect(run.problems.map((p) => [p.name, p.error?.code])).toEqual([
			['price', 'column_exists'],
			['broken', 'syntax']
		]);
	});

	it('gives the rows back as they came when no formula can run, as while a new one is still empty', () => {
		const given = rows({ price: 2 });
		const run = computeColumns(
			given,
			['price'],
			{ price: 'price * 2', 'New column': '' },
			none
		);
		expect(run.rows).toBe(given);
		expect(run.columns).toEqual([]);
		expect(run.problems.map((p) => p.name)).toEqual(['price', 'New column']);
	});

	it('counts the items a formula fails for, an empty cell for each, and gives the first', () => {
		const run = computeColumns(
			rows(
				{ name: 'a', qty: 1 },
				{ name: 'b', qty: 2 },
				{ name: 'c', qty: 'x' }
			),
			['name', 'qty'],
			{ label: "name + '-' + qty" },
			none
		);
		expect(run.rows.map((r) => r.cells.label)).toEqual([
			undefined,
			undefined,
			'c-x'
		]);
		expect(run.problems).toMatchObject([
			{
				name: 'label',
				failed: 2,
				example: { key: 0, fault: { code: 'join_text' } }
			}
		]);
	});

	it('names the field a fault came from, and counts apart the items that failed on another', () => {
		const run = computeColumns(
			rows(
				{ title: 'Login fails', notice: 'Urgent' },
				{ title: 'Slow export', notice: ['Urgent'] },
				{ title: ['Typo'], notice: 'Low' },
				{ title: 'Hang', notice: ['Later'] }
			),
			['title', 'notice'],
			{ flagged: 'title.startsWith("Crash") || notice.startsWith("Urgent")' },
			none
		);
		expect(run.problems).toMatchObject([
			{
				failed: 3,
				alike: 2,
				example: { key: 1, fault: { detail: { field: 'notice' } } }
			}
		]);
	});

	it('counts the items whose numbers read two ways together, whatever number each holds', () => {
		const run = computeColumns(
			rows({ a: '28,893' }, { a: '1188' }, { a: '10,435' }),
			['a'],
			{ half: 'a / 2' },
			none
		);
		expect(run.problems).toMatchObject([{ failed: 2, alike: 2 }]);
	});

	it('reads epoch numbers named as a moment as moments, and fails only the items since() can’t order', () => {
		const run = computeColumns(
			rows(
				{ time: 1_793_091_701_000 },
				{ time: 1_793_091_704_000 },
				{ time: 'soon' }
			),
			['time'],
			{ gap: 'since(time)' },
			none
		);
		expect(run.rows.map((r) => r.cells.gap)).toEqual([
			undefined,
			3000,
			undefined
		]);
		expect(run.problems).toMatchObject([{ name: 'gap', failed: 1 }]);
	});

	it('says which day today() stood for', () => {
		const run = computeColumns(
			rows({ due: '2026-12-01' }),
			['due'],
			{ late: 'due < today()' },
			none,
			{
				today: '2026-12-05'
			}
		);
		expect(run.asOf).toEqual({ day: '2026-12-05' });
		expect(run.rows[0].cells.late).toBe(true);
	});
});

it('leaves an item without the field where the formula gives nothing, as a field it lacks', () => {
	const run = computeColumns(
		rows({ placed: '2026-12-01' }, { placed: '2026-12-03' }),
		['placed'],
		{ 'since previous': 'since(placed)', bad: 'placed * 2' },
		none
	);
	expect('since previous' in run.rows[0].cells).toBe(false);
	expect(run.rows[1].cells['since previous']).toBe(2 * 86_400_000);
	expect('bad' in run.rows[0].cells).toBe(false);
});

describe('a formula that reads a field no column has', () => {
	const statement = rows(
		{ Date: '2026-07-01', Amount: -59.21 },
		{ Date: '2026-07-02', Amount: 10 }
	);
	const columns = ['Date', 'Amount'];

	it('is a problem of the compute option, with the closest column; the column is still added', () => {
		const run = computeColumns(
			statement,
			columns,
			{ double: 'amount * 2', triple: 'double * 1.5 + zzz' },
			none
		);
		expect(run.columns).toEqual(['double', 'triple']);
		expect(run.problems).toEqual([
			{
				name: 'double',
				formula: 'amount * 2',
				failed: 0,
				alike: 0,
				stopped: false,
				unknown: [{ name: 'amount', suggestion: 'Amount' }]
			},
			{
				name: 'triple',
				formula: 'double * 1.5 + zzz',
				failed: 0,
				alike: 0,
				stopped: false,
				unknown: [{ name: 'zzz' }]
			}
		]);
	});

	it('gives nothing in the only table of its options, where a sum would give 0', () => {
		const orders = rows({ lines: [{ price: 1 }] }, { lines: [] });
		const total = (only: boolean) =>
			computeColumns(orders, ['lines'], { total: 'sum(lines[].prce)' }, none, {
				only
			});
		expect(total(true).rows.map((r) => r.cells.total)).toEqual([
			undefined,
			undefined
		]);
		expect(total(true).problems[0].unknown).toEqual([
			{ name: 'lines[].prce', suggestion: 'lines[].price' }
		]);
		expect(total(false).rows.map((r) => r.cells.total)).toEqual([0, 0]);
	});

	it('is a problem of the check option too', () => {
		const run = checkColumns(statement, columns, { Amount: 'ammount' }, none);
		expect(run.problems[0].unknown).toEqual([
			{ name: 'ammount', suggestion: 'Amount' }
		]);
	});

	it('is named in a trial, and nothing is for one that reads the columns there are', () => {
		expect(tryFormula(statement, columns, 'amount', none).unknown).toEqual([
			{ name: 'amount', suggestion: 'Amount' }
		]);
		expect(
			tryFormula(statement, columns, 'Amount < 0 ? row.Date : null', none)
		).not.toHaveProperty('unknown');
	});
});

describe('tryFormula', () => {
	it('reads a computed duration as a duration, and lists it as one, though its cells hold ms', () => {
		const columns = ['placed', 'delivered'];
		const computed = computeColumns(
			rows(
				{ placed: '2026-12-01', delivered: '2026-12-05' },
				{ placed: '2026-12-01', delivered: '2026-12-02' }
			),
			columns,
			{ 'lead time': 'delivered - placed' },
			none
		);
		const trial = tryFormula(
			computed.rows,
			[...columns, ...computed.columns],
			'`lead time` > 3d',
			none,
			{ types: computed.types }
		);
		expect(trial.failures).toEqual([]);
		expect(trial.kind).toBe('boolean');
		expect(trial.values.map((v) => v.value)).toEqual([true, false]);
		expect(trial.columns).toContainEqual({
			name: 'lead time',
			kind: 'duration'
		});
	});
});

describe('a mask on a column a table works out', () => {
	const rows: Row[] = [
		{
			key: 0,
			cells: { first: 'Ann', card: '4242 1111', amount: 5, currency: 'USD' }
		},
		{ key: 1, cells: { first: 'Bob' } }
	];
	const MASK = { mask: 'redact' } as const;

	it('masks what its formula gives, for the formulas after it too', () => {
		const run = computeColumns(
			rows,
			['first', 'card', 'amount'],
			{ both: 'first + card', again: 'both + "!"' },
			(c) => (c === 'both' ? MASK : undefined)
		);
		expect(run.rows[0].cells).toMatchObject({
			both: REDACTED,
			again: `${REDACTED}!`
		});
	});

	it('masks a converted one', () => {
		const { rows: converted } = addConvertedColumns(
			rows,
			new Map([['amount', { to: 'EUR', rates: { USD: 2 } }]]),
			(c) => (c === 'amount_EUR' ? MASK : undefined)
		);
		expect(converted[0].cells.amount_EUR).toBe(REDACTED);
		expect(converted[1].cells.amount_EUR).toBeNull();
	});
});

describe('amounts in a list', () => {
	/** Tries a formula on a table of one item. */
	const tried = (text: string, item: Record<string, unknown>) =>
		tryFormula(rows(item), Object.keys(item), text, none);
	const given = (text: string, item: Record<string, unknown>) =>
		tried(text, item).values[0].value;
	const failure = (text: string, item: Record<string, unknown>) =>
		tried(text, item).failures[0].code;

	it('reads an amount beside its currency in a list as money, which compares with a plain number', () => {
		const lines = {
			lines: [
				{ total: 49.99, currency: 'EUR' },
				{ total: 69.98, currency: 'EUR' }
			]
		};
		expect(given('sum(lines[].total)', lines)).toEqual({
			amount: 119.97,
			currency: 'EUR'
		});
		expect(given('count(lines[total > 50])', lines)).toBe(1);
		expect(given('lines[0].total == 49.99', lines)).toBe(true);
		expect(
			failure('sum(lines[].total)', {
				lines: [
					{ total: 1, currency: 'EUR' },
					{ total: 2, currency: 'USD' }
				]
			})
		).toBe('different_currencies');
	});

	it('totals no amounts as zero in the item’s currency, and averages them as empty', () => {
		const order = {
			lineItems: [{ quantity: 1, total: 387 }],
			payment: { currency: 'EUR', amount: 387 }
		};
		expect(given('sum(lineItems[quantity > 1].total)', order)).toEqual({
			amount: 0,
			currency: 'EUR'
		});
		expect(given('lineItems[quantity > 1].total.sum()', order)).toEqual({
			amount: 0,
			currency: 'EUR'
		});
		expect(given('avg(lineItems[quantity > 1].total)', order)).toBeNull();
		expect(given('max(lineItems[quantity > 1].total)', order)).toBeNull();
		// A count, or an amount with no currency to keep, still totals as a plain zero.
		expect(given('sum(lineItems[quantity > 1].quantity)', order)).toBe(0);
		expect(given('sum(lineItems[quantity > 1].total)', { lineItems: [] })).toBe(
			0
		);
	});
});
