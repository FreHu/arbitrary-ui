// Holds a table's figures over numbers whose unit a field beside them states.
import { TableChartState } from './render/table/table-charts.svelte';
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { columnKey, type ColumnKey } from '@arbitrary-ui/core/infer/shape';
import { columnType } from '@arbitrary-ui/core/infer/column-type';
import { chartInputsOf } from './group-charts-testing';
import { reportOf } from './report';
import {
	measureOf,
	measuresOf,
	measureText,
	numberColumnsOf,
	barsOf,
	spreadChartOf
} from './render/table/group-charts';
import {
	unitSplit,
	chartParts,
	figureWriter
} from './render/table/table-figures';
import { settingsApart, TableState } from './render/table/table-state.svelte';

type Item = Record<string, unknown>;
const report = (items: Item[], options: object) => {
	const { auiOptions, errors } = parseAui(JSON.stringify(options));
	expect(errors).toEqual([]);
	return reportOf(items, auiOptions, { locale: 'en-US', timeZone: 'UTC' })[0];
};
const items = (field: string, unit: string, ...rows: [unknown, unknown][]) =>
	rows.map(([n, u], id) => ({
		id,
		team: id ? 'b' : 'a',
		[field]: n,
		[unit]: u
	}));
const total = (of: Item[], field: string, aggregate = 'sum') =>
	report(of, { [field]: { aggregate } }).totals[0];

describe('a total of numbers with their unit beside them', () => {
	it.each([
		['sum', 2504, '2.5 s'],
		['max', 2000, '2 s'],
		['min', 4, '4 ms'],
		['median', 500, '500 ms']
	])('%s: units of time make one figure', (fn, value, text) => {
		const of = items('value', 'unit', [4, 'ms'], [2, 's'], [500, 'ms']);
		expect(total(of, 'value', fn)).toMatchObject({ value, text, unit: 'ms' });
	});

	it('units with no exact ratio have one each', () => {
		const of = items('value', 'unit', [21, 'kg'], [70, '°C'], [25, 'kg']);
		expect(total(of, 'value')).toMatchObject({
			value: { kilogram: 46, celsius: 70 },
			text: '46 kg · 70°C'
		});
		expect(total(of, 'value', 'avg').text).toBe('23 kg · 70°C');
	});

	it.each([
		['avg', '21.67°C'],
		['max', '25°C'],
		['min', '20°C'],
		['range', '5°C']
	])('%s: temperatures make one figure', (fn, text) => {
		const of = items('value', 'unit', [20, '°C'], [68, '°F'], [25, '°C']);
		expect(total(of, 'value', fn).text).toBe(text);
	});

	it.each([
		['weight', 'weightUnit', [10, 'kg'], [5, 'lb'], '12.27 kg'],
		['weight', 'weightUnit', [5, 'kg'], [500, 'g'], '5,500 g'],
		['distance', 'unit', [2, 'km'], [50, 'm'], '2,050 m'],
		['speed', 'unit', [10, 'm/s'], [4, 'km/h'], '40 km/h'],
		['value', 'unit', [5, 'kWh'], [2, 'Wh'], '5 kWh · 2 Wh'],
		['quantity', 'uom', [2, 'cups'], [3, 'tbsp'], '2 cups · 3 tbsp'],
		['amount', 'unit', [500, 'MB'], [2, 'GB'], '500 MB · 2 GB'],
		['value', 'unit', [5, 'kg'], [7, 'boxes'], '5 kg · 7 boxes'],
		['value', 'unit', [5, 'kg'], [7, null], '5 kg · 7'],
		['value', 'unit', [5, 'kg'], [7, 'Count'], '5 kg · 7'],
		['duration', 'duration_unit', [1, 'min'], [30, 'Seconds'], '1.5 min'],
		['value', 'unit', [5, 's'], [7, 's'], '12 s'],
		['value', 'unit', [0.5, '%'], [0.25, '%'], '0.75%']
	] as [string, string, [number, string], [number, string | null], string][])(
		'%s beside %s: %s and %s',
		(field, unit, a, b, text) => {
			expect(total(items(field, unit, a, b), field).text).toBe(text);
		}
	);

	it.each([
		['a department', 'value', 'unit', {}, '6'],
		['a price per unit', 'price', 'unit', {}, '6.00'],
		['an ID', 'id2', 'unit', {}, '6']
	])('%s is no unit of it', (_, field, unit, own, text) => {
		const names = field === 'value' ? ['Sales', 'HR'] : ['kg', 'lb'];
		const of = items(field, unit, [4, names[0]], [2, names[1]]);
		expect(
			report(of, { [field]: { aggregate: 'sum', ...own } }).totals[0].text
		).toBe(text);
	});

	it('a unit the options state holds for all of it', () => {
		const of = items('value', 'unit', [4, 'ms'], [2, 's']);
		const own = { aggregate: 'sum', format: 'duration', sourceUnit: 'ms' };
		expect(report(of, { value: own }).totals[0].text).toBe('6 ms');
	});

	it('counting them is not touched', () => {
		const of = items('value', 'unit', [4, 'kg'], [2, 'lb']);
		expect(total(of, 'value', 'count').text).toBe('2');
	});

	it('groups count in the same unit as the table', () => {
		const of = items('value', 'unit', [4, 'ms'], [2, 's'], [500, 'ms']);
		const { groups } = report(of, {
			$: { groupBy: 'team', measure: 'value' },
			value: { aggregate: 'sum' }
		});
		expect(
			groups!.list
				.map((g) => [g.label, g.totals[0].value, g.totals[0].text])
				.sort()
		).toEqual([
			['a', 4, '4 ms'],
			['b', 2500, '2.5 s']
		]);
	});
});

