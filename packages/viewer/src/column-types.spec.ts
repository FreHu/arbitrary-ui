// Holds a column to one type, settled from all its rows and its options: what is stated replaces what is guessed, and
// a cell that contradicts it decides no figure.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { reportOf, type ReportTotal } from './report';

type Item = Record<string, unknown>;
const table = (items: Item[], options: object) =>
	reportOf(items, parseAui(JSON.stringify(options)).auiOptions, {
		locale: 'en-US',
		timeZone: 'UTC'
	})[0];
const total = (
	items: Item[],
	options: object,
	column: string
): Partial<ReportTotal> | undefined =>
	table(items, options).totals.find((t) => t.column === column);
const rows = (name: string, values: unknown[], beside: Item = {}): Item[] =>
	values.map((v, i) => ({ id: `r${i}`, [name]: v, ...beside }));

describe('the scale of a column', () => {
	const cents = rows('total_cents', [1999, 500]);
	const sum = (o: object = {}) =>
		total(cents, { total_cents: { aggregate: 'sum', ...o } }, 'total_cents');

	it('is what its name says, and `report` gives it', () => {
		expect(sum()).toMatchObject({
			value: 2499,
			text: '24.99',
			multiplier: 0.01
		});
	});
	it('is what `multiplier` states, in place of the name', () => {
		expect(sum({ multiplier: 0.01 })).toMatchObject({ text: '24.99' });
		expect(sum({ multiplier: 1 })).toMatchObject({ text: '2,499' });
		expect(sum({ multiplier: 1 })).not.toHaveProperty('multiplier');
	});
	it('follows the currency of each row, for minor units', () => {
		const charge = { object: 'charge' };
		const items = [
			{ ...charge, id: 'ch_a', amount: 1999, currency: 'usd' },
			{ ...charge, id: 'ch_b', amount: 500, currency: 'jpy' }
		];
		const sum = (of: Item[]) =>
			total(of, { amount: { aggregate: 'sum' } }, 'amount');
		expect(sum(items)).toMatchObject({
			value: { USD: 1999, JPY: 500 },
			text: '¥500 · $19.99',
			multiplier: { USD: 0.01, JPY: 1 }
		});
		expect(sum(items.map((i) => ({ ...i, currency: 'usd' })))).toMatchObject({
			multiplier: 0.01
		});
	});
});

describe('a column of dates', () => {
	const groups = (values: unknown[]) =>
		table(rows('note', values), { $: { groupBy: 'note' } }).groups;
	it('groups by period where most cells are dates, whichever come first', () => {
		const dates = ['2024-01-05', '2024-02-10', '2024-03-15', 'TBD'];
		expect(groups(dates)?.period).toBeDefined();
		expect(groups(dates.toReversed())?.period).toBeDefined();
	});
	it('groups by what is written where a date is one of many notes', () => {
		const found = groups([
			'2024-01-05',
			'call back',
			'paid',
			'call back',
			'paid'
		]);
		expect(found?.period).toBeUndefined();
		expect(found?.list.map((g) => [g.label, g.items])).toEqual([
			['call back', 2],
			['paid', 2],
			['Jan 5, 2024', 1]
		]);
	});
});

describe('a year among dates', () => {
	const films = ['1998', '2001-04-25', '2006-03-23', '1999', '2019-05-30'];
	const least = (values: unknown[]) =>
		table(rows('released', values), {
			$: { groupBy: 'released' },
			released: { aggregate: 'min' }
		});
	it.each([films, films.map((f) => (f.length === 4 ? Number(f) : f))])(
		'counts as its first day, and shows as written: %s',
		(...values) => {
			const { totals, groups, columns } = least(values);
			expect(totals[0]).toMatchObject({ text: '1998' });
			expect(totals[0]).not.toHaveProperty('leftOut');
			expect(groups?.list.map((g) => g.label)).toEqual(
				expect.arrayContaining(['1998', '1999', '2019'])
			);
			expect(columns.find((c) => c.name === 'released')?.kind).toBe('day');
		}
	);
	it('is a number where the other cells are numbers', () => {
		const visits = [1998, 150, 21000, '2001-04-25'];
		const { columns } = least(visits);
		expect(columns.find((c) => c.name === 'released')?.kind).toBe('number');
	});
});

