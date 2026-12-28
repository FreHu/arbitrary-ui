// Holds formulas to the type a cell has: found by its own detection, or forced with `format`. Two values of a
// number type add, two texts join, and whatever the type, `<` and `max` agree with sorting the column.
import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '../aui';
import { parseDelimited } from '../formats/csv';
import { type Row } from '../shape';
import { aggregate, columnReads, sortRows } from '../table';
import { checkColumns, computeColumns, tryFormula } from './table';
import { faultText } from './words';
import { FormulaFault, type FaultCode } from './values';

type Options = Record<string, FieldOptions>;
const rowsOf = (list: Record<string, unknown>[]): Row[] =>
	list.map((cells, key) => ({ key, cells }));

/** Works a formula out for one item, or gives the message it fails with. */
function given(
	formula: string,
	cells: Record<string, unknown>,
	options: Options = {}
): unknown {
	const trial = tryFormula(
		rowsOf([cells]),
		Object.keys(cells),
		formula,
		(c, ...below) => options[below.at(-1) ?? c]
	);
	expect(trial.error).toBeUndefined();
	const [failure] = trial.failures;
	return failure
		? faultText(new FormulaFault(failure.code as FaultCode, failure.detail))
		: trial.values[0]?.value;
}

/** Checks `a` against `b` in one item, each under its own name: whether the check marks it. */
const marked = (cells: Record<string, unknown>, options: Options = {}) =>
	checkColumns(
		rowsOf([cells]),
		Object.keys(cells),
		{ [Object.keys(cells)[0]]: `\`${Object.keys(cells)[1]}\`` },
		(c) => options[c]
	)
		.checks.get(Object.keys(cells)[0])!
		.differ.has(0);

const MIN = 60_000;
/** Holds a pair per kind of value, the lower first, with what they add up to and any options. */
const PAIRS: [string, string, unknown, unknown, unknown, FieldOptions?][] = [
	['ISO durations', 'took', 'PT45M', 'PT2H', 165 * MIN],
	['ISO durations of an unnamed column', 'x', 'PT9M', 'PT10M', 19 * MIN],
	['Go durations', 'waitTime', '45m', '2h', 165 * MIN],
	['clocks', 'runtime', '0:45:00', '10:00:00', 645 * MIN],
	['amounts as text', 'price', '9.50', '10.50', 20],
	['counts as text', 'qty', '9', '10', 19],
	['grouped numbers', 'x', '1,234.50', '20,000.25', 21234.75],
	['percentages as text', 'share', '9%', '10%', 19],
	['sizes as text', 'bytes', '900', '1000', 1900],
	['numbers', 'x', 9, 10, 19],
	['text forced to numbers', 'x', '9.50', '10.50', 20, { format: 'number' }],
	['text forced to money', 'x', '9.50', '10.50', 20, { format: 'money' }],
	['text', 'x', 'item 9', 'item 10', 'item 9item 10'],
	['text of digits', 'x', '9.5', '10.5', '9.510.5'],
	['decimals of unlike length', 'x', '0.25', '0.5', '0.250.5'],
	['versions', 'x', '1.9.0', '1.10.0', '1.9.01.10.0'],
	['IPv4 addresses', 'host', '10.0.0.9', '10.0.0.10', '10.0.0.910.0.0.10'],
	[
		'IPv6 addresses',
		'x',
		'2001:db8::9',
		'2001:db8::a',
		'2001:db8::92001:db8::a'
	],
	['IPv4 and IPv6', 'x', '203.0.113.7', '::1', '203.0.113.7::1'],
	['numbers forced to text', 'x', 9, 10, '910', { format: 'text' }]
];

