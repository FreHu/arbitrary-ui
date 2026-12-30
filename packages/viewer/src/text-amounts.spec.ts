// Holds a column whose cells state their amounts as text to what its menu offers: every total, filter, group
// and chart gives what the same amounts written as numbers give.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { aggregatesFor } from '@arbitrary-ui/core/infer/table';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { scattersWithoutDots, reportOf } from './report';
import { settingsApart, TableState } from './render/table/table-state.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const auiOf = (options: object) => {
	const { auiOptions, errors } = parseAui(JSON.stringify(options));
	expect(errors).toEqual([]);
	return auiOptions;
};
type Item = Record<string, unknown>;
const report = (items: Item[], options: object) =>
	reportOf(items, auiOf(options), FORMAT)[0];

/** Holds enough amounts for a 99th percentile. */
const MINUTES = Array.from({ length: 9 }, () => [
	45, 120, 60, 9, 10, 25, 30, 50, 5, 15, 20, 35
]).flat();
const teamOf = (i: number) => (i < 70 ? 'A' : 'B');
/** Builds the items twice: a column's amounts as text, and as the numbers they are. */
const twice = (text: (m: number) => string, number: (m: number) => number) => ({
	texts: (c: string) =>
		MINUTES.map((m, i) => ({
			id: `r${i}`,
			team: teamOf(i),
			n: i,
			[c]: text(m)
		})),
	numbers: (c: string) =>
		MINUTES.map((m, i) => ({
			id: `r${i}`,
			team: teamOf(i),
			n: i,
			[c]: number(m)
		}))
});

const clock = (m: number) =>
	`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:00`;
const KINDS = [
	[
		'ISO durations',
		'took',
		(m: number) => `PT${m}M`,
		(m: number) => m * 60_000,
		{ sourceUnit: 'ms' },
		'ms'
	],
	[
		'Go durations',
		'waitTime',
		(m: number) => `${m}m`,
		(m: number) => m * 60_000,
		{ sourceUnit: 'ms' },
		'ms'
	],
	[
		'clocks',
		'runtime',
		clock,
		(m: number) => m * 60_000,
		{ sourceUnit: 'ms' },
		'ms'
	],
	[
		'percentages',
		'load',
		(m: number) => `${m}%`,
		(m: number) => m,
		{ format: 'percent', sourceUnit: 'percent' },
		'percent'
	],
	[
		'grouped numbers',
		'load',
		(m: number) => `1,${String(m).padStart(3, '0')}.50`,
		(m: number) => 1000.5 + m,
		{},
		undefined
	]
] as const;

describe.each(KINDS)(
	'%s written as text',
	(_, c, text, number, asNumber, unit) => {
		const { texts, numbers } = twice(text, number);
		/** Reports both, the numbers with the options that show them alike. */
		const both = (own: object, top: object = {}) => {
			const at = { $: { ...top } };
			return [
				report(texts(c), { ...at, [c]: own }),
				report(numbers(c), { ...at, [c]: { ...asNumber, ...own } })
			];
		};

		it.each(aggregatesFor('measure'))('total: %s', (aggregate) => {
			const [t, n] = both({ aggregate });
			expect(t.totals[0].text).toBe(n.totals[0].text);
			expect(t.totals[0].leftOut).toBeUndefined();
			if (
				['sum', 'avg', 'median', 'stdev', 'range', 'p90'].includes(aggregate)
			) {
				expect(t.totals[0].value).toBe(n.totals[0].value);
				expect(t.totals[0].unit).toBe(unit);
			}
		});

		it('a range keeps the items a number would', () => {
			const [t, n] = both({ filter: { min: number(30), max: number(60) } });
			expect(t.shown).toBe(5 * 9);
			expect(n.shown).toBe(5 * 9);
		});

		it('groups sum it, in the table and in the chart', () => {
			const [t, n] = both(
				{ aggregate: 'sum' },
				{ groupBy: 'team', chart: 'bar', measure: c }
			);
			expect(t.groups).toEqual(n.groups);
			expect(t.groups!.list[0].measure.value).toBeGreaterThan(0);
			const [plain] = both(
				{},
				{ groupBy: 'team', chart: 'treemap', measure: c }
			);
			expect(plain.groups!.list.map((g) => g.measure.text)).toEqual(
				n.groups!.list.map((g) => g.measure.text)
			);
		});

		it('a scatter draws it', () => {
			const options = auiOf({ $: { scatter: { x: 'n', y: c } } });
			expect(scattersWithoutDots(texts(c), options, FORMAT)).toEqual([]);
		});
	}
);