it.each([[undefined], ['sum']])(
	'bars of groups count in one unit of time, with the column total %s',
	(aggregate) => {
		const { auiOptions } = parseAui(JSON.stringify({ value: { aggregate } }));
		const i = chartInputsOf(
			[
				{ part: 'a', value: 4, unit: 'ms' },
				{ part: 'b', value: 2, unit: 's' },
				{ part: 'b', value: 500, unit: 'ms' }
			],
			{ auiOptions, format: { locale: 'en-US', timeZone: 'UTC' } }
		);
		const m = measuresOf(i, numberColumnsOf(i)).find(
			(x) => x.column === 'value'
		)!;
		const bars = i.groups.map((r) => measureOf(i, r, m)).sort((a, b) => a - b);
		expect(bars).toEqual([4, 2500]);
		expect(bars.map((n) => measureText(i, m, n, {}))).toEqual([
			'4 ms',
			'2.5 s'
		]);
	}
);

it('the column summary has a row for each unit, its numbers brought to it', () => {
	const c = columnKey('value');
	const split = (...of: [number | null, string][]) => {
		const rows = of.map(([value, unit], key) => ({
			key,
			cells: { value, unit }
		}));
		return unitSplit(c, rows, columnType(rows, c, undefined).reads)?.map(
			(p) => [p.currency, p.rows.map((r) => r.cells.value)]
		);
	};
	expect(split([4, 'ms'], [2, 's'])).toEqual([['', [4, 2000]]]);
	expect(split([21, '°C'], [70, 'kg'], [null, '°C'])).toEqual([
		['°C', [21, null]],
		['kg', [70]]
	]);
	expect(split([4, 'Sales'], [2, 'HR'])).toBeUndefined();
});

