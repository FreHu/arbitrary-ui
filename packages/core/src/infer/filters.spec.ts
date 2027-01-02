import { describe, expect, it } from 'vitest';
import {
	applyFilters,
	asChecklist,
	columnValueKeys,
	emptyCounts,
	describeFilter,
	valueCounts,
	toggleValues,
	selectShown,
	splitTerms,
	isMostlyUnique,
	leaveOut,
	filterFromOption,
	optionFromFilter,
	type ColumnFilter
} from './filters';
import { parseAui, type FilterOption } from './aui';
import { loadLanguage } from '../i18n/index';
import { useLanguage } from '../i18n/language.svelte';
import { keysOf as keys, raws, rowsOf } from './infer-testing';
import type { ColumnKind, ValueText } from './table';

const rows = rowsOf([
	{
		city: 'Prague',
		amount: 120,
		at: '2026-03-01T10:00:00Z'
	},
	{
		city: 'Brno',
		amount: 80,
		at: '2026-03-15T23:30:00Z'
	},
	{
		city: 'Prague',
		amount: 15,
		at: '2026-04-02T08:00:00Z'
	},
	{
		city: null,
		amount: null,
		at: null
	}
]);

describe('column filters', () => {
	it('a checklist keeps the ticked values; empty cells are a value of their own', () => {
		const f = new Map([
			['city', { kind: 'values' as const, keep: new Set(raws('Prague', '')) }]
		]);
		expect(keys(applyFilters(rows, f))).toEqual([0, 2, 3]);
	});
	it('a range keeps numbers inside it and drops empties', () => {
		const f = new Map([['amount', { kind: 'range' as const, min: 50 }]]);
		expect(keys(applyFilters(rows, f))).toEqual([0, 1]);
	});
	it('a weekday and hour keep the moments then, on their own clock (a heatmap cell)', () => {
		// 2026-03-01 and 2026-03-15 are Sundays, 2026-04-02 a Thursday.
		const at = (f: Omit<ColumnFilter & { kind: 'dates' }, 'kind'>) =>
			keys(
				applyFilters(
					rows,
					new Map([['at', { kind: 'dates', ...f }]]),
					'Asia/Tokyo'
				)
			);
		expect(at({ weekday: 7 })).toEqual([0, 1]);
		expect(at({ weekday: 7, hour: 23 })).toEqual([1]);
		expect(at({ hour: 8 })).toEqual([2]);
		expect(at({ weekday: 7, from: '2026-03-02' })).toEqual([1]);
	});
	it('a weekday keeps dates without a time too; an hour keeps none of them', () => {
		// 2026-03-01 is a Sunday; a month alone falls on no weekday.
		const days = rowsOf([
			{ at: '2026-03-01' },
			{ at: '2026-03-02' },
			{ at: '2026-03' },
			{ at: null }
		]);
		const kept = (f: Omit<ColumnFilter & { kind: 'dates' }, 'kind'>) =>
			keys(
				applyFilters(
					days,
					new Map([['at', { kind: 'dates', ...f }]]),
					'America/New_York'
				)
			);
		expect(kept({ weekday: 7 })).toEqual([0]);
		expect(kept({ weekday: 1 })).toEqual([1]);
		expect(kept({ weekday: 7, hour: 0 })).toEqual([]);
	});
	it('a bound with a time keeps the moments to its minute, on the reader’s clock (an hour’s bar)', () => {
		const at = (from: string, to: string) =>
			keys(
				applyFilters(
					rows,
					new Map([['at', { kind: 'dates', from, to }]]),
					'Asia/Tokyo'
				)
			);
		// 08:00 UTC is 17:00 in Tokyo.
		expect(at('2026-04-02T17:00', '2026-04-02T17:59')).toEqual([2]);
		expect(at('2026-04-02T16:00', '2026-04-02T16:59')).toEqual([]);
		// A day and a time mix: the day is its whole day.
		expect(at('2026-04-02', '2026-04-02T17:00')).toEqual([2]);
		expect(
			filterFromOption({ from: '2026-04-02T17:00' }, 'date', () => [])
		).toMatchObject({ kind: 'dates', from: '2026-04-02T17:00' });
	});
	it('reads and writes a weekday and hour filter in the aui file', () => {
		const f = filterFromOption({ weekday: 1, hour: 3 }, 'date', () => []);
		expect(f).toMatchObject({ kind: 'dates', weekday: 1, hour: 3 });
		expect(optionFromFilter(f!, [])).toEqual({ weekday: 1, hour: 3 });
		// Intl spaces a range and AM with narrow spaces.
		expect(describeFilter(f!, String, String).replace(/\s/gu, ' ')).toBe(
			'Monday, 3:00 – 4:00 AM'
		);
		expect(
			describeFilter(
				{ kind: 'dates', from: '2026-03-01', weekday: 2 },
				String,
				String
			)
		).toBe('from 2026-03-01 · on Tuesday');
	});
	it('a date range compares calendar days in the display time zone', () => {
		const f = new Map([['at', { kind: 'dates' as const, from: '2026-03-16' }]]);
		expect(keys(applyFilters(rows, f, 'UTC'))).toEqual([2]);
		// 23:30 UTC on 15 March is the 16th in Prague.
		expect(keys(applyFilters(rows, f, 'Europe/Prague'))).toEqual([1, 2]);
	});
	it('a number or day left out goes; with no bounds, cells without one stay', () => {
		const amount = new Map([['amount', leaveOut(undefined, 80)]]);
		expect(keys(applyFilters(rows, amount))).toEqual([0, 2, 3]);
		const at = new Map([['at', leaveOut(undefined, '2026-03-01')]]);
		expect(keys(applyFilters(rows, at, 'UTC'))).toEqual([1, 2, 3]);
		const bounded = new Map([
			['amount', leaveOut({ kind: 'range', min: 50 }, 80)]
		]);
		expect(keys(applyFilters(rows, bounded))).toEqual([0]);
	});
	it('leaving out adds to what is left out; leaving out the one value kept drops the bounds', () => {
		const twice = leaveOut(leaveOut({ kind: 'range', max: 100 }, 15), 80);
		expect(twice).toEqual({
			kind: 'range',
			max: 100,
			except: [15, 80]
		});
		expect(
			leaveOut(
				{
					kind: 'range',
					min: 80,
					max: 80
				},
				80
			)
		).toEqual({
			kind: 'range',
			except: [80]
		});
		expect(
			leaveOut(
				{
					kind: 'dates',
					from: '2026-03-01',
					to: '2026-03-01'
				},
				'2026-03-01'
			)
		).toEqual({ kind: 'dates', except: ['2026-03-01'] });
	});
	it('a filter the options set reads as the filter it names, `except` alone by what the column holds', () => {
		const all = () => raws('Prague', 'Brno', '');
		const of = (h: FilterOption, kind: ColumnKind = 'other') =>
			filterFromOption(h, kind, all);
		expect(of(['Prague', null])).toEqual({
			kind: 'values',
			keep: new Set(raws('Prague', ''))
		});
		expect(of({ except: ['Prague'] })).toEqual({
			kind: 'values',
			keep: new Set(raws('Brno', ''))
		});
		expect(of({ except: [80] }, 'measure')).toEqual({
			kind: 'range',
			except: [80]
		});
		expect(of({ except: ['2026-03-01'] }, 'date')).toEqual({
			kind: 'dates',
			except: ['2026-03-01']
		});
		expect(of({ min: 50, except: [80] })).toEqual({
			kind: 'range',
			min: 50,
			max: undefined,
			except: [80]
		});
		expect(of({ contains: ['ag'] })).toEqual({
			kind: 'match',
			terms: ['ag'],
			exact: false
		});
		expect(of('duplicates')).toEqual({ kind: 'duplicates' });
	});
	it('a filter written as an option reads back as the same filter', () => {
		const all = raws('Prague', 'Brno', 'Vienna', '');
		const filters: [ColumnFilter, ColumnKind][] = [
			[{ kind: 'values', keep: new Set(raws('Prague')) }, 'other'],
			[{ kind: 'values', keep: new Set(raws('Prague', 'Brno', '')) }, 'other'],
			[
				{
					kind: 'range',
					min: 1,
					except: [5]
				},
				'measure'
			],
			[{ kind: 'range', except: [5] }, 'measure'],
			[
				{
					kind: 'dates',
					from: '2026-03-01',
					to: '2026-03-31'
				},
				'date'
			],
			[{ kind: 'dates', except: ['2026-03-02'] }, 'date'],
			[
				{
					kind: 'match',
					terms: ['ag'],
					exact: false
				},
				'other'
			],
			[
				{
					kind: 'match',
					terms: ['ORD-1'],
					exact: true
				},
				'other'
			],
			[{ kind: 'duplicates' }, 'other'],
			[{ kind: 'empty' }, 'measure'],
			[{ kind: 'empty', of: ['missing', 'null'] }, 'other'],
			[{ kind: 'notEmpty' }, 'date']
		];
		for (const [f, kind] of filters) {
			const h = optionFromFilter(f, all)!;
			expect(parseAui(JSON.stringify({ c: { filter: h } })).errors).toEqual([]);
			const back = filterFromOption(h, kind, () => all);
			const defined = (x: object) =>
				Object.fromEntries(
					Object.entries(x).filter(([, v]) => v !== undefined)
				);
			expect(defined(back!), JSON.stringify(f)).toEqual(defined(f));
		}
		// The shorter list: three kept of four is written as the one left out.
		expect(
			optionFromFilter(
				{ kind: 'values', keep: new Set(raws('Prague', 'Brno', '')) },
				all
			)
		).toEqual({ except: ['Vienna'] });
	});
	it('empty is no field, null or "", told apart when asked; not empty is anything else', () => {
		const phones = rowsOf([
			{ phone: '+420 777 1' },
			{},
			{ phone: null },
			{ phone: '' },
			{ phone: 0 },
			{ phone: [] }
		]);
		const by = (f: ColumnFilter) =>
			keys(applyFilters(phones, new Map([['phone', f]])));
		expect(by({ kind: 'empty' })).toEqual([1, 2, 3]);
		expect(by({ kind: 'empty', of: ['null'] })).toEqual([2]);
		expect(by({ kind: 'empty', of: ['missing', 'emptyString'] })).toEqual([
			1, 3
		]);
		// A zero and an empty list are values, as a spreadsheet's 0 isn't blank.
		expect(by({ kind: 'notEmpty' })).toEqual([0, 4, 5]);
		expect(emptyCounts(phones, 'phone')).toEqual({
			missing: 1,
			null: 1,
			emptyString: 1,
			filled: 3
		});
		const say = (f: ColumnFilter) =>
			describeFilter(f, String, String, (k) => k);
		expect(say({ kind: 'empty' })).toBe('empty');
		expect(say({ kind: 'notEmpty' })).toBe('not empty');
		expect(say({ kind: 'empty', of: ['missing', 'emptyString'] })).toBe(
			'missing or ""'
		);
	});
	it('ticking a value under an empty or not-empty filter starts from what it keeps', () => {
		const all = raws('Prague', 'Brno', '');
		expect(asChecklist({ kind: 'notEmpty' }, all)).toEqual({
			kind: 'values',
			keep: new Set(raws('Prague', 'Brno'))
		});
		expect(asChecklist({ kind: 'empty', of: ['null'] }, all)).toEqual({
			kind: 'values',
			keep: new Set(raws(''))
		});
	});
	it('every filtered column must match', () => {
		const f = new Map<string, ColumnFilter>([
			['city', { kind: 'values', keep: new Set(raws('Prague')) }],
			['amount', { kind: 'range', max: 100 }]
		]);
		expect(keys(applyFilters(rows, f))).toEqual([2]);
	});
	it('an empty checklist filters nothing: it is a step towards ticking some', () => {
		const f = new Map([
			['city', { kind: 'values' as const, keep: new Set<ValueText>() }]
		]);
		expect(keys(applyFilters(rows, f))).toEqual([0, 1, 2, 3]);
	});
	it('unticking from no filter keeps the rest; ticking all again removes it', () => {
		const all = raws('a', 'b', 'c');
		const f = toggleValues(undefined, all, raws('b'), false);
		expect(f).toEqual({ kind: 'values', keep: new Set(raws('a', 'c')) });
		expect(toggleValues(f, all, raws('b'), true)).toBeUndefined();
	});
	it('select shown keeps only the search results, or adds them to a filter', () => {
		const all = raws('ann m', 'ann k', 'bob', 'eva');
		const found = selectShown(undefined, all, raws('ann m', 'ann k'));
		expect(found).toEqual({
			kind: 'values',
			keep: new Set(raws('ann m', 'ann k'))
		});
		expect(selectShown(found, all, raws('bob'))).toEqual({
			kind: 'values',
			keep: new Set(raws('ann m', 'ann k', 'bob'))
		});
		expect(selectShown(undefined, all, all)).toBeUndefined();
	});
	it('an ID column finds terms or duplicates', () => {
		const ids = rowsOf(
			[1001, 1002, 1003, 1002, 20010, null].map((id) => ({ id }))
		);
		const find = (f: ColumnFilter) =>
			keys(applyFilters(ids, new Map([['id', f]])));
		expect(
			find({
				kind: 'match',
				terms: splitTerms('1003,\n20010'),
				exact: true
			})
		).toEqual([2, 4]);
		expect(
			find({
				kind: 'match',
				terms: ['100'],
				exact: false
			})
		).toEqual([0, 1, 2, 3]);
		expect(find({ kind: 'duplicates' })).toEqual([1, 3]);
		expect(isMostlyUnique(100_000, 100_000)).toBe(true);
		expect(isMostlyUnique(8, 2000)).toBe(false);
	});
	it('counts values, most common first', () => {
		expect(valueCounts(rows, 'city').map((v) => [v.key, v.count])).toEqual([
			['Prague', 2],
			['', 1],
			['Brno', 1]
		]);
	});
	it('lists and objects count by what their cell shows, and filter by it', () => {
		const orders = rowsOf([
			{ lines: [{ sku: 'A' }, { sku: 'B' }], customer: { name: 'Ann' } },
			{ lines: [{ sku: 'C' }, { sku: 'D' }], customer: { name: 'Bob' } },
			{ lines: [{ sku: 'E' }], customer: { name: 'Ann' } }
		]);
		expect(valueCounts(orders, 'lines').map((v) => [v.key, v.count])).toEqual([
			['2 items', 2],
			['1 item', 1]
		]);
		expect(valueCounts(orders, 'customer').map((v) => v.key)).toEqual([
			'Ann',
			'Bob'
		]);
		const f = new Map([
			['lines', { kind: 'values' as const, keep: new Set(raws('2 items')) }]
		]);
		expect(keys(applyFilters(orders, f))).toEqual([0, 1]);
	});
	it('objects have one entry per text their cells show, by the field "title" names', () => {
		const orders = rowsOf(
			['C-17', 'C-52', 'C-17'].map((id) => ({ customer: { name: 'Ann', id } }))
		);
		const list = (title?: string) =>
			valueCounts(orders, 'customer', title).map((v) => [v.key, v.count]);
		expect(list('id')).toEqual([
			['C-17', 2],
			['C-52', 1]
		]);
		expect(list()).toEqual([['Ann', 3]]);
		expect(columnValueKeys(orders, 'customer', 'id')).toEqual(['C-17', 'C-52']);
		expect(columnValueKeys(orders, 'customer')).toEqual(['Ann']);
		const kept = (key: string) =>
			keys(
				applyFilters(
					orders,
					new Map([
						['customer', { kind: 'values' as const, keep: new Set(raws(key)) }]
					]),
					undefined,
					() => ({ title: 'id' })
				)
			);
		expect(kept('C-17')).toEqual([0, 2]);
		expect(kept('Ann')).toEqual([]);
	});
	it('a list’s count in the regional format its cell shows it in', () => {
		const lists = rowsOf([{ of: Array.from({ length: 1234 }, () => ({})) }]);
		const [key] = columnValueKeys(lists, 'of', undefined, 'de');
		expect(key).toBe('1.234 items');
		expect(valueCounts(lists, 'of', undefined, 'en')[0].key).toBe(
			'1,234 items'
		);
		const f = new Map([
			['of', { kind: 'values' as const, keep: new Set([key]) }]
		]);
		expect(applyFilters(lists, f, undefined, undefined, 'de')).toHaveLength(1);
	});
	it('equally common values list in the table’s order, numbers by value', () => {
		const sizes = rowsOf([10, 9, 100].map((size) => ({ size })));
		expect(valueCounts(sizes, 'size').map((v) => v.key)).toEqual([
			'9',
			'10',
			'100'
		]);
	});
	it('describes a filter in a few words', () => {
		const n = (x: number) => String(x);
		const d = (x: string) => x;
		const one = { kind: 'values' as const, keep: new Set(raws('Prague')) };
		expect(describeFilter(one, n, d, (k) => k.toUpperCase())).toBe('PRAGUE');
		const many = {
			kind: 'values' as const,
			keep: new Set(raws('a', 'b', 'c'))
		};
		expect(describeFilter(many, n, d)).toBe('3 values');
		expect(
			describeFilter(
				{
					kind: 'range',
					min: 1,
					max: 9
				},
				n,
				d
			)
		).toBe('1 – 9');
		expect(describeFilter({ kind: 'dates', to: '2026-03-31' }, n, d)).toBe(
			'until 2026-03-31'
		);
		expect(
			describeFilter(
				{
					kind: 'range',
					min: 5,
					except: [7, 9]
				},
				n,
				d
			)
		).toBe('≥ 5 · except 7 and 9');
		expect(describeFilter({ kind: 'range', except: [1, 2, 3] }, n, d)).toBe(
			'except 3 values'
		);
		expect(
			describeFilter(
				{
					kind: 'dates',
					from: '2026-03-01',
					to: '2026-03-01'
				},
				n,
				d
			)
		).toBe('2026-03-01');
	});
	it('writes a count of values as a count, not as the column writes its limits', () => {
		// A column scaled by 100 writes a limit of 1000 as 10.
		const cents = (x: number) => String(x / 100);
		const d = (x: string) => x;
		const picked = {
			kind: 'values' as const,
			keep: new Set(raws('1', '2', '3'))
		};
		expect(describeFilter(picked, cents, d)).toBe('3 values');
		const exact = {
			kind: 'match' as const,
			terms: ['1', '2', '3'],
			exact: true
		};
		expect(describeFilter(exact, cents, d)).toBe('3 values');
	});
	// A values filter over five names, numbers and dates written as they are.
	const n = (x: number) => String(x);
	const d = (x: string) => x;
	const all = raws('Jan', 'Cleo', 'Ann', 'Bob', 'Eva');
	const keep = (...names: string[]) => ({
		kind: 'values' as const,
		keep: new Set(raws(...names))
	});
	it('names what a filter leaves out when that is the shorter list', () => {
		expect(
			describeFilter(keep('Cleo', 'Ann', 'Bob', 'Eva'), n, d, undefined, all)
		).toBe('except Jan');
		expect(
			describeFilter(keep('Ann', 'Bob', 'Eva'), n, d, undefined, all)
		).toBe('except Jan and Cleo');
		// Two kept still reads by name, whatever is left out: rows holding either.
		expect(describeFilter(keep('Ann', 'Bob'), n, d, undefined, all)).toBe(
			'Ann or Bob'
		);
		const many = raws(...Array.from({ length: 10 }, (_, i) => `v${i}`));
		expect(
			describeFilter(
				keep('v0', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6'),
				n,
				d,
				undefined,
				many
			)
		).toBe('all but 3 values');
	});
	it('joins names and terms the way the UI language does', async () => {
		const contains = {
			kind: 'match' as const,
			terms: ['ann', 'bob'],
			exact: false
		};
		expect(describeFilter(contains, n, d)).toBe('contains ann or bob');
		await loadLanguage('cs');
		useLanguage('cs');
		try {
			expect(
				describeFilter(keep('Ann', 'Bob', 'Eva'), n, d, undefined, all)
			).toBe('kromě Jan a Cleo'); // Czech keeps a one-letter word off a line's end
			expect(describeFilter(contains, n, d)).toBe('obsahuje ann nebo bob');
		} finally {
			useLanguage('en');
		}
	});
	it('counts a column’s values once per rows array', () => {
		const people = rowsOf([{ name: 'Ann' }, { name: 'Bob' }, { name: 'Ann' }]);
		expect(columnValueKeys(people, 'name')).toEqual(['Ann', 'Bob']);
		expect(columnValueKeys(people, 'name')).toBe(
			columnValueKeys(people, 'name')
		);
	});
});
