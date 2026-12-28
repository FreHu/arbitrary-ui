import { describe, expect, it } from 'vitest';
import type { Row } from '../shape';
import {
	compileFormula,
	formulaClock,
	type CompileOptions,
	type Formula,
	type FormulaError
} from './compile';
import { clockText, fixedClock } from './fixed-clock';
import { computeColumn, keepRows } from './run';
import { asData } from './values';

/** Compiles a formula, failing the spec where it can't. */
function formula(text: string, options?: CompileOptions): Formula {
	const f = compileFormula(text, options);
	if ('error' in f) throw new Error(`${text}: ${f.error.code}`);
	return f;
}

/** Works a formula out for one item, as data holds the result. */
const run = (
	text: string,
	cells: Record<string, unknown> = {},
	options?: CompileOptions
) => asData(formula(text, options).run(cells));

/** Gives the code an item fails with. */
function fault(text: string, cells: Record<string, unknown> = {}): string {
	try {
		formula(text).run(cells);
	} catch (e) {
		return (e as { code: string }).code;
	}
	throw new Error(`${text} should fail`);
}

function error(text: string): FormulaError {
	const f = compileFormula(text);
	if (!('error' in f)) throw new Error(`${text} should not compile`);
	return f.error;
}

const rows = (...cells: Record<string, unknown>[]): Row[] =>
	cells.map((c, key) => ({ key, cells: c }));

describe('numbers', () => {
	it('works out arithmetic, a fraction from two whole numbers', () => {
		expect(run('price * qty', { price: 2.5, qty: 4 })).toBe(10);
		expect(run('7 / 2')).toBe(3.5);
		expect(run('7 % 3')).toBe(1);
		expect(run('2 * price + 1', { price: 1.5 })).toBe(4);
	});

	it('reads a number written as text, and refuses an integer too large to hold exactly', () => {
		expect(run('price * qty', { price: '2.50', qty: 2 })).toBe(5);
		expect(fault('price * 2', { price: 12345678901234567890n })).toBe(
			'too_large'
		);
	});

	it('refuses dividing by zero for that item', () => {
		expect(fault('a / b', { a: 1, b: 0 })).toBe('divide_by_zero');
	});

	it('rounds half away from zero on the decimal digits, and totals a list exactly', () => {
		expect(run('round(price, 2)', { price: 1.005 })).toBe(1.01);
		expect(run('round(price)', { price: -2.5 })).toBe(-3);
		expect(run('price.round(1)', { price: 2.345 })).toBe(2.3);
		expect(
			run('sum(lines[].(price * qty))', {
				lines: [
					{ price: 0.1, qty: 1 },
					{ price: 0.2, qty: 1 }
				]
			})
		).toBe(0.3);
	});
});

describe('empty cells', () => {
	it('spreads through arithmetic and comparisons, as SQL does', () => {
		expect(run('price * qty', { price: null, qty: 3 })).toBeNull();
		expect(run('price * qty', { qty: 3 })).toBeNull();
		expect(run('price > 2', {})).toBeNull();
		expect(run('price == null', {})).toBe(true);
		expect(run('price != null', { price: 0 })).toBe(true);
	});

	it('decides && and || where the other side is enough, as SQL does', () => {
		expect(run('a > 1 && false', {})).toBe(false);
		expect(run('a > 1 || true', {})).toBe(true);
		expect(run('a > 1 && true', {})).toBeNull();
		expect(run('!(a > 1)', {})).toBeNull();
	});

	it('takes the else branch of an empty condition', () => {
		expect(run("a > 1 ? 'big' : 'small'", {})).toBe('small');
	});

	it('gives the first filled value, or the last as written', () => {
		expect(run('firstOf(price, 0) * qty', { price: '', qty: 3 })).toBe(0);
		expect(run("firstOf(name, '')", { name: null })).toBe('');
		expect(run("firstOf(name, '', 'x')", {})).toBe('x');
	});

	it('names a value kind, so a field of mixed kinds can be branched on', () => {
		const said =
			"kindOf(content) == 'list' ? join(content[type == 'text'][].text, ' ') : content";
		expect(run(said, { content: 'hi' })).toBe('hi');
		expect(
			run(said, {
				content: [
					{ type: 'text', text: 'a' },
					{ type: 'image' },
					{ type: 'text', text: 'b' }
				]
			})
		).toBe('a b');
		expect(run('kindOf(x)', { x: 'word' })).toBe('text');
		expect(run('kindOf(x)', { x: '2026-12-01' })).toBe('day');
		expect(run('kindOf(x)', { x: 3 })).toBe('number');
		expect(run('kindOf(x)', { x: true })).toBe('boolean');
		expect(run('kindOf(x)', { x: { a: 1 } })).toBe('record');
		expect(run('kindOf(x)', {})).toBe('empty');
	});

	it('tells a field written empty from one the record lacks', () => {
		// JUnit writes a skipped test as `<skipped/>`, which reads as null.
		expect(run("has(row, 'skipped')", { skipped: null })).toBe(true);
		expect(run("has(row, 'skipped')", { name: 'a' })).toBe(false);
		expect(run("has(item, 'x')", { item: { x: 0 } })).toBe(true);
		expect(run("has(item, 'x')", {})).toBe(null);
	});

	it('reads a missing field of a nested object as empty', () => {
		expect(run('firstOf(item.discount, 0)', { item: {} })).toBe(0);
		expect(run('item.discount', { item: { discount: 0.5 } })).toBe(0.5);
	});
});