describe('texts beside numbers', () => {
	it('count in the unit the column states', () => {
		const items = [
			{ id: 1, took: 90 },
			{ id: 2, took: 'PT1M' },
			{ id: 3, took: 'none' }
		];
		const options = { took: { sourceUnit: 's', aggregate: 'sum' } };
		expect(report(items, options).totals[0]).toMatchObject({
			value: 150,
			text: '2.5 min',
			unit: 's',
			leftOut: 1
		});
	});

	it('that read two ways stay without a total', () => {
		const items = [
			{ id: 1, x: '6,420' },
			{ id: 2, x: '3,100' }
		];
		expect(report(items, { x: { aggregate: 'sum' } }).totals).toEqual([]);
	});
});

describe('amounts as text in several currencies', () => {
	const PRICES = [1234.5, 10, 5.25, 2000.75, 950, 30];
	/** Gives an amount per currency, some grouped and some not, as text or as the numbers they are. */
	const priced = (asText: boolean) =>
		PRICES.map((n, i) => ({
			team: i < 4 ? 'A' : 'B',
			currency: i % 2 ? 'EUR' : 'USD',
			price: asText
				? n.toLocaleString('en-US', { minimumFractionDigits: 2 })
				: n
		}));
	it.each(['sum', 'min', 'max', 'median', 'range'] as const)(
		'%s: one per currency, no amount left out',
		(aggregate) => {
			const [asText, asNumber] = [true, false].map(
				(x) => report(priced(x), { price: { aggregate } }).totals[0]
			);
			expect(asText.text).toBe(asNumber.text);
			expect(asText.text).toContain(' · ');
			expect(asText.leftOut).toBeUndefined();
		}
	);

	it('none of them grouped', () => {
		const items = [
			{ id: 1, price: '10.00', currency: 'USD' },
			{ id: 2, price: '20.00', currency: 'EUR' }
		];
		const total = (aggregate: string) =>
			report(items, { price: { aggregate } }).totals[0].text;
		expect(total('sum')).toBe('€20.00 · $10.00');
		expect(total('max')).toBe('€20.00 · $10.00');
	});

	it('groups give one per currency too', () => {
		const [asText, asNumber] = [true, false].map((x) =>
			report(priced(x), {
				$: { groupBy: 'team', measure: 'price' },
				price: { aggregate: 'sum' }
			}).groups!.list.map((g) => [g.measure.text, g.totals[0].text])
		);
		expect(asText).toEqual(asNumber);
	});
});

describe('a column of two kinds with no unit', () => {
	it.each([
		['amounts and a percentage', ['5.00', '7.00', '10%'], 12],
		['percentages and an amount', ['10%', '5.00', '20%'], 30],
		['durations and a number', [30, 'PT45M', 'PT2H'], 9_900_000],
		['numbers and a duration', [30, 40, 'PT2H'], 70],
		['as many of each', ['10%', 5], 5]
	] as [string, unknown[], number][])(
		'%s: the total counts one and says how many it leaves out',
		(_, values, value) => {
			for (const list of [values, values.toReversed()]) {
				const items = list.map((x, id) => ({ id, x }));
				expect(
					report(items, { x: { aggregate: 'sum' } }).totals[0]
				).toMatchObject({ value, leftOut: 1 });
			}
		}
	);
});

describe('a column is read alike whichever row tells its type', () => {
	const rest = Array.from({ length: 250 }, () => ({ net: '950.00' }));
	it.each([
		['first', [{ net: '1,234.50' }, ...rest]],
		['last', [...rest, { net: '1,234.50' }]]
	])('the only grouped number comes %s', (_, items) => {
		const r = report(items, {
			net: { aggregate: 'sum', filter: { min: 1000 } }
		});
		expect(r.shown).toBe(1);
		expect(r.totals[0].value).toBe(1234.5);
		const all = report(items, { net: { aggregate: 'sum' } });
		expect(all.totals[0].value).toBe(950 * 250 + 1234.5);
	});
});

describe('a multiplier', () => {
	it.each([
		['PT45M', 'PT2H', 9_900_000, '2.8 h'],
		['9%', '10%', 19, '19%'],
		['1,234.50', '1,000.50', 2235, '2,235'],
		['12.50', '10.00', 22.5, '22.50']
	])(
		'scales no total of cells it leaves as written: %s',
		(a, b, value, text) => {
			const [total] = report(
				[
					{ id: 1, x: a },
					{ id: 2, x: b }
				],
				{
					x: { multiplier: 2, aggregate: 'sum' }
				}
			).totals;
			expect(total).toMatchObject({ value, text });
			expect(total.multiplier).toBeUndefined();
		}
	);
});