describe('a stated format', () => {
	it('leaves out of every figure the cells that contradict it', () => {
		const latest = (values: unknown[], aggregate: string, o = {}) =>
			total(
				rows('due', values),
				{ due: { aggregate, format: 'date', ...o } },
				'due'
			);
		expect(latest(['2026-03-01', 'soon', 17], 'max')).toMatchObject({
			value: '2026-03-01',
			leftOut: 2
		});
		expect(latest(['2026-03-01', 'soon', 17], 'min')?.leftOut).toBe(2);
	});
	it('reads digits as the day they are, under a date', () => {
		const items = rows('delivered', ['2026-03-01', '2026-03-09', 20260305]);
		const o = { delivered: { format: 'date', aggregate: 'max' } };
		expect(total(items, o, 'delivered')).toMatchObject({
			text: 'Mar 9, 2026'
		});
		expect(total(items, o, 'delivered')).not.toHaveProperty('leftOut');
	});
	it('says nothing of the scale of percentages, where the name says nothing', () => {
		const options = { growth: { format: 'percent', aggregate: 'max' } };
		const [low, high] = [
			rows('growth', [0.05, 0.12]),
			rows('growth', [0.05, 0.12, 1.3])
		].map((items) =>
			table(items, { ...options, $: { groupBy: 'growth' } }).groups?.list.map(
				(g) => g.label
			)
		);
		expect(high?.slice(0, 2)).toEqual(low);
	});
	it('still finds the scale of percentages by the name', () => {
		for (const o of [{}, { format: 'percent' }])
			expect(
				total(
					rows('cpu_percent', [0.4, 3]),
					{ cpu_percent: { ...o, aggregate: 'sum' } },
					'cpu_percent'
				)?.text
			).toBe('3.4%');
	});
});

describe('a formula reads a column by its type', () => {
	const formula = (items: Item[], text: string, options: object = {}) =>
		total(
			items,
			{ ...options, $: { compute: { x: text } }, x: { aggregate: 'sum' } },
			'x'
		);

	it('told from all its rows: clocks, percentages, a value far down', () => {
		expect(
			formula(rows('length', ['45:00', '1:30:00']), 'length + 1h')?.text
		).toBe('4.3 h');
		const many = Array.from({ length: 400 }, (_, i) => (i === 390 ? 3 : 0.5));
		expect(
			formula(rows('cpu_percent', many), 'cpu_percent + cpu_percent')
		).toMatchObject({ unit: 'percent' });
	});
	it('takes a 0 among Unix times for no time, and keeps the others', () => {
		const start = 1_700_000_000;
		const items = Array.from({ length: 5 }, (_, i) => ({
			id: i,
			started_at: i === 4 ? 0 : start + i,
			finished_at: start + i + 1800
		}));
		const o = {
			$: { compute: { x: 'finished_at - started_at' } },
			x: { aggregate: 'max' },
			started_at: { aggregate: 'min' }
		};
		expect(total(items, o, 'x')).toMatchObject({ text: '30 min' });
		expect(table(items, o).formulaProblems?.[0].failed).toBe(1);
		expect(total(items, o, 'started_at')).toMatchObject({
			value: start,
			leftOut: 1
		});
	});
	it("counts Stripe's forints and krónur in hundredths, in a total and a formula", () => {
		const items = [
			{ id: 'ch_a', object: 'charge', amount: 150000, currency: 'huf' },
			{ id: 'ch_b', object: 'charge', amount: 50000, currency: 'huf' },
			{ id: 'ch_c', object: 'charge', amount: 500, currency: 'isk' },
			{ id: 'ch_d', object: 'charge', amount: 500, currency: 'jpy' }
		];
		const text = (t: Partial<ReportTotal> | undefined) =>
			t?.text?.replace(/\s+/g, ' ');
		const sum = (of: Item[]) =>
			text(total(of, { amount: { aggregate: 'sum' } }, 'amount'));
		expect(sum(items.slice(0, 2))).toBe('HUF 2,000');
		expect(sum(items)).toBe('HUF 2,000 · ISK 5 · ¥500');
		expect(text(formula(items, 'amount * 2'))).toBe(
			'HUF 4,000 · ISK 10 · ¥1,000'
		);
	});
	it('scales an amount once where its multiplier is stated', () => {
		const items = rows('amount', [1999, 500], {
			object: 'charge',
			livemode: true,
			currency: 'usd'
		});
		expect(
			formula(items, 'amount * 2', { amount: { multiplier: 0.01 } })?.text
		).toBe('$49.98');
	});
	it('keeps the currencies apart where one row states none, wherever it stands', () => {
		const items = [
			{ id: 1, amount: 20, currency: 'EUR' },
			{ id: 2, amount: 10 },
			{ id: 3, amount: 5, currency: 'USD' }
		];
		for (const order of [items, items.toReversed()])
			expect(formula(order, 'amount * 1.2')?.text).toBe('€24.00 · $6.00 · 12');
		expect(formula(items.slice(0, 2), 'amount * 1.2')?.text).toBe(
			'€24.00 · 12'
		);
	});
	it('says what kind each column holds, from all its rows', () => {
		const kinds = (items: Item[]) =>
			table(items, {}).columns.find((c) => c.name === 'amount')?.kind;
		expect(kinds(rows('amount', [1, 2], { currency: 'EUR' }))).toBe('money');
		expect(
			kinds(rows('amount', ['none yet', ...Array<number>(300).fill(1)]))
		).toBe('number');
		expect(kinds(rows('amount', [1, 'open', 'late']))).toBe('text');
		expect(kinds(rows('amount', ['2024-01-05', 'open', 'late']))).toBe('text');
		expect(
			table(rows('amount', [1, 2], { currency: 'EUR' }), {
				amount: { format: 'number' }
			}).columns.find((c) => c.name === 'amount')?.kind
		).toBe('number');
	});
});