describe('the table over units of time beside its numbers', () => {
	const FORMAT = { locale: 'en-US', timeZone: 'UTC' };
	const c = columnKey('value');
	const stateOf = (of: Item[], options: object, sort?: 'asc' | 'desc') =>
		new TableState({
			rows: () => of.map((cells, key) => ({ key, cells })),
			columns: () => Object.keys(of[0]).map(columnKey),
			options: () => (sort ? { sort: [{ by: c, dir: sort }] } : undefined),
			path: () => [],
			settings: settingsApart({
				auiOptions: parseAui(JSON.stringify(options)).auiOptions,
				format: FORMAT,
				ids: new Map()
			})
		});
	const TIMES = items(
		'value',
		'unit',
		[4, 'ms'],
		[2, 's'],
		[1, 'min'],
		[500, 'ms'],
		[null, 's']
	);
	const written = (state: TableState) =>
		state.rows.sorted.map((r) => `${r.cells.value} ${r.cells.unit}`);

	it('sorts by length, the cells as they were', () => {
		expect(written(stateOf(TIMES, {}, 'asc'))).toEqual([
			'4 ms',
			'500 ms',
			'2 s',
			'1 min',
			'null s'
		]);
		expect(written(stateOf(TIMES, {}, 'desc'))[0]).toBe('1 min');
	});

	it('sorts units that do not convert in a block each', () => {
		const of = items('value', 'unit', [30, 'kg'], [70, 'MB'], [21, 'kg']);
		expect(written(stateOf(of, {}, 'asc'))).toEqual([
			'70 MB',
			'21 kg',
			'30 kg'
		]);
	});

	it('sorts temperatures as one scale', () => {
		const of = items('value', 'unit', [30, '°C'], [70, '°F'], [20, '°C']);
		expect(written(stateOf(of, {}, 'asc'))).toEqual([
			'20 °C',
			'70 °F',
			'30 °C'
		]);
	});

	it('filters by a limit in the unit its total counts in', () => {
		const filter = { min: 500, max: 2000 };
		const state = stateOf(TIMES, { value: { filter } });
		expect(state.rows.filtered.map((r) => r.cells.value)).toEqual([2, 500]);
	});

	it('reads a limit typed with a unit, and words it with one', () => {
		const state = stateOf(TIMES, { value: { filter: { min: 1000 } } });
		expect(state.columns.readLimit(c, '2 s')).toBe(2000);
		const f = state.rows.filters.active.get(c)!;
		expect(state.rows.filters.describe(c, f)).toContain('1 s');
	});

	it('spreads them in one unit, and gives unlike ones no bars', () => {
		const spread = stateOf(TIMES, {}).rows.filters.distributionOf(c);
		expect(spread).toMatchObject({ kind: 'bins', summary: { max: 60_000 } });
		const unlike = items('value', 'unit', [30, '°C'], [70, 'kg']);
		expect(stateOf(unlike, {}).rows.mixes(c)).toBe(true);
	});
});