describe('a formula reads the type its cells have', () => {
	it.each(PAIRS)('%s', (_, name, low, high, sum, option) => {
		const columns = { [name]: low, [`other ${name}`]: high };
		const b = `\`other ${name}\``;
		const options = option && { [name]: option, [`other ${name}`]: option };
		expect(given(`${name} + ${b}`, columns, options)).toEqual(sum);
		expect(given(`${name} < ${b}`, columns, options)).toBe(true);
		expect(given(`${b} > ${name}`, columns, options)).toBe(true);
		expect(given(`${name} >= ${b}`, columns, options)).toBe(false);
		expect(given(`${name} == ${b}`, columns, options)).toBe(false);
		// Sorting the two, and the footer's highest.
		const rows = rowsOf([{ [name]: high }, { [name]: low }]);
		const reads = columnReads(rows, name, option);
		const sorted = sortRows(rows, name, 'asc', reads);
		expect(sorted.map((r) => r.cells[name])).toEqual([low, high]);
		const most = `max(${name}, ${b})`;
		expect(given(`${most} > ${name}`, columns, options)).toBe(true);
		expect(given(`${most} < ${b}`, columns, options)).toBe(false);
		const footer = aggregate(sorted, name, 'max', reads);
		if (footer !== undefined) expect(footer).toBe(high);
	});

	it.each([
		['took', 'PT60M', 'PT1H'],
		['at', '2024-03-10T01:00:00Z', '2024-03-09T20:00:00-05:00'],
		['price', '10.0', '10'],
		['runtime', '1:00:00', '01:00:00'],
		['host', '2001:0DB8::2', '2001:db8::2']
	])('== goes by the value: %s', (name, a, b) => {
		const cells = { [name]: a, [`other ${name}`]: b };
		expect(given(`${name} == \`other ${name}\``, cells)).toBe(true);
		expect(given(`${name} != \`other ${name}\``, cells)).toBe(false);
		expect(given(`${name} in [\`other ${name}\`]`, cells)).toBe(true);
	});

	it('compares a cell with a value written in the formula', () => {
		const cells = { took: 'PT1M', price: '9.50', at: '2024-03-10T01:00:00Z' };
		expect(given('took == 1m', cells)).toBe(true);
		expect(given('took > 30s', cells)).toBe(true);
		expect(given("took > 'PT30S'", cells)).toBe(true);
		expect(given("took == 'PT60S'", cells)).toBe(true);
		expect(given('took + 30s', cells)).toBe(90_000);
		expect(given('price == 9.5', cells)).toBe(true);
		expect(given("price == '9.50'", cells)).toBe(true);
		expect(given('price > 9', cells)).toBe(true);
	});

	it('counts a duration as text in with one a key or an option gives a unit', () => {
		const cells = { took: 'PT1M', durationMs: 30_000, pause: 10 };
		const options: Options = { pause: { sourceUnit: 's' } };
		expect(given('took > durationMs', cells)).toBe(true);
		expect(given('took + durationMs', cells)).toBe(90_000);
		expect(given('took + pause', cells, options)).toBe(70_000);
	});

	it('refuses a month beside a length that is fixed', () => {
		const said = given('took > 30d', { took: 'P1M' });
		expect(said).toBe(
			"A month or a year has no fixed length, so it can't be used with other durations"
		);
		expect(given('took + 1h', { took: 'P1M' })).toBe(said);
		expect(given('took > pause', { took: 'P2M', pause: 'P1M' })).toBe(true);
		expect(given('took == pause', { took: 'P12M', pause: 'P1Y' })).toBe(true);
	});

	it('refuses text that reads two ways, and says how to write either', () => {
		const cells = { a: '6,420', b: '3,100' };
		const said =
			"6,420 could be 6420 or 6.420. Write replace(a, ',', '') for 6420, or replace(a, ',', '.') for 6.420";
		for (const op of ['+', '<', '>', '-'])
			expect(given(`a ${op} b`, cells)).toBe(said);
		// Whichever format is asked for: it doesn't say which reading is meant.
		const options: Options = {
			a: { format: 'number' },
			b: { format: 'number' }
		};
		expect(given('a + b', cells, options)).toBe(said);
		expect(given("'Total: ' + a", cells)).toBe('Total: 6,420');
		expect(given('a == b', cells)).toBe(false);
	});

	it('joins an area code and a ZIP without any option, from JSON and from CSV', () => {
		expect(given('area + zip', { area: '020', zip: '01100' })).toBe('02001100');
		const { rows } = parseDelimited('id,area,zip\n1,020,01100\n2,021,99999\n');
		const { rows: out } = computeColumns(
			rowsOf(rows),
			['id', 'area', 'zip'],
			{ code: 'area + zip' },
			() => undefined
		);
		expect(out.map((r) => r.cells.code)).toEqual(['02001100', '02199999']);
	});

	it('keeps the text of a cell for whatever takes text', () => {
		const cells = { runtime: '1:05:00', took: 'PT45M', price: '9.50' };
		expect(given("split(runtime, ':')[0]", cells)).toBe('1');
		expect(given("replace(took, 'PT', '')", cells)).toBe('45M');
		expect(given("'took ' + took", cells)).toBe('took PT45M');
		expect(given("'Paid ' + price", cells)).toBe('Paid 9.50');
		expect(given("took + ''", cells)).toBe('PT45M');
		expect(given("fill('{took} {price}', row)", cells)).toBe('PT45M 9.50');
		expect(given("join([took, runtime], ' ')", cells)).toBe('PT45M 1:05:00');
		expect(given('string(took)', cells)).toBe('PT45M');
		expect(given('firstOf(took, 0)', cells)).toBe('PT45M');
		expect(given('price * 2', cells)).toBe(19);
		expect(given('took', cells)).toBe('PT45M');
	});

	it('kindOf gives the type the cell has, as + goes by it', () => {
		const cells = {
			...{ area: '020', x: '1.50', took: 'PT45M', share: '45%', price: '9.50' },
			...{ n: 5, day: '2026-12-01', note: 'word', none: '' }
		};
		const kind = (c: string, options?: Options) =>
			given(`kindOf(${c})`, cells, options);
		expect(kind('area')).toBe('text');
		expect(kind('x')).toBe('text');
		expect(kind('x', { x: { format: 'number' } })).toBe('number');
		expect(kind('n', { n: { format: 'text' } })).toBe('text');
		expect(kind('took')).toBe('duration');
		expect(kind('took', { took: { format: 'text' } })).toBe('text');
		expect(kind('share')).toBe('number');
		expect(kind('price')).toBe('number');
		expect(kind('day')).toBe('day');
		expect(kind('note')).toBe('text');
		expect(kind('none')).toBe('empty');
	});

	it('kindOf calls digits among words text, and numbers once the column is forced to numbers', () => {
		const { rows } = parseDelimited('id,level\n1,10\n2,about 20\n');
		const doubled = (option?: FieldOptions) =>
			computeColumns(
				rowsOf(rows),
				['id', 'level'],
				{ twice: "kindOf(level) == 'number' ? level * 2 : 0" },
				(c) => (c === 'level' ? option : undefined)
			).rows.map((r) => r.cells.twice);
		expect(doubled()).toEqual([0, 0]);
		expect(doubled({ format: 'number' })).toEqual([20, 0]);
	});

	it('refuses two currencies written as text, and adds one', () => {
		const euros = { price: '9.50', fee: '1.00', currency: 'EUR' };
		expect(given('price + fee', euros)).toEqual({
			amount: 10.5,
			currency: 'EUR'
		});
		expect(given('price + 1', euros)).toEqual({
			amount: 10.5,
			currency: 'EUR'
		});
		expect(
			given('price + cost', {
				price: '9.50',
				priceCurrency: 'EUR',
				cost: '1.00',
				costCurrency: 'USD'
			})
		).toBe(
			given('price + cost', {
				price: 9.5,
				priceCurrency: 'EUR',
				cost: 1,
				costCurrency: 'USD'
			})
		);
	});

	it('reads the fields of a list’s items the same way', () => {
		const cells = {
			steps: [
				{ took: 'PT9M', runtime: '0:09:00', cost: '9.50' },
				{ took: 'PT10M', runtime: '0:10:00', cost: '10.50' }
			],
			paid: ['9.50', '10.50']
		};
		expect(given('max(steps[].took)', cells)).toBe(10 * MIN);
		expect(given('sum(steps[].took)', cells)).toBe(19 * MIN);
		expect(given('sum(steps[].runtime)', cells)).toBe(19 * MIN);
		expect(given('count(steps[took > 9m])', cells)).toBe(1);
		expect(given('steps[].(cost + cost)', cells)).toEqual([19, 21]);
		expect(given('max(paid)', cells)).toBe(10.5);
		expect(given('min(paid)', cells)).toBe(9.5);
	});

	it('gives a sum of durations or percentages as text a unit to show with', () => {
		const run = computeColumns(
			rowsOf([{ took: 'PT45M', pause: 'PT5M', share: '9%', rest: '10%' }]),
			['took', 'pause', 'share', 'rest'],
			{ all: 'took + pause', both: 'share + rest' },
			() => undefined
		);
		expect(run.types.get('all')?.kind).toBe('duration');
		expect(run.types.get('both')?.options).toMatchObject({
			sourceUnit: 'percent',
			format: 'percent'
		});
	});
});