describe('text', () => {
	it('joins text, and refuses joining text with a number', () => {
		expect(run("first + ' ' + last", { first: 'Ann', last: 'Berg' })).toBe(
			'Ann Berg'
		);
		expect(fault("name + '-' + qty", { name: 'a', qty: 3 })).toBe('join_text');
		expect(run("name.upper() + '-' + string(qty)", { name: 'ř', qty: 3 })).toBe(
			'Ř-3'
		);
	});

	it('fill puts an item’s fields into a text’s holes, one that names none left', () => {
		const item = { name: 'Ann', qty: 3, at: { city: 'Oslo' }, t: '{name}!' };
		expect(run("fill('{name}: {qty}, {at}, {x}, {{ }}', row)", item)).toBe(
			'Ann: 3, {"city":"Oslo"}, {x}, { }'
		);
		expect(run('t.fill(row)', item)).toBe('Ann!');
		expect(run('fill(t, at)', item)).toBe('{name}!');
		expect(run("fill('{name}', name)", item)).toBe('{name}');
		expect(run('fill(x, row)', item)).toBeNull();
	});

	it('finds text inside text whatever its case and accents', () => {
		expect(run("contains(name, 'zofie')", { name: 'Žofie Nováková' })).toBe(
			true
		);
		expect(run("city.startsWith('zur')", { city: 'Zürich' })).toBe(true);
		expect(run("file.endsWith('.PDF')", { file: 'report.pdf' })).toBe(true);
	});

	it('compares whole values exactly', () => {
		expect(run("status == 'paid'", { status: 'Paid' })).toBe(false);
		expect(run("status in ['paid', 'refunded']", { status: 'refunded' })).toBe(
			true
		);
		expect(run("orderNumber == '100064'", { orderNumber: '100064' })).toBe(
			true
		);
	});

	it('tidies text and matches a pattern written in the formula', () => {
		expect(run("split(email, '@')[1]", { email: 'ann@example.com' })).toBe(
			'example.com'
		);
		expect(run("name.split(' ')[0]", { name: 'Ann Berg' })).toBe('Ann');
		expect(run("name.trim().replace('a', 'o')", { name: ' banana ' })).toBe(
			'bonono'
		);
		expect(run("id.matches('^ORD-\\d+$')", { id: 'ORD-12' })).toBe(true);
		expect(run("id.matches('^ORD-\\d+$')", { id: 'ORD-x' })).toBe(false);
	});

	it('refuses a pattern that could freeze the page, or one not written in the formula', () => {
		expect(error("id.matches('(a+)+$')").code).toBe('unsafe_pattern');
		expect(error('id.matches(pattern)').code).toBe('pattern_not_written');
	});

	it('reads a field whose name isn’t a plain name in backticks', () => {
		expect(run('`Unit price` * `in`', { 'Unit price': 4.5, in: 2 })).toBe(9);
	});

	it('lists only the fields a formula reads at its top level', () => {
		expect(formula('price * 2 + row.tax').reads).toEqual(['price', 'tax']);
		expect(formula('count(lines[qty > 1])').reads).toEqual(['lines']);
	});
});

