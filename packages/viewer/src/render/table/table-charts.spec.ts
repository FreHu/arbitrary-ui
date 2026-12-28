import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { asLabel } from '@arbitrary-ui/core/infer/keys';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { mixedCurrencyRows } from '../currency-testing';
import { rowsOf, TEST_FORMAT } from './row-testing';
import { TableChartState, type ChartsHost } from './table-charts.svelte';

const amount = columnKey('amount');
const cost = columnKey('cost');

/** Builds the host of a table showing `rows`, where `amount` and `cost` are measures. */
const hostOf = (
	rows: Row[],
	mixedMoney: boolean,
	scatter?: FieldOptions['scatter']
): ChartsHost => ({
	fieldOptions: () => (scatter ? { scatter } : undefined),
	input: () => rows,
	rows: () => rows,
	filtered: () => rows,
	columns: () => [amount, cost],
	kindOf: (c) => (c === amount || c === cost ? 'measure' : 'other'),
	offersOf: (c) => (c === amount || c === cost ? ['measure'] : []),
	labelOf: (c) => asLabel(c === cost ? 'Cost' : 'Amount'),
	optionsForColumn: () => undefined,
	count: String,
	format: () => TEST_FORMAT,
	mixedMoney: () => mixedMoney,
	setScatter: () => {},
	setGraph: () => {},
	isDateColumn: () => false,
	readsOf: () => ({}),
	setWeekHours: () => {}
});

const histOf = (rows: Row[], mixedMoney: boolean) => {
	const charts = new TableChartState(hostOf(rows, mixedMoney));
	charts.histColumn = amount;
	return charts.hist;
};

describe('TableChartState.hist', () => {
	it('draws one histogram per currency where the amounts are in several', () => {
		const hist = histOf(rowsOf(mixedCurrencyRows), true);
		expect(hist.map((h) => h.key)).toEqual(['CZK', 'EUR']);
		expect(hist.map((h) => h.title)).toEqual([
			t('table.distribution', {
				column: t('table.inCurrency', { measure: 'amount', currency: 'CZK' })
			}),
			t('table.distribution', {
				column: t('table.inCurrency', { measure: 'amount', currency: 'EUR' })
			})
		]);
		expect(hist[0].title).toContain('CZK');
	});

	it('draws one histogram, titled by the column, where the amounts share a currency', () => {
		const hist = histOf(
			rowsOf(
				mixedCurrencyRows.slice(0, 1).concat(mixedCurrencyRows.slice(2, 3))
			),
			false
		);
		expect(hist.map((h) => h.key)).toEqual(['']);
		expect(hist[0].title).toBe(t('table.distribution', { column: 'amount' }));
	});

	it('draws nothing until a column is chosen, or for a column with no numbers', () => {
		const charts = new TableChartState(hostOf(rowsOf(mixedCurrencyRows), true));
		expect(charts.hist).toEqual([]);
		expect(histOf(rowsOf([{ amount: 'n/a' }]), false)).toEqual([]);
	});
});

describe('TableChartState.scatter', () => {
	// Each order's cost is a tenth of its amount, in the order's currency.
	const orders = rowsOf(
		mixedCurrencyRows.map((r) => ({ ...r, cost: r.amount / 10 }))
	);
	const scatterOf = (mixedMoney: boolean) =>
		new TableChartState(hostOf(orders, mixedMoney, { x: amount, y: cost }))
			.scatter;

	it('draws one plot per currency where the amounts are in several', () => {
		const plots = scatterOf(true);
		expect(plots.map((p) => p.points.map((d) => d.x))).toEqual([
			[900, 30],
			[20, 50]
		]);
		expect(plots.map((p) => p.title)).toEqual(
			['CZK', 'EUR'].map((currency) =>
				t('chart.scatterTitle', {
					x: t('table.inCurrency', { measure: 'Amount', currency }),
					y: t('table.inCurrency', { measure: 'cost', currency })
				})
			)
		);
		expect(plots[1].formatX(20)).toContain('€');
	});

	it('draws one plot, titled by the columns, where the amounts share a currency', () => {
		const plots = scatterOf(false);
		expect(plots).toHaveLength(1);
		expect(plots[0].points).toHaveLength(4);
		expect(plots[0].title).toBe(
			t('chart.scatterTitle', { x: 'Amount', y: 'cost' })
		);
	});

	it('says why it has no dot, with nothing counted in its title', () => {
		const plotOf = (x: string, y: string, cells: Record<string, unknown>[]) =>
			new TableChartState({
				...hostOf(rowsOf(cells), false, { x: columnKey(x), y: columnKey(y) }),
				labelOf: (c) => asLabel(c)
			}).scatter[0];
		const cells = [{ amount: 1, cost: 'n' }];
		const up = plotOf('amount', 'cost', cells);
		expect(up.nothing).toBe(t('chart.scatterNoUp', { column: 'cost' }));
		expect(up.title).toBe(t('chart.scatterTitle', { x: 'amount', y: 'cost' }));
		expect(plotOf('cost', 'amount', cells).nothing).toBe(
			t('chart.scatterNoAcross', { column: 'cost' })
		);
		expect(plotOf('amuont', 'cost', cells).nothing).toBe(
			t('chart.scatterNoColumn', { column: 'amuont' })
		);
		expect(
			plotOf('amount', 'cost', [
				{ amount: 1, cost: null },
				{ amount: null, cost: 2 }
			]).nothing
		).toBe(t('chart.scatterNoPairs', { x: 'amount', y: 'cost' }));
	});

	it('draws nothing until two columns are chosen', () => {
		expect(new TableChartState(hostOf(orders, true)).scatter).toEqual([]);
	});
});

