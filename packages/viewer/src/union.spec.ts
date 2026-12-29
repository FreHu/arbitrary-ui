// Holds a formula to reading each cell as the kind that cell has: what it gives in one row is the same whether none,
// one, half, most or all of the column's other cells are of another kind. And the menus to offering what any of its
// kinds can give: the latest of a few dates among "unpaid".
import { describe, expect, it } from 'vitest';
import { detectShape } from '@arbitrary-ui/core/infer/shape';
import { aggregatesFor } from '@arbitrary-ui/core/infer/table';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { formulaTrialOf, reportOf } from './report';
import { settingsApart, TableState } from './render/table/table-state.svelte';

type Item = Record<string, unknown>;
const ROWS = 8;

/** Gives what `formula` gives in each row of `items`, as `expr` tells it: a percentage with its sign, or `failed`. */
function results(items: Item[], formula: string): string[] {
	const [trial] = formulaTrialOf(
		formula,
		items,
		{},
		{ locale: 'en-US', timeZone: 'UTC' },
		undefined,
		[],
		{ every: true }
	);
	expect(trial.error).toBeUndefined();
	return trial.values.map(({ value }) => {
		if (value === null) return 'failed';
		const unit = trial.unit === 'percent' && typeof value === 'number';
		return unit ? `${value}%` : JSON.stringify(value).replaceAll('"', '');
	});
}

/** Lists kinds of column: the formula, a cell of the kind and an odd cell, each with what the formula gives for it. */
const KINDS: {
	what: string;
	name: string;
	formula: string;
	usual: unknown;
	odd: unknown;
	/** Holds what the usual cell gives, then the odd one. */
	gives: [string, string];
	/** Holds what the odd cell gives where no other kind is there to ask. */
	alone?: string;
	beside?: Item;
}[] = [
	{
		what: 'dates, with notes',
		name: 'due',
		formula: 'due + 1d',
		usual: '2026-03-01',
		odd: 'soon',
		gives: ['2026-03-02', 'failed']
	},
	{
		what: 'dates, with bare years',
		name: 'released',
		formula: 'year(released)',
		usual: '2001-04-25',
		odd: '1998',
		gives: ['2001', '1998'],
		alone: 'failed'
	},
	{
		what: 'Unix times, with a 0',
		name: 'started_at',
		formula: 'finished_at - started_at',
		usual: 1_700_000_000,
		odd: 0,
		gives: ['1800000', 'failed'],
		beside: { finished_at: 1_700_001_800 }
	},
	{
		what: 'Unix times, with an ISO time',
		name: 'started_at',
		formula: 'finished_at - started_at',
		usual: 1_700_000_000,
		odd: '2023-11-14T22:13:20Z',
		gives: ['1800000', '1800000'],
		beside: { finished_at: 1_700_001_800 }
	},
	{
		what: 'amounts, with a text',
		name: 'amount',
		formula: 'amount * 2',
		usual: 20,
		odd: 'waived',
		gives: ['{amount:40,currency:EUR}', 'failed'],
		beside: { currency: 'EUR' }
	},
	{
		what: 'amounts, with an object',
		name: 'amount',
		formula: 'amount * 2',
		usual: 20,
		odd: { amount: 5, currency: 'USD' },
		gives: ['{amount:40,currency:EUR}', '{amount:10,currency:USD}'],
		beside: { currency: 'EUR' }
	},
	{
		what: 'cents, with an amount written out',
		name: 'total_cents',
		formula: 'total_cents * 2',
		usual: 1999,
		odd: '$5.00',
		gives: ['3998', '{amount:10,currency:$}']
	},
	{
		what: 'percentages, with a number',
		name: 'discount',
		formula: 'discount * 2',
		usual: '4%',
		odd: 1200,
		gives: ['8%', '2400']
	},
	{
		what: 'percentages, with a text',
		name: 'discount',
		formula: 'discount * 2',
		usual: '4%',
		odd: 'none',
		gives: ['8%', 'failed']
	},
	{
		what: 'durations, with a text',
		name: 'took',
		formula: 'took + 1h',
		usual: 'PT45M',
		odd: 'n/a',
		gives: ['6300000', 'failed']
	},
	{
		what: 'durations, with a number of a unit',
		name: 'durationMs',
		formula: 'durationMs + 1h',
		usual: 60_000,
		odd: 'PT45M',
		gives: ['3660000', '6300000']
	},
	{
		what: 'numbers, with a text',
		name: 'visits',
		formula: 'visits + 1',
		usual: 150,
		odd: 'unknown',
		gives: ['151', 'failed']
	},
	{
		what: 'numbers, with a date',
		name: 'visits',
		formula: 'visits + 1',
		usual: 150,
		odd: '2001-04-25',
		gives: ['151', 'failed']
	},
	{
		what: 'numbers, with a percentage',
		name: 'visits',
		formula: 'visits * 2',
		usual: 150,
		odd: '8%',
		gives: ['300', '16%']
	},
	{
		what: 'a share of a price, with a percentage',
		name: 'tax',
		formula: 'price * (1 + tax)',
		usual: 0.2,
		odd: '20%',
		gives: ['120', 'failed'],
		beside: { price: 100 }
	},
	{
		what: 'a percentage of a price, with a number',
		name: 'tax',
		formula: 'price * tax',
		usual: '20%',
		odd: 2,
		gives: ['failed', '200'],
		beside: { price: 100 }
	},
	{
		what: 'lengths, with clocks',
		name: 'length',
		formula: 'length + length',
		usual: 'PT45M',
		odd: '1:30:00',
		gives: ['5400000', '10800000']
	},
	{
		what: 'cents, with a text',
		name: 'total_cents',
		formula: 'max(total_cents, 1000)',
		usual: 1999,
		odd: 'n/a',
		gives: ['1999', 'failed']
	},
	{
		what: 'days as digits, with a day',
		name: 'due_date',
		formula: 'due_date + 1d',
		usual: 20260305,
		odd: '2026-03-01',
		gives: ['2026-03-06', '2026-03-02']
	}
];