describe('times with a space before their unit, in a column set to a duration', () => {
	const items = ['4 ms', '2 s', '500 ms', '1 h', 'n/a'].map((took, id) => ({
		id,
		took
	}));
	const own = { format: 'duration', aggregate: 'sum' };
	it('add up, and a filter keeps those from its limit up', () => {
		const r = report(items, { took: own });
		expect(r.totals[0]).toMatchObject({ value: 3_602_504, unit: 'ms' });
		const kept = report(items, { took: { ...own, filter: { min: 1000 } } });
		expect(kept.shown).toBe(2);
	});
});

describe('a table sorts texts by what they show', () => {
	const sorted = (column: string, values: string[], own: object = {}) => {
		const rows: Row[] = values.map((v, key) => ({
			key,
			cells: { [column]: v }
		}));
		const auiOptions = auiOf({ [column]: own });
		const by = columnKey(column);
		const state = new TableState({
			rows: () => rows,
			columns: () => [by],
			options: () => ({ sort: [{ by, dir: 'asc' }] }),
			path: () => [],
			settings: settingsApart({ auiOptions, format: FORMAT, ids: new Map() })
		});
		return state.rows.sorted.map((r) => r.cells[column]);
	};
	it.each([
		[
			'percentages',
			'share',
			['9.5%', '10%', '9.25%'],
			['9.25%', '9.5%', '10%']
		],
		[
			'durations',
			'took',
			['PT2H', 'PT45M', 'PT90M'],
			['PT45M', 'PT90M', 'PT2H']
		],
		[
			'times with a space before their unit',
			'took',
			['1 h', '2 s', '500 ms'],
			['500 ms', '2 s', '1 h']
		],
		[
			'grouped numbers',
			'net',
			['1,234.5', '950.00', 'n/a', '1,234.25'],
			['950.00', '1,234.25', '1,234.5', 'n/a']
		]
	])('%s', (_, c, given, want) => {
		expect(sorted(c, given)).toEqual(want);
	});
	it('but versions as versions', () => {
		const format = { format: 'version' };
		expect(sorted('release', ['1.10', '1.9', '1.2'], format)).toEqual([
			'1.2',
			'1.9',
			'1.10'
		]);
	});
});

describe('key figures of several kinds in one column', () => {
	const items = [
		{ unit: '%', value: '4%' },
		{ unit: '%', value: '31%' },
		{ unit: '%', value: '12%' },
		{ unit: 'count', value: 1200 },
		{ unit: 'count', value: 34 }
	];
	const value = { aggregate: 'sum' };
	it('total what the rows on show are', () => {
		const total = (options: object) => report(items, options).totals[0];
		expect(total({ value })).toMatchObject({ text: '47%', leftOut: 2 });
		const counts = total({ value, unit: { filter: ['count'] } });
		expect(counts).toMatchObject({ text: '1,234' });
		expect(counts.leftOut).toBeUndefined();
		expect(counts.unit).toBeUndefined();
	});
	it('give each group its own figure, and a range its plain numbers', () => {
		const { groups } = report(items, { $: { groupBy: 'unit' }, value });
		expect(groups!.list.map((g) => [g.label, g.totals[0].text])).toEqual([
			['%', '47%'],
			['count', '1,234']
		]);
		expect(report(items, { value: { filter: { min: 100 } } }).shown).toBe(1);
	});
});

it('a multiplier scales the numbers beside a text, not the text', () => {
	const items = [
		{ id: 1, sales: 3 },
		{ id: 2, sales: '1,234.50' }
	];
	const sales = { multiplier: 1000, aggregate: 'sum' };
	expect(report(items, { sales }).totals[0].text).toBe('4,234.5');
});

it('rev over grouped amounts is revenue, and over versions a revision', () => {
	const sum = (values: string[], aggregate: string) =>
		report(
			values.map((rev, id) => ({ id, rev })),
			{ rev: { aggregate } }
		).totals[0].text;
	expect(sum(['950.00', '1,234.50'], 'sum')).toBe('2,184.50');
	expect(sum(['950.00', '1,234.50'], 'max')).toBe('1,234.5');
	expect(sum(['1.9', '1.10'], 'max')).toBe('1.10');
});