describe('TableChartState.weekHours', () => {
	const at = columnKey('at');
	const day = columnKey('day');
	const events = rowsOf([
		{ at: '2026-03-02T03:10:00+01:00', day: '2026-03-02' },
		{ at: '2026-03-02T03:50:00-08:00', day: '2026-03-03' },
		{ at: null, day: '2026-03-04' }
	]);
	const chartsOf = (weekHours?: string) => {
		const chosen: (string | null)[] = [];
		const charts = new TableChartState({
			...hostOf(events, false),
			fieldOptions: () =>
				weekHours ? { weekHours: columnKey(weekHours) } : undefined,
			columns: () => [at, day],
			isDateColumn: (c) => c === at || c === day,
			setWeekHours: (c) => chosen.push(c)
		});
		return { charts, chosen };
	};

	it('counts the rows by their own weekday and hour, those without a time apart', () => {
		const week = chartsOf('at').charts.weekHours!;
		// 2026-03-02 is a Monday: both at 3 a.m. on their own clocks.
		expect(week.grid[0][3]).toBe(2);
		expect(week.untimed).toBe(1);
		expect(week.title).toBe(t('chart.weekHoursTitle', { column: 'Amount' }));
	});

	it('is offered on a date column with times of day, and sets the option', () => {
		const { charts, chosen } = chartsOf();
		expect(charts.weekHours).toBeUndefined();
		expect(charts.weekHoursMenu(day)).toBeUndefined();
		const line = charts.weekHoursMenu(at)!;
		expect(line.shown).toBe(false);
		line.toggle();
		expect(chosen).toEqual(['at']);
		expect(chartsOf('at').charts.weekHoursMenu(at)!.shown).toBe(true);
	});
});

describe('TableChartState.choices', () => {
	const at = columnKey('at');
	const rows = rowsOf([
		{ amount: 10, cost: 1, at: '2026-03-02T03:10:00' },
		{ amount: 20, cost: 3, at: '2026-03-03T04:10:00' }
	]);
	const chartsOf = (scatter?: FieldOptions['scatter']) => {
		const set: unknown[] = [];
		const charts = new TableChartState({
			...hostOf(rows, false, scatter),
			columns: () => [amount, cost, at],
			labelOf: (c) =>
				asLabel({ cost: 'Cost', at: 'At' }[c as string] ?? 'Amount'),
			isDateColumn: (c) => c === at,
			setScatter: (sc) => set.push(sc)
		});
		return { charts, set };
	};
	it('opens the dots the file draws with its colors and quadrants, other ones bare', () => {
		const file = { x: amount, y: cost, quadrants: ['a', 'b', 'c', 'd'] };
		const set: unknown[] = [];
		const charts = new TableChartState({
			...hostOf(rows, false),
			columns: () => [amount, cost],
			fileScatter: () => file as FieldOptions['scatter'],
			setScatter: (sc) => set.push(sc)
		});
		charts.scatterMenu(amount)!.toggle();
		charts.scatterMenu(cost)!.toggle();
		expect(set).toEqual([file, { x: cost, y: amount }]);
	});

	const labels = (charts: TableChartState, column?: typeof amount) =>
		charts.choices(column).map((c) => [c.kind, c.label]);
	const scatterTitle = (x: string, y: string) =>
		t('chart.scatterTitle', { x, y });
	const distribution = (column: string) => t('table.distribution', { column });

	it('offers the table a scatter of its first two amounts, a histogram each, and the weekday × hour heatmap', () => {
		expect(labels(chartsOf().charts)).toEqual([
			['scatter', scatterTitle('Amount', 'cost')],
			['histogram', distribution('amount')],
			['histogram', distribution('cost')],
			['weekHours', t('chart.weekHoursTitle', { column: 'At' })]
		]);
	});

	it('names the scatter showing, and closes it when picked', () => {
		const { charts, set } = chartsOf({ x: cost, y: amount });
		const [scatter] = charts.choices();
		expect(scatter).toMatchObject({
			label: scatterTitle('Cost', 'amount'),
			shown: true
		});
		scatter.toggle();
		expect(set).toEqual([null]);
		const fresh = chartsOf();
		fresh.charts.choices()[0].toggle();
		expect(fresh.set).toEqual([{ x: amount, y: cost }]);
	});

	it("offers a column's filter the charts about it alone", () => {
		const { charts } = chartsOf();
		expect(labels(charts, amount)).toEqual([
			['scatter', scatterTitle('Amount', 'cost')],
			['scatter', scatterTitle('At', 'amount')],
			['histogram', distribution('amount')]
		]);
	});

	it('offers a date across: for the table only where it has one amount, for a column beside the rest', () => {
		const { charts } = chartsOf();
		expect(labels(charts, at)).toEqual([
			['scatter', scatterTitle('At', 'amount')],
			['scatter', scatterTitle('At', 'cost')],
			['weekHours', t('chart.weekHoursTitle', { column: 'At' })]
		]);
		const one = new TableChartState({
			...hostOf(rows, false),
			columns: () => [amount, at],
			labelOf: (c) => asLabel(c === at ? 'At' : 'Amount'),
			isDateColumn: (c) => c === at
		});
		expect(labels(one)[0]).toEqual(['scatter', scatterTitle('At', 'amount')]);
		// Shown on its date, the table's line says so.
		const over = chartsOf({ x: at, y: cost }).charts.choices()[0];
		expect(over).toMatchObject({
			label: scatterTitle('At', 'cost'),
			shown: true
		});
	});

	it('offers a comparison no chart', () => {
		expect(chartsOf().charts.choices(undefined, true)).toEqual([]);
	});
});