describe('charts of numbers with their unit beside them', () => {
	const FORMAT = { locale: 'en-US', timeZone: 'UTC' };
	const [value, load] = ['value', 'load'].map(columnKey);
	const stateOf = (of: Item[]) =>
		new TableState({
			rows: () => of.map((cells, key) => ({ key, cells })),
			columns: () => Object.keys(of[0]).map(columnKey),
			options: () => undefined,
			path: () => [],
			settings: settingsApart({
				auiOptions: {},
				format: FORMAT,
				ids: new Map()
			})
		});
	/** Gives the parts a chart draws of a column: what each is called, its numbers, and how it writes `n`. */
	const partsOf = (of: Item[], n: number) => {
		const { columns, rows } = stateOf(of);
		const reads = columns.readsOf(value);
		return chartParts(value, rows.filtered, reads, false, undefined).map(
			(p) => [
				p.currency,
				p.rows.map((r) => r.cells.value),
				figureWriter(value, p, reads, FORMAT, undefined)(n)
			]
		);
	};

	it('a histogram and an axis count times in one unit', () => {
		const of = items('value', 'unit', [4, 'ms'], [2, 's']);
		expect(partsOf(of, 1500)).toEqual([['', [4, 2000], '1.5 s']]);
	});

	it('and have a plot for each unit that does not convert', () => {
		const of = items('value', 'unit', [5, 'kg'], [7, '°C'], [3, 'tbsp']);
		expect(partsOf(of, 6)).toEqual([
			['kg', [5], '6 kg'],
			['°C', [7], '6°C'],
			['tbsp', [3], '6 tbsp']
		]);
	});

	it('dots keep the names of their rows', () => {
		const of = [
			{ value: 4, unit: 'ms', load: 1 },
			{ value: 2, unit: 's', load: 3 }
		];
		const [plot] = scattersOf(stateOf(of), value, load);
		expect(plot.points.map((p) => [p.x, p.y])).toEqual([
			[4, 1],
			[2000, 3]
		]);
		expect(plot.points[1].label).not.toContain('2000');
		expect(plot.formatX(2000)).toBe('2 s');
	});

	const chart = (...of: [string, number, string][]) => {
		const list = of.map(([part, v, unit]) => ({ part, value: v, unit }));
		return chartInputsOf(list, { auiOptions: {}, format: FORMAT });
	};
	it('box plots spread times in one unit', () => {
		const i = chart(['a', 4, 'ms'], ['a', 2, 's'], ['b', 1, 's']);
		const { groups, format } = spreadChartOf(i, numberColumnsOf(i)[0]);
		expect(groups.map((g) => [g.label, g.spread.median])).toEqual([
			['a', 1002],
			['b', 1000]
		]);
		expect(format(1000)).toBe('1 s');
	});

	it('bars split by a column add up times in one unit', () => {
		const i = chart(['a', 4, 'ms'], ['a', 2, 's'], ['b', 1, 's']);
		const m = numberColumnsOf(i)[0];
		const { stack } = barsOf(i, m, columnKey('unit'), 'bar');
		expect(stack.bars.map((b) => b.total)).toEqual([2004, 1000]);
	});

	it('groups in units that do not convert are measured one unit at a time', () => {
		const i = chart(['a', 5, '°C'], ['a', 9, 'kg'], ['b', 7, 'kg']);
		const list = numberColumnsOf(i);
		expect(list.map((m) => [m.label, m.unit])).toEqual([
			['value in °C', '°C'],
			['value in kg', 'kg']
		]);
		expect(list.map((m) => i.groups.map((r) => measureOf(i, r, m)))).toEqual([
			[5, 0],
			[9, 7]
		]);
		expect(measureText(i, list[1], 9, {})).toBe('9 kg');
		expect(spreadChartOf(i, list[0]).groups.map((g) => g.label)).toEqual(['a']);
	});

	it('the report gives a measure in the unit the options pick', () => {
		const of = items('value', 'unit', [5, '°C'], [7, 'kg'], [2, '°C']);
		const measure = { column: 'value', unit: '°C' };
		const { groups } = report(of, {
			$: { groupBy: 'team', chart: 'bar', measure }
		});
		expect(groups!.measure).toEqual(measure);
		expect(groups!.list.map((g) => [g.label, g.measure.text]).sort()).toEqual([
			['a', '5°C'],
			['b', '2°C']
		]);
	});
});

/** Lays a table out as a scatter of two columns. */
function scattersOf(state: TableState, x: ColumnKey, y: ColumnKey) {
	const { columns, rows } = state;
	return new TableChartState({
		fieldOptions: () => ({ scatter: { x, y } }),
		input: () => rows.filtered,
		rows: () => rows.filtered,
		filtered: () => rows.filtered,
		columns: () => columns.columns,
		kindOf: columns.kindOf,
		offersOf: columns.offersOf,
		labelOf: columns.labelOf,
		optionsForColumn: (c) => columns.columnOptions.get(c),
		format: () => ({ locale: 'en-US', timeZone: 'UTC' }),
		count: String,
		mixedMoney: rows.mixedMoney,
		setScatter: () => {},
		setGraph: () => {},
		isDateColumn: columns.isDateColumn,
		readsOf: columns.readsOf,
		setWeekHours: () => {}
	}).scatter;
}