describe('a check reads the type its cells have', () => {
	/** Checks a column of one item against a formula: what it gives where the cell holds something else. */
	const checked = (
		cells: Record<string, unknown>,
		column: string,
		formula: string,
		options: Options = {}
	) => {
		const run = checkColumns(
			rowsOf([cells]),
			Object.keys(cells),
			{ [column]: formula },
			(c) => options[c]
		);
		expect(run.problems).toEqual([]);
		const check = run.checks.get(column)!;
		return check.filled.size ? run.rows[0].cells[column] : check.differ.get(0);
	};

	it.each([
		...PAIRS.map(([, name, value, , , option]) => ({ name, value, option })),
		{ name: 'at', value: '2024-03-08T10:00:00Z', option: undefined },
		{ name: 'at', value: '2024-03-08T10:00:00+02:00', option: undefined },
		{ name: 'day', value: '2024-03-08', option: undefined },
		{ name: 'priceUsd', value: 19.99, option: undefined },
		{ name: 'priceUsd', value: '19.99', option: undefined },
		{ name: 'x', value: 'P2M', option: undefined }
	])(
		'max(x, x) never differs from x: $name $value',
		({ name, value, option }) => {
			const options = option && { [name]: option };
			expect(
				checked({ [name]: value }, name, `max(${name}, ${name})`, options)
			).toBeUndefined();
		}
	);

	it('takes an amount beside its currency for the same amount, and shows another', () => {
		const cells = { price: 60, cost: 60, more: 61, currency: 'EUR' };
		const options: Options = { more: { currency: 'EUR' } };
		expect(checked(cells, 'price', 'cost')).toBeUndefined();
		expect(checked(cells, 'price', 'cost * 1')).toBeUndefined();
		expect(checked(cells, 'price', 'cost + 0 * cost')).toBeUndefined();
		expect(checked(cells, 'price', 'max(price, more)', options)).toBe(61);
		expect(
			checked({ ...cells, price: '60.00' }, 'price', 'cost')
		).toBeUndefined();
		// Of another currency, the same number is another amount.
		expect(
			checked({ ...cells, cost: 60, costCurrency: 'USD' }, 'price', 'cost')
		).toEqual({ amount: 60, currency: 'USD' });
	});

	it('takes one length or moment written two ways for the same, by its unit', () => {
		const cells = {
			...{
				took: 'PT60M',
				other: 'PT1H',
				durationMs: 3_600_000,
				bare: 3_600_000
			},
			...{ at: '2024-03-10T01:00:00Z', there: '2024-03-09T20:00:00-05:00' }
		};
		expect(checked(cells, 'took', 'other')).toBeUndefined();
		expect(checked(cells, 'took', 'durationMs')).toBeUndefined();
		expect(checked(cells, 'durationMs', 'took')).toBeUndefined();
		expect(checked(cells, 'at', 'there')).toBeUndefined();
		expect(checked(cells, 'at', 'there + 0s')).toBeUndefined();
		// Nothing says what the bare number counts.
		expect(checked(cells, 'took', 'bare')).toBe(3_600_000);
	});

	it('gives what a cell should hold the way its column writes it', () => {
		const spans = { took: 'PT60M', planned: 'PT45M' };
		expect(checked(spans, 'took', 'planned + planned')).toBe('PT5400S');
		expect(checked({ share: '9%', rest: '10%' }, 'share', 'rest + rest')).toBe(
			'20%'
		);
	});
});