describe('money', () => {
	const eur = (amount: number | string) => ({ amount, currencyCode: 'EUR' });

	it('adds money of one currency, scales it, and keeps the currency', () => {
		expect(run('total + fee', { total: eur('10.50'), fee: eur(2) })).toEqual({
			amount: 12.5,
			currency: 'EUR'
		});
		expect(run('round(fee * 1.21, 2)', { fee: eur(10.555) })).toEqual({
			amount: 12.77,
			currency: 'EUR'
		});
		expect(run('abs(fee)', { fee: eur(-3) })).toEqual({
			amount: 3,
			currency: 'EUR'
		});
		expect(run('fee / 2', { fee: eur(10) })).toEqual({
			amount: 5,
			currency: 'EUR'
		});
	});

	it('keeps every digit of money worked out, which its cell rounds', () => {
		const czk = (amount: number) => ({ amount, currency: 'CZK' });
		expect(run('total / items', { total: czk(915.17), items: 3 })).toEqual(
			czk(305.056666666667)
		);
		expect(run('a + b', { a: eur(0.1), b: eur(0.2) })).toEqual({
			amount: 0.3,
			currency: 'EUR'
		});
		expect(run('fee * 1.21', { fee: eur(20.61) })).toEqual({
			amount: 24.9381,
			currency: 'EUR'
		});
		expect(run('fee * 3', { fee: eur(0.000135) })).toEqual({
			amount: 0.000405,
			currency: 'EUR'
		});
		expect(run('fee / 2', { fee: { amount: 1001, currency: 'JPY' } })).toEqual({
			amount: 500.5,
			currency: 'JPY'
		});
		expect(
			run('avg(lines[].total)', {
				lines: [{ total: czk(1) }, { total: czk(1) }, { total: czk(2) }]
			})
		).toEqual(czk(1.33333333333333));
	});

	it('refuses adding two currencies', () => {
		expect(
			fault('total + fee', {
				total: { amount: 1, currency: 'USD' },
				fee: eur(2)
			})
		).toBe('different_currencies');
	});

	it('reads an amount beside its currency in a list as money, which compares with a plain number', () => {
		const lines = {
			lines: [
				{ total: 49.99, currency: 'EUR' },
				{ total: 69.98, currency: 'EUR' }
			]
		};
		expect(run('sum(lines[].total)', lines)).toEqual({
			amount: 119.97,
			currency: 'EUR'
		});
		expect(run('count(lines[total > 50])', lines)).toBe(1);
		expect(run('lines[0].total == 49.99', lines)).toBe(true);
		expect(
			fault('sum(lines[].total)', {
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
		expect(run('sum(lineItems[quantity > 1].total)', order)).toEqual({
			amount: 0,
			currency: 'EUR'
		});
		expect(run('lineItems[quantity > 1].total.sum()', order)).toEqual({
			amount: 0,
			currency: 'EUR'
		});
		expect(run('avg(lineItems[quantity > 1].total)', order)).toBeNull();
		expect(run('max(lineItems[quantity > 1].total)', order)).toBeNull();
		// A count, or an amount with no currency to keep, still totals as a plain zero.
		expect(run('sum(lineItems[quantity > 1].quantity)', order)).toBe(0);
		expect(run('sum(lineItems[quantity > 1].total)', { lineItems: [] })).toBe(
			0
		);
	});

	it('totals a list of money, and reads its parts', () => {
		expect(run('sum(fees)', { fees: [eur(0.1), eur(0.2)] })).toEqual({
			amount: 0.3,
			currency: 'EUR'
		});
		expect(run('amount(fee)', { fee: eur(3) })).toBe(3);
		expect(run('fee.currency()', { fee: eur(3) })).toBe('EUR');
	});
});

describe('dates', () => {
	it('counts the time between two days, and between two moments', () => {
		expect(
			run('delivered - placed', {
				placed: '2026-11-30',
				delivered: '2026-12-05'
			})
		).toBe(5 * 86_400_000);
		expect(
			run('b - a', { a: '2026-12-05T10:00:00Z', b: '2026-12-05T12:30:00Z' })
		).toBe(2.5 * 3_600_000);
		expect(
			run('delivered - placed > 3d', {
				placed: '2026-12-01',
				delivered: '2026-12-05'
			})
		).toBe(true);
	});

	it('steps by calendar months, and finds the start of a week, a month and a year', () => {
		const day = (text: string, placed: string) => run(text, { placed });
		expect(day('placed.addMonths(1)', '2026-01-31')).toBe('2026-02-28');
		expect(day('placed.addMonths(1)', '2028-01-31')).toBe('2028-02-29');
		expect(day('placed.addMonths(-13)', '2026-03-31')).toBe('2025-02-28');
		// 2026-12-05 is a Saturday; its week starts on Monday the 30th.
		expect(day('placed.startOfWeek()', '2026-12-05')).toBe('2026-11-30');
		expect(day('placed.startOfWeek()', '1969-12-31')).toBe('1969-12-29');
		expect(day('placed.startOfMonth()', '2026-12-05')).toBe('2026-12-01');
		expect(day('startOfYear(placed)', '2026-12-05')).toBe('2026-01-01');
		expect(day('placed.weekday()', '2026-12-05')).toBe(6);
		expect(day('addDays(placed, 14)', '2026-12-30')).toBe('2027-01-13');
	});

	it('adds whole days to a day, any duration to a moment', () => {
		expect(run('placed + 3d', { placed: '2026-12-30' })).toBe('2027-01-02');
		expect(fault('placed + 1h', { placed: '2026-12-30' })).toBe(
			'not_whole_days'
		);
		expect(run('at + 90m', { at: '2026-12-05T10:00:00Z' })).toBe(
			'2026-12-05T11:30:00.000Z'
		);
	});

	it('refuses comparing a day with a moment, which needs date()', () => {
		expect(
			fault('placed < at', { placed: '2026-12-05', at: '2026-12-05T10:00:00Z' })
		).toBe('moment_and_day');
	});

	it('takes the day of a moment in the display time zone', () => {
		// 23:30 UTC on Dec 5 is already Dec 6 in Prague.
		const at = { at: '2026-12-05T23:30:00Z' };
		expect(run('date(at)', at, { timeZone: 'UTC' })).toBe('2026-12-05');
		expect(run('date(at)', at, { timeZone: 'Europe/Prague' })).toBe(
			'2026-12-06'
		);
		expect(
			run('date(at) == today()', at, {
				today: '2026-12-06',
				timeZone: 'Europe/Prague'
			})
		).toBe(true);
	});

	it('takes the day of a moment written with no zone as written, whatever the display zone', () => {
		const at = { at: '2026-12-05T23:30:00' };
		for (const timeZone of ['UTC', 'Europe/Prague', 'America/New_York']) {
			expect(run('date(at)', at, { timeZone })).toBe('2026-12-05');
			expect(run('weekday(at)', at, { timeZone })).toBe(6);
			// Still with no zone, so the page shows it as written too.
			expect(run('addDays(at, 1)', at, { timeZone })).toBe(
				'2026-12-06T23:30:00'
			);
		}
	});

	it('takes the day of a date .NET never set, in year 1', () => {
		for (const at of ['0001-01-01T00:00:00', '0001-01-01']) {
			expect(run('year(at)', { at })).toBe(1);
			expect(run('date(at)', { at })).toBe('0001-01-01');
		}
	});

	it('says what today() and now() stood for, fixed for every item', () => {
		const now = new Date('2026-12-05T14:30:00Z');
		const lastMonth = formula(
			'placed >= today().startOfMonth().addMonths(-1) && placed < today().startOfMonth()',
			{ today: '2026-12-05', now }
		);
		expect(lastMonth.asOf).toEqual({ day: '2026-12-05' });
		expect(lastMonth.run({ placed: '2026-11-03' })).toBe(true);
		expect(lastMonth.run({ placed: '2026-12-01' })).toBe(false);
		const lastHours = formula('at > now() - 2h', { today: '2026-12-05', now });
		expect(lastHours.asOf).toEqual({ day: '2026-12-05', moment: now });
		expect(lastHours.run({ at: '2026-12-05T13:00:00Z' })).toBe(true);
		expect(formula('placed.month() == 12').asOf).toBeUndefined();
	});

	it('keeps the day of the zone it was fixed in, wherever it runs after', () => {
		const at = new Date('2026-12-22T23:30:00Z');
		const clock = fixedClock(at, 'Europe/Prague');
		expect(clock).toEqual({
			today: '2026-12-23',
			now: '2026-12-23T00:30:00.000+01:00'
		});
		const o = formulaClock({ timeZone: 'America/New_York', clock });
		expect(formula('today()', o).asOf).toEqual({ day: '2026-12-23' });
		expect(formula('now()', o).asOf?.moment).toEqual(at);
		// A moment in the data still falls on its day in the zone the page shows.
		expect(formula('date(at)', o).run({ at: '2026-12-22T23:30:00Z' })).toEqual(
			formula("date('2026-12-22')").run({})
		);
	});

	it('says the day it was fixed on, and its time where the page shows another zone', () => {
		const clock = fixedClock(new Date('2026-12-22T23:30:00Z'), 'Europe/Prague');
		const text = (moment: boolean, timeZone: string) =>
			clockText(clock, { moment, locale: 'en-US', timeZone }).replace(
				/\u202f/g,
				' '
			);
		// Midday to midnight apart, the day stays the one today() gives.
		expect(text(false, 'America/New_York')).toBe('Dec 23, 2026');
		expect(text(true, 'Europe/Vienna')).toBe('Dec 23, 2026, 12:30 AM');
		expect(text(true, 'America/New_York')).toBe(
			'Dec 23, 2026, 12:30 AM UTC+01:00'
		);
	});

	it('tells when a formula reads the clock, and whether its time', () => {
		const told: boolean[] = [];
		const onclock = (moment: boolean) => told.push(moment);
		formula('total * 2', { onclock });
		expect(told).toEqual([]);
		formula('today() - at', { onclock });
		formula('now() - at', { onclock });
		expect(told).toEqual([false, true]);
	});

	it('counts the time since the item before, in time order', () => {
		const f = formula('since(at)');
		const run = computeColumn(
			rows(
				{ at: '2026-12-05T10:05:00Z' },
				{ at: '2026-12-05T10:00:00Z' },
				{ at: null },
				{ at: '2026-12-05T10:20:00Z' }
			),
			f
		);
		expect(run.values).toEqual([300_000, null, null, 900_000]);
		expect(error('count(lines[since(at) > 1h])').code).toBe('since_inside');
	});
});

describe('lists', () => {
	const order = {
		lines: [
			{ sku: 'A-1', qty: 2, price: 4, shipped: true, refund: false },
			{ sku: 'b-2', qty: 7, price: 1.5, shipped: false, refund: true }
		],
		tags: ['gift', 'priority'],
		minQty: 3
	};

	it('totals, counts and picks from a list, its items or those a condition keeps', () => {
		expect(run('sum(lines[].qty)', order)).toBe(9);
		expect(run('lines[].qty.sum()', order)).toBe(9);
		expect(run('count(lines[refund])', order)).toBe(1);
		expect(run('lines[qty > 1].count()', order)).toBe(2);
		expect(run('lines[0].sku', order)).toBe('A-1');
		expect(run('lines[-1].sku', order)).toBe('b-2');
		expect(run('max(lines[].price)', order)).toBe(4);
		expect(run('avg(lines[].qty)', order)).toBe(4.5);
		expect(run("join(lines[].sku, '; ')", order)).toBe('A-1; b-2');
		expect(run('count(lines[qty > row.minQty])', order)).toBe(1);
	});

	it('asks any, all and none of a list by its condition', () => {
		expect(run('any(lines[qty > 5])', order)).toBe(true);
		expect(run('all(lines[shipped])', order)).toBe(false);
		expect(run('all(lines[qty > 1])', order)).toBe(true);
		expect(run('none(lines[qty > 10])', order)).toBe(true);
		expect(run('all(lines[shipped])', { lines: [] })).toBe(true);
		expect(error('all(lines[])').code).toBe('all_needs_condition');
	});

	it('reads each item with a function made for one value after [ ]', () => {
		expect(run('lines[].sku.lower()', order)).toEqual(['a-1', 'b-2']);
		expect(run("'gift' in tags", order)).toBe(true);
	});

	it('reads @ as the list item itself, which a list of plain values needs', () => {
		expect(run("count(tags[@ == 'gift'])", order)).toBe(1);
		expect(run('any(scores[@ > 90])', { scores: [70, 95] })).toBe(true);
		expect(run('sum(prices[].(@ * 2))', { prices: [1, 2.5] })).toBe(7);
		expect(run('count(lines[@.qty > 5])', order)).toBe(1);
		expect(run("@type == 'Person'", { '@type': 'Person' })).toBe(true);
	});

	it('refuses a field of a list without [ ], which says where one becomes many', () => {
		expect(fault('lines.sku', order)).toBe('list_needs_brackets');
		expect(fault('count(lines[qty])', order)).toBe('not_a_condition');
	});

	it('flattens a path through two lists into one', () => {
		const orders = {
			orders: [{ lines: [{ qty: 1 }, { qty: 2 }] }, { lines: [{ qty: 3 }] }]
		};
		expect(run('sum(orders[].lines[].qty)', orders)).toBe(6);
	});

	it('goes through a record’s values in brackets, as a table keyed by id', () => {
		const scored = {
			checks: { '2.1': { score: 1 }, '2.2': { score: 0 }, '2.3': { score: 1 } }
		};
		expect(run('sum(checks[].score)', scored)).toBe(2);
		expect(run('count(checks[score > 0])', scored)).toBe(2);
		expect(run('checks[].(score * 10)', scored)).toEqual([10, 0, 10]);
		expect(run('count(checks[])', { checks: {} })).toBe(0);
		expect(fault('checks[0]', scored)).toBe('not_a_list');
		expect(fault('sum(checks)', scored)).toBe('not_a_list');
	});
});

describe('conditions over a table', () => {
	it('keeps the items a condition holds for, and counts the ones it fails for', () => {
		const f = formula("status == 'open' && amount > 100");
		const kept = keepRows(
			rows(
				{ status: 'open', amount: 150 },
				{ status: 'closed', amount: 500 },
				{ status: 'open', amount: 50 },
				{ status: 'open' }
			),
			f
		);
		expect(kept.kept.map((r) => r.key)).toEqual([0]);
		const failing = keepRows(
			rows({ amount: 'n/a' }, { amount: 200 }),
			formula('amount > 100')
		);
		expect(failing.kept.map((r) => r.key)).toEqual([1]);
		expect([...failing.errors.keys()]).toEqual([0]);
	});
});

describe('mistakes found before any item', () => {
	it('points at a mistake in the text, an unknown function, and the wrong number of values', () => {
		expect(error('price * ')).toMatchObject({ code: 'syntax', start: 8 });
		expect(error('IF(a, b, c)')).toMatchObject({
			code: 'unknown_function',
			name: 'IF',
			start: 0
		});
		expect(error('round()').code).toBe('arity');
		expect(error('lower(a, b)').code).toBe('arity');
		expect(compileFormula('max(a, b, c)')).not.toHaveProperty('error');
	});
});

describe('formulas from a file someone sent', () => {
	it.each([
		'item.__proto__',
		'item.constructor',
		'item.toString',
		'`__proto__`'
	])('reads %s as a missing field, not JavaScript internals', (text) => {
		expect(run(text, { item: { a: 1 } })).toBeNull();
	});

	it('runs the longest chains the length limit lets through without running out of stack', () => {
		expect(run(`${'!'.repeat(64)}true`)).toBe(true);
		expect(run(`${'a ? 1 : '.repeat(64)}2`, { a: false })).toBe(2);
		expect(run(`${'('.repeat(64)}1${')'.repeat(64)}`)).toBe(1);
		expect(run(`1${'+1'.repeat(1999)}`)).toBe(2000);
		expect(error(`${'!'.repeat(65)}true`).problem?.code).toBe('tooDeep');
	});

	it('stops a formula past its time budget', () => {
		const many = rows(
			...Array.from({ length: 5000 }, () => ({ item: [1, 2, 3] }))
		);
		expect(computeColumn(many, formula('sum(item)'), 0).stopped).toBe(true);
	});
});
