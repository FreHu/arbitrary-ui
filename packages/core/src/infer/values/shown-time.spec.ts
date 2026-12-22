import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '../aui';
import { bucketLabel, periodKey } from '../shapes/buckets';
import { formatValue } from '../values';
import { shownTimes } from './shown-time';

const ZONES = ['UTC', 'Europe/Prague', 'America/New_York', 'Asia/Tokyo'];
const at = (iso: string) => Date.parse(`${iso}Z`);

/** Lists late and early times at the end of a month and of a year. */
const EDGES = [
	'2026-01-31T23:30:00',
	'2026-02-01T00:30:00',
	'2025-12-31T23:59:59',
	'2026-01-01T00:00:00'
];

const CASES: { key: string; values: unknown[]; options?: FieldOptions }[] = [
	{ key: 'at', values: EDGES },
	{ key: 'at', values: EDGES.map((s) => s.replace('T', ' ')) },
	{ key: 'at', values: EDGES.map((s) => `${s}Z`) },
	{ key: 'at', values: EDGES.map((s) => `${s}+05:30`) },
	{ key: 'at', values: EDGES.map((s) => s.slice(0, 10)) },
	{ key: 'at', values: EDGES, options: { sourceZone: 'Asia/Tokyo' } },
	{ key: 'at', values: EDGES, options: { sourceZone: 'America/New_York' } },
	{ key: 'at', values: EDGES, options: { format: 'date' } },
	{ key: 'at', values: EDGES.map((s) => at(s) / 1000) },
	{ key: 'at', values: EDGES.map(at) },
	{ key: 'at', values: EDGES.map((s) => `/Date(${at(s)})/`) },
	{ key: 'startMicros', values: EDGES.map((s) => at(s) * 1000) },
	{
		key: 'timeUnixNano',
		values: EDGES.flatMap((s) => {
			const nanos = BigInt(at(s)) * 1_000_000n;
			return [nanos, String(nanos)];
		})
	},
	{
		key: 'shipped',
		values: EDGES.map((s) => at(s) / 1000),
		options: { format: 'date' }
	},
	{
		key: 'seen',
		values: EDGES.map((s) => at(s) / 60_000),
		options: { format: 'date', sourceUnit: 'min' }
	},
	{
		key: 'date',
		values: [20260131, 20251231, 20260131233000, '20260131', '20260201003000']
	},
	{ key: 'date', values: ['2026年1月31日', '2026年1月31日 23:30'] }
];

describe('shownTimes', () => {
	it.each(CASES)(
		'counts $key, such as $values.0 ($options), on the day its cell shows',
		({ key, values, options }) => {
			for (const timeZone of ZONES) {
				const timeOf = shownTimes(key, { timeZone }, options);
				for (const v of values) {
					const cell = formatValue(
						key,
						v,
						{},
						{ locale: 'en-US', timeZone },
						{ ...options, dateFormat: 'date' }
					);
					expect(cell.kind).toBe('date');
					const time = timeOf(v);
					expect(
						time !== undefined
							&& bucketLabel(periodKey(time, 'day'), 'day', 'en-US'),
						`${String(v)} in ${timeZone}`
					).toBe(cell.text);
				}
			}
		}
	);

	it('keeps a time with no zone as written, and moves a moment to the zone shown', () => {
		for (const timeZone of ZONES) {
			const timeOf = shownTimes('at', { timeZone });
			expect(timeOf('2026-03-05T23:30:00')).toBe(at('2026-03-05T23:30:00'));
			// A month sits at its first day.
			expect(timeOf('2026-03')).toBe(at('2026-03-01T00:00:00'));
		}
		const prague = shownTimes('at', { timeZone: 'Europe/Prague' });
		expect(prague('2026-03-05T23:30:00Z')).toBe(at('2026-03-06T00:30:00'));
		expect(prague(at('2026-03-05T23:30:00') / 1000)).toBe(
			at('2026-03-06T00:30:00')
		);
	});

	it('reads no time in what is no date', () => {
		const timeOf = shownTimes('at', { timeZone: 'UTC' });
		for (const v of ['soon', '', null, undefined, true, 12, '2026-13-45'])
			expect(timeOf(v)).toBeUndefined();
	});
});

describe('a day alone', () => {
	it('shows as that day in every zone, with a time asked for too', () => {
		for (const timeZone of ZONES)
			expect(
				formatValue(
					'at',
					'2026-02-01',
					{},
					{ locale: 'en-US', timeZone },
					{ dateFormat: 'datetime' }
				).text
			).toMatch(/^Feb 1, 2026, 12:00\sAM$/);
	});
});