describe('values that differ stay apart, in ==, in < and in a check', () => {
	it.each([
		['a leading zero in a text column', 'account', '0012345', '12345'],
		['IDs past 2^53', 'orderId', '1000000000000000001', '1000000000000000002'],
		[
			'amounts past 2^53',
			'balance',
			'1000000000000000001',
			'1000000000000000002'
		],
		[
			'amounts of 18 decimals',
			'amount',
			'1.000000000000000001',
			'1.000000000000000002'
		],
		['durations', 'took', 'PT59M', 'PT1H'],
		['percentages', 'share', '9.25%', '9.5%'],
		['grouped numbers', 'net', '1,234.50', '1,234.51'],
		['moments', 'at', '2024-03-10T01:00:00Z', '2024-03-10T01:00:00+01:00'],
		['text', 'note', 'a', 'b'],
		['versions', 'version', '1.9', '1.10'],
		['IP addresses', 'host', '192.0.2.1', '::ffff:192.0.2.1']
	])('%s', (_, name, a, b) => {
		const cells = { [name]: a, [`other ${name}`]: b };
		const other = `\`other ${name}\``;
		expect(given(`${name} == ${other}`, cells)).toBe(false);
		expect(marked(cells)).toBe(true);
		const order = [`${name} < ${other}`, `${other} < ${name}`].map((x) =>
			given(x, cells)
		);
		// One before the other, but the text of a number with a zero before it: they sort as one.
		expect(order.filter(Boolean)).toHaveLength(name === 'account' ? 0 : 1);
	});

	/** Holds another value of the same kind for each right side below. */
	const UNLIKE: Record<string, unknown> = {
		'60': 61,
		'0.2': 0.3,
		'20%': '21%',
		PT1M: 'PT2M'
	};
	it.each([
		[
			'a fraction and a percentage',
			0.2,
			'20%',
			{ a: { sourceUnit: 'fraction' } }
		],
		[
			'a percentage and a fraction',
			'20%',
			0.2,
			{ b: { sourceUnit: 'fraction' } }
		],
		['basis points and a percentage', 2000, '20%', { a: { sourceUnit: 'bp' } }],
		['seconds and a duration', 60, 'PT1M', { a: { sourceUnit: 's' } }],
		['a duration and seconds', 'PT1M', 60, { b: { sourceUnit: 's' } }]
	] as [string, unknown, unknown, Options][])(
		'%s of one size are the same to == and to a check',
		(_, a, b, options) => {
			expect(given('a == b', { a, b }, options)).toBe(true);
			expect(marked({ a, b }, options)).toBe(false);
			const other = UNLIKE[String(b)];
			expect(given('a == b', { a, b: other }, options)).toBe(false);
		}
	);
});

