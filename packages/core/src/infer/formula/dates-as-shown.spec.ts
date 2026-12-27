// Holds what a formula reads of a date to what its cell shows, however the file writes it: a function of a day
// takes it, its column says it is one, and a number that shows as a date still counts as that number.
import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '../aui';
import { DATE_NAMES, DATES_WRITTEN, NAMES } from '../columns-testing';
import { pick, random, whole, type DateWritten } from '../columns-testing';
import { EN_UTC, rowsOf } from '../infer-testing';
import { formatValue } from '../values';
import { columnKinds, tryFormula, type FormulaTrial } from './table';

type Options = Record<string, FieldOptions>;

function tried(
	items: Record<string, unknown>[],
	formula: string,
	options: Options = {}
): FormulaTrial {
	return tryFormula(
		rowsOf(items),
		Object.keys(items[0]),
		formula,
		(...path) => options[path.filter((s) => typeof s === 'string').at(-1)!],
		{ timeZone: 'UTC', today: '2024-01-10', every: true, first: items.length }
	);
}

/** Works a formula out for each item: its value, or the code it failed with. */
const given = (
	items: Record<string, unknown>[],
	formula: string,
	options?: Options
) => {
	const trial = tried(items, formula, options);
	expect(trial.error).toBeUndefined();
	const failed = new Map(trial.failures.map((f) => [f.key, f.code]));
	return trial.values.map(({ key, value }) => failed.get(key) ?? value);
};

const WRITTEN: [string, unknown, string, FieldOptions?][] = [
	['order_date', 20240105, 'day'],
	['order_date', '20240105', 'day'],
	['created_at', '1704412800', 'moment'],
	['created_at', 1704412800, 'moment'],
	['startMicros', 1704412800000000, 'moment'],
	['timeUnixNano', '1704412800000000001', 'moment'],
	['timeUnixNano', 1704412800000000001n, 'moment'],
	['when', 1704412800, 'moment', { format: 'date' }],
	['ts', 1704412800000000, 'moment', { sourceUnit: 'us' }],
	['date', '2024年1月5日', 'day'],
	['date', '/Date(1704412800000)/', 'day'],
	['date', '/Date(1704412801000)/', 'moment'],
	['month', '2024-01', 'day'],
	['week', '2024-W02', 'day'],
	['at', '2024-01-05', 'day'],
	['at', '2024-01-05T10:00:00', 'moment', { sourceZone: 'Asia/Tokyo' }]
];

describe('a date however it is written', () => {
	it.each(WRITTEN)(
		'%s: %s is a %s, in a column and in a list',
		(name, v, kind, own) => {
			const options: Options = own ? { [name]: own } : {};
			const items = [{ [name]: v }];
			expect(formatValue(name, v, {}, EN_UTC, own).kind).toBe('date');
			expect(given(items, `year(${name})`, options)).toEqual([2024]);
			expect(
				given([{ list: items }], `year(list[0].${name})`, options)
			).toEqual([2024]);
			expect(given([{ of: items[0] }], `month(of.${name})`, options)).toEqual([
				1
			]);
			expect(given(items, `kindOf(${name})`, options)).toEqual([kind]);
			expect(columnKinds(rowsOf(items), [name], (c) => options[c])).toEqual([
				{ name, kind }
			]);
		}
	);

	it('counts the days to another date', () => {
		const items = [
			{ order_date: 20240105, month: '2024-01', paid: '2024-01-07' }
		];
		expect(given(items, 'today() - order_date')).toEqual([5 * 864e5]);
		expect(given(items, 'paid - order_date')).toEqual([2 * 864e5]);
		expect(given(items, 'today() - month')).toEqual([9 * 864e5]);
		expect(given(items, "order_date > '2024-01-04'")).toEqual([true]);
		expect(given(items, "order_date == '2024-01-05'")).toEqual([true]);
		expect(given(items, 'addDays(order_date, 1)')).toEqual(['2024-01-06']);
		expect(given(items, 'order_date + 24h')).toEqual(['2024-01-06']);
		expect(given(items, 'since(order_date)')).toEqual([null]);
	});

	it('reads a time in its sourceZone inside a list too', () => {
		expect(
			given([{ list: [{ at: '2024-01-01T03:00:00' }] }], 'year(list[0].at)', {
				at: { sourceZone: 'Asia/Tokyo' }
			})
		).toEqual([2023]);
	});

	it('shows as no date where an option says what it is', () => {
		expect(
			given([{ order_date: 20240105 }], 'year(order_date)', {
				order_date: { format: 'number' }
			})
		).toEqual(['wrong_kinds']);
	});
});