describe.each(KINDS)('$what', ({ name, formula, usual, odd, gives, ...o }) => {
	it.each([0, 1, ROWS / 2, ROWS - 1, ROWS])('with %i odd cells', (odds) => {
		const items = Array.from({ length: ROWS }, (_, i) => ({
			id: `r${i}`,
			[name]: i < odds ? odd : usual,
			...o.beside
		}));
		const alone = odds === ROWS && o.alone;
		expect(results(items, formula)).toEqual(
			items.map((_, i) => (i < odds ? alone || gives[1] : gives[0]))
		);
	});
});

it('one odd cell in the first rows leaves a length in its column’s own unit', () => {
	const items = [
		{ began: 'soon', ended: '2026-03-05' },
		{ began: '2026-03-01', ended: '2026-03-02' },
		{ began: '2026-03-01', ended: '2026-03-03' }
	];
	const [table] = reportOf(
		items,
		{
			$: { compute: { open: 'ended - began' } },
			open: { sourceUnit: 'h', aggregate: 'sum' }
		},
		{ locale: 'en-US', timeZone: 'UTC' }
	);
	expect(table.totals[0]).toMatchObject({ value: 72, text: '3 d' });
});

/** Lists columns of texts with some amounts or dates among them: what the menus offer, and what a figure counts. */
const MOSTLY_TEXT: {
	what: string;
	value: unknown;
	text: string;
	total: 'max' | 'sum';
	offers: 'date' | 'measure';
	gives: string;
	/** Says the text is a word for no value: a figure leaves nothing out. */
	none?: true;
}[] = [
	{
		what: 'dates among "unpaid"',
		...{ value: '2024-02-05', text: 'unpaid' },
		...{ total: 'max', offers: 'date', gives: 'Feb 5, 2024' }
	},
	{
		what: 'dates in Chinese among "pending"',
		...{ value: '2024年2月5日', text: 'pending' },
		...{ total: 'max', offers: 'date', gives: 'Feb 5, 2024' }
	},
	{
		what: 'numbers among "n/a"',
		...{ value: 12.5, text: 'n/a' },
		...{ total: 'sum', offers: 'measure', gives: '12.5' },
		none: true
	},
	{
		what: 'numbers among "ask us"',
		...{ value: 12.5, text: 'ask us' },
		...{ total: 'sum', offers: 'measure', gives: '12.5' }
	},
	{
		what: 'money among "on request"',
		...{ value: { amount: 5, currency: 'EUR' }, text: 'on request' },
		...{ total: 'sum', offers: 'measure', gives: '€5.00' }
	},
	{
		what: 'percentages among "none"',
		...{ value: '8%', text: 'none' },
		...{ total: 'sum', offers: 'measure', gives: '8%' }
	},
	{
		what: 'durations among "skipped"',
		...{ value: 'PT45M', text: 'skipped' },
		...{ total: 'sum', offers: 'measure', gives: '45 min' }
	}
];

describe.each(MOSTLY_TEXT)(
	'the menus of $what',
	({ value, text, total, offers, gives, none }) => {
		const format = { locale: 'en-US', timeZone: 'UTC' };
		const items = (values: number) =>
			Array.from({ length: ROWS }, (_, i) => ({
				id: `r${i}`,
				x: i < values ? value : text
			}));
		/** Builds the table's state, its filter menu open on the column. */
		function opened(values: number) {
			const shape = detectShape(items(values));
			if (shape.kind !== 'table') throw new Error(shape.kind);
			const x = shape.columns.find((c) => c === 'x')!;
			const state = new TableState({
				rows: () => shape.rows,
				columns: () => shape.columns,
				options: () => undefined,
				path: () => [],
				settings: settingsApart({ auiOptions: {}, format, ids: new Map() })
			});
			state.rows.filters.open(x, 0, 0);
			return { x, columns: state.columns, filters: state.rows.filters };
		}

		it.each([1, 2, ROWS / 2])('offer its figures for %i of them', (values) => {
			const { x, columns, filters } = opened(values);
			expect(aggregatesFor(...columns.offersOf(x))).toContain(total);
			expect(columns.aggLabel('max', x)).toBe(
				offers === 'date' ? 'Latest' : 'Max'
			);
			expect(filters.choices).toMatchObject(
				offers === 'date'
					? { span: 'date', days: { min: '2024-02-05', max: '2024-02-05' } }
					: { span: 'measure', range: {} }
			);
		});
		it('keep the checklist and the look of texts, where most are', () => {
			const { x, columns, filters } = opened(1);
			expect(columns.kindOf(x)).toBe('other');
			expect(columns.numeric[columns.columns.indexOf(x)]).toBe(false);
			expect(filters.choices?.values).toHaveLength(2);
		});
		it('offer none without any of them', () => {
			const { x, columns, filters } = opened(0);
			expect(columns.offersOf(x)).toEqual([]);
			expect(filters.choices?.span).toBeUndefined();
		});
		it('and the figure says how many it counts', () => {
			const options: AuiOptions = { x: { aggregate: total } };
			const [table] = reportOf(items(1), options, format);
			const [figure] = table.totals;
			expect(figure.text).toBe(gives);
			expect(figure.leftOut).toBe(none ? undefined : ROWS - 1);
		});
	}
);