it('an IP address is text to a function, and a check takes it in any spelling', () => {
	expect(given('kindOf(host)', { host: '10.0.0.1' })).toBe('text');
	expect(given("split(host, '.')[0]", { host: '10.0.0.1' })).toBe('10');
	const same = { host: '2001:0DB8::2', other: '2001:db8::2' };
	expect(marked(same)).toBe(false);
	expect(marked({ ...same, other: '2001:db8::3' })).toBe(true);
	// Any other text comes after the addresses, as in a sorted column.
	expect(given("host < '-'", { host: '10.0.0.1' })).toBe(true);
});

describe('a check of versions', () => {
	it('tells 1.10 from 1.1, where amounts as text may be written another way', () => {
		const asCheck = (name: string, options?: Options) =>
			marked({ [name]: '1.10', [`other ${name}`]: '1.1' }, options);
		expect(asCheck('release')).toBe(true);
		expect(asCheck('version')).toBe(true);
		expect(asCheck('build', { build: { format: 'version' } })).toBe(true);
		expect(asCheck('net')).toBe(false);
	});
});

describe('a column has one type, whichever rows show it', () => {
	const filler = (v: unknown) => Array.from({ length: 300 }, () => v);
	/** Works a formula out with the telling value in the first row and in the last, for that row. */
	const eitherEnd = (
		telling: Record<string, unknown>,
		others: Record<string, unknown>,
		formula: string,
		options: Options = {}
	) => {
		const rest = filler(others) as Record<string, unknown>[];
		const at = (list: Record<string, unknown>[], i: number) => {
			const run = computeColumns(
				rowsOf(list),
				Object.keys(telling),
				{ out: formula },
				(c) => options[c]
			);
			return [run.rows[i].cells.out, run.types.get('out')?.kind];
		};
		const first = at([telling, ...rest], 0);
		expect(at([...rest, telling], 300)).toEqual(first);
		return first;
	};

	it('percentages beside fractions', () => {
		const options: Options = { extra: { sourceUnit: 'fraction' } };
		expect(
			eitherEnd(
				{ tax: '20%', extra: 0.5 },
				{ tax: null, extra: 0.5 },
				'tax + extra',
				options
			)[0]
		).toBe(70);
	});

	it('durations beside seconds', () => {
		const options: Options = { pause: { sourceUnit: 's' } };
		expect(
			eitherEnd(
				{ took: 'PT1M', pause: 5 },
				{ took: null, pause: 5 },
				'took + pause',
				options
			)[0]
		).toBe(65_000);
	});

	it('plain digits among grouped numbers add in every row', () => {
		const run = (list: Record<string, unknown>[]) =>
			computeColumns(
				rowsOf(list),
				['north', 'south'],
				{ both: 'north + south' },
				() => undefined
			).rows.map((r) => r.cells.both);
		const grouped = { north: '1,234.50', south: '1,000.50' };
		const plain = { north: '950.00', south: '20.00' };
		expect(run([grouped, plain])).toEqual([2235, 970]);
		expect(run([plain, grouped])).toEqual([970, 2235]);
		// None of them grouped: the cells show text, which joins.
		expect(run([plain])).toEqual(['950.0020.00']);
	});

	it('a pick between a cell and a value written in the formula gives one kind', () => {
		const run = (list: Record<string, unknown>[], formula: string) => {
			const out = computeColumns(
				rowsOf(list),
				Object.keys(list[0]),
				{ out: formula },
				() => undefined
			);
			return [out.types.get('out')?.kind, ...out.rows.map((r) => r.cells.out)];
		};
		const jobs = [{ took: 'PT45M' }, { took: 'PT2H' }];
		expect(run(jobs, 'took > 1h ? took : 1h')).toEqual([
			'duration',
			3_600_000,
			7_200_000
		]);
		const prices = [{ price: '4.50' }, { price: '9.50' }];
		expect(run(prices, 'price > 5 ? price : 5')).toEqual(['number', 5, 9.5]);
	});
});