describe('a number that shows as a date', () => {
	it('counts as the number the file has', () => {
		const items = [
			{
				startMicros: 1704412800000000,
				endMicros: 1704412800002500,
				order_date: 20240105
			}
		];
		expect(given(items, 'endMicros - startMicros')).toEqual([2500]);
		expect(given(items, '(endMicros - startMicros) / 1000')).toEqual([2.5]);
		expect(tried(items, 'endMicros - startMicros').kind).toBe('number');
		expect(given(items, 'floor(order_date / 10000)')).toEqual([2024]);
		expect(given(items, 'order_date % 100')).toEqual([5]);
		expect(given(items, 'order_date == 20240105')).toEqual([true]);
		expect(given(items, 'order_date >= 20240106')).toEqual([false]);
		expect(given(items, 'order_date in [20240105]')).toEqual([true]);
		expect(given(items, 'string(order_date)')).toEqual(['20240105']);
		expect(given(items, 'order_date')).toEqual([20240105]);
		expect(given(items, 'max(order_date, 20240104)')).toEqual([20240105]);
	});

	it('counts so in a list, in seconds', () => {
		const items = [
			{
				spans: [
					{ start_ts: 1704412800, end_ts: 1704412860 },
					{ start_ts: 1704412800, end_ts: 1704412830 }
				]
			}
		];
		expect(given(items, 'sum(spans.((end_ts - start_ts) / 60))')).toEqual([
			1.5
		]);
		expect(given(items, 'max(spans[].end_ts)')).toEqual([1704412860]);
	});

	it('keeps the digits a double can’t hold apart', () => {
		const items = [
			{ aUnixNano: '1704412800000000001', bUnixNano: '1704412800000000002' }
		];
		const [a, b] = Object.keys(items[0]).map((n) =>
			n.replace('UnixNano', 'TimeUnixNano')
		);
		const named = [{ [a]: items[0].aUnixNano, [b]: items[0].bUnixNano }];
		expect(given(named, `${a} == ${b}`)).toEqual([false]);
		expect(given(named, `${a} < ${b}`)).toEqual([true]);
	});
});

describe('a month alone', () => {
	const items = [{ month: '2024-03' }];
	it('stays the text it is for whatever takes text', () => {
		expect(given(items, "split(month, '-')")).toEqual([['2024', '03']]);
		expect(given(items, "month + ' total'")).toEqual(['2024-03 total']);
		expect(given(items, "month == '2024-03'")).toEqual([true]);
		expect(given(items, "month < '2024-10'")).toEqual([true]);
		expect(given(items, 'max(month)')).toEqual(['2024-03']);
		expect(given(items, 'month')).toEqual(['2024-03']);
		expect(tried(items, 'month').kind).toBe('text');
	});
	it('is its first day beside a day, as it sorts', () => {
		expect(given(items, "month >= '2024-03-01'")).toEqual([true]);
		expect(given(items, "month > '2024-02-29'")).toEqual([true]);
	});
});

describe('random columns of dates', () => {
	const KINDS = Object.keys(DATES_WRITTEN) as DateWritten[];

	it.each(KINDS)('of kind %s read as their cells show them', (kind) => {
		const r = random(KINDS.indexOf(kind) + 3);
		for (const name of [...DATE_NAMES, ...NAMES]) {
			const values = Array.from({ length: 12 }, () => DATES_WRITTEN[kind](r));
			const years = given(
				values.map((v) => ({ [name]: v })),
				`year(${name})`
			);
			const shown = values.map((v) => {
				const cell = formatValue(name, v, {}, EN_UTC, undefined);
				return cell.kind === 'date' && cell.moment
					? new Date(cell.moment.ms).getUTCFullYear()
					: cell.kind;
			});
			for (const [i, s] of shown.entries())
				if (typeof s === 'number')
					expect(years[i], `${name}: ${values[i]}`).toBe(s);
				else if (s !== 'date')
					expect(years[i], `${name}: ${values[i]}`).toBe('wrong_kinds');
		}
	});

	// What a name makes a date of still counts as it does under a name that makes nothing of it.
	it.each(['digits', 'epochMicros', 'digitsText', 'month'] as const)(
		'of kind %s keep their figures',
		(kind) => {
			const r = random(KINDS.indexOf(kind) + 11);
			const names =
				kind === 'epochMicros'
					? ['startMicros', 'endMicros']
					: ['order_date', 'due_date'];
			const items = Array.from({ length: 30 }, () => [
				DATES_WRITTEN[kind](r),
				whole(r, 1, 4) === 1 ? pick(r, [0, 5, 'n/a']) : DATES_WRITTEN[kind](r)
			]);
			for (const f of [
				'A - B',
				'A + B',
				'A * 2',
				'B / 1000',
				'(A - B) / 1000',
				'A < B',
				'A == B',
				'A >= B',
				'min(A, B)',
				'[A, B]',
				'A % 100',
				'-A',
				'round(A / 10000)',
				'A == 20240105',
				'string(A)',
				'sum([A, B])',
				'A && B'
			]) {
				const run = ([a, b]: string[]) =>
					given(
						items.map(([x, y]) => ({ [a]: x, [b]: y })),
						f.replaceAll('A', a).replaceAll('B', b)
					);
				expect(run(names), f).toEqual(run(['x', 'value']));
			}
		}
	);
});