describe('operators beside what a cell writes', () => {
	it('refuse to multiply or divide by a percentage as text, and say how to', () => {
		const cells = {
			price: 100,
			tax: '20%',
			extra: '5%',
			lines: [{ price: 100, tax: '20%' }]
		};
		const said = (write: string) =>
			`“tax” is a percentage, so it counts 20 for 20%. Write ${write}`;
		expect(given('price * tax', cells)).toBe(said('price * (tax / 100)'));
		expect(given('tax * price', cells)).toBe(said('(tax / 100) * price'));
		expect(given('price / tax', cells)).toBe(said('price / (tax / 100)'));
		expect(given('price * (tax + extra)', cells)).toContain(
			'((tax + extra) / 100)'
		);
		expect(given('lines[].(price * tax)', cells)).toContain('(tax / 100)');
		expect(given('price * (tax / 100)', cells)).toBe(20);
		expect(given('price * (1 + tax / 100)', cells)).toBe(120);
		expect(given('sum(lines[].(price * (tax / 100)))', cells)).toBe(20);
		expect(given('tax * 2', cells)).toBe(40);
		expect(given('tax / extra', cells)).toBe(4);
	});

	describe('a product with a percentage as text', () => {
		const cells = { price: 100, qty: 4, tax: '20%', extra: '5%' };
		/** Works `formula` out for one item, after the columns `compute` adds: its value, or why it failed. */
		const due = (formula: string, compute: Record<string, string> = {}) => {
			const run = computeColumns(
				rowsOf([cells]),
				Object.keys(cells),
				{ ...compute, due: formula },
				() => undefined
			);
			const fault = run.problems.find((p) => p.name === 'due')?.example?.fault;
			return fault ? faultText(fault) : run.rows[0].cells.due;
		};

		it.each([
			['price * (100 - tax) / 100', 80],
			['price * tax / 100', 20],
			['0.01 * price * tax', 20],
			['price * qty * tax / 100', 80],
			['price * (tax / 12) / 100', 100 / 60],
			['price * tax / 1200', 100 / 60],
			['price / (100 + tax) * 100', 100 / 1.2],
			['price * tax / extra', 400],
			['price * (tax / 100) * qty', 80],
			['tax / qty', 5]
		])('runs where it is divided by 100: %s', (formula, value) => {
			expect(due(formula)).toBeCloseTo(value, 9);
		});

		it.each([
			['price * (100 - tax)', {}, 80],
			['price * (100 + tax)', {}, 120],
			['price * (1 - tax)', {}, 80],
			['price * (1 + tax + extra)', {}, 125],
			['price * round(tax + extra, 1)', {}, 25],
			['price * max(tax, extra)', {}, 20],
			['price * (tax * 2)', {}, 40],
			['price * (tax / qty)', {}, 5],
			['tax / qty * price', {}, 5],
			['price / (100 - tax)', {}, 125],
			['price * rate', { rate: 'tax + extra' }, 25],
			['price * rate', { rate: '100 - tax' }, 80],
			['price * rate', { rate: 'round(tax - extra)' }, 15],
			['price * rate', { rate: 'tax' }, 20],
			['price * rate', { sum: 'tax + extra', rate: 'sum * 2' }, 50]
		] as [string, Record<string, string>, number][])(
			'suggests what gives the right figure: %s with %o',
			(formula, compute, value) => {
				const [, write] = String(due(formula, compute)).split('Write ');
				expect(write).toBeDefined();
				expect(due(write, compute)).toBeCloseTo(value, 9);
			}
		);

		it.each([
			['price * (tax + qty)', {}],
			['price * round(1 + tax)', {}],
			['price * tax * extra', {}],
			['price * rate', { rate: '1 + tax' }],
			['price * rate', { rate: 'tax + qty' }]
		] as [string, Record<string, string>][])(
			'suggests nothing where the figure meant is unsure: %s with %o',
			(formula, compute) => {
				expect(due(formula, compute)).toContain('Divide the percentage by 100');
			}
		);

		it.each([
			['price * tax / 1200', undefined],
			['price * (tax / 1200)', undefined],
			['price * tax / 200', undefined],
			['price * (tax * 0.01)', undefined],
			['tax / 100', undefined],
			['tax / 1200', undefined],
			['tax / 2', 'percent'],
			['tax * 3', 'percent'],
			['tax + extra', 'percent'],
			['100 - tax', undefined]
		])('says what %s counts in: %s', (formula, unit) => {
			const trial = tryFormula(
				rowsOf([cells]),
				Object.keys(cells),
				formula,
				() => undefined
			);
			expect(trial.failed).toBe(0);
			expect(trial.unit).toBe(unit);
		});

		it('reads a share worked out in a column as one', () => {
			expect(due('price * rate', { rate: 'tax / 100' })).toBe(20);
			expect(due('price * rate', { rate: '1 + tax / 100' })).toBe(120);
		});
	});

	it('add a duration as text to a day or a moment, on either side', () => {
		const cells = {
			start: '2026-01-01T10:00:00Z',
			day: '2026-01-01',
			took: 'PT45M',
			runtime: '24:00:00'
		};
		expect(given('start + took', cells)).toBe('2026-01-01T10:45:00.000Z');
		expect(given('took + start', cells)).toBe('2026-01-01T10:45:00.000Z');
		expect(given('start - took', cells)).toBe('2026-01-01T09:15:00.000Z');
		expect(given('day + runtime', cells)).toBe('2026-01-02');
	});

	it('compare versions as versions where the name or the format says so', () => {
		const cells = {
			build: '1.10',
			other: '1.9',
			version: '1.10',
			all: ['1.9', '1.10']
		};
		const options: Options = {
			build: { format: 'version' },
			other: { format: 'version' },
			all: { format: 'version' }
		};
		expect(given('build > other', cells, options)).toBe(true);
		expect(given("build > '1.9'", cells, options)).toBe(true);
		expect(given('max(all)', cells, options)).toBe('1.10');
		expect(given('version > other', cells)).toBe(true);
		expect(given('build > other', cells)).toBe(false);
	});
});
