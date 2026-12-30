import { describe, expect, it } from 'vitest';
import { parseAui } from '../aui';
import { at, EN_UTC, keysOf, rowsOf } from '../infer-testing';
import { formatValue } from '../values';
import { t } from '../../i18n/language.svelte';
import { isoMoment, relativeTime, toDate } from './dates';
import { isDateText } from './date-text';
import { sortRows } from '../table';

const now = Date.parse('2026-10-17T12:00:00Z');
const o = { ...EN_UTC, now };

describe('relativeTime', () => {
	// The largest unit that keeps the number at least 1; months and years round toward zero.
	it.each([
		['2026-10-17T11:59:30Z', 'en-US', '30 seconds ago'],
		['2026-10-17T11:15:00Z', 'en-US', '45 minutes ago'],
		['2026-10-17T14:00:00Z', 'en-US', 'in 2 hours'],
		['2026-10-16T12:00:00Z', 'en-US', 'yesterday'],
		['2026-10-14T12:00:00Z', 'en-US', '3 days ago'],
		['2026-09-26T12:00:00Z', 'en-US', '3 weeks ago'],
		['2026-04-17T12:00:00Z', 'en-US', '6 months ago'],
		['2023-10-17T12:00:00Z', 'en-US', '3 years ago'],
		['2023-04-12T09:15:00Z', 'en-US', '3 years ago'],
		['2026-01-15T20:52:00Z', 'en-US', '9 months ago'],
		['2026-10-14T12:00:00Z', 'cs-CZ', 'před 3 dny']
	])('%s in %s → %s', (iso, locale, expected) => {
		expect(relativeTime(at(iso), now, locale)).toBe(expected);
	});
});

describe('date styles', () => {
	const ts = '2026-10-14T09:30:00Z';
	const f = (style?: string, value: unknown = ts, extra = {}) =>
		formatValue(
			'createdAt',
			value,
			undefined,
			{ ...o, ...extra },
			style ? { dateFormat: style as never } : undefined
		);
	it('auto keeps date and time; the tooltip has the raw value', () => {
		expect(f().text).toBe('Oct 14, 2026, 9:30 AM');
		expect(f().title).toBe(ts);
	});
	it('relative, with the absolute date in the tooltip', () => {
		expect(f('relative').text).toBe('3 days ago');
		expect(f('relative').title).toBe('Oct 14, 2026, 9:30 AM');
	});
	it('date, datetime, time, iso', () => {
		expect(f('date').text).toBe('Oct 14, 2026');
		expect(f('date', '2026-10-14').text).toBe('Oct 14, 2026');
		expect(f('datetime').text).toBe('Oct 14, 2026, 9:30 AM');
		expect(f('time').text).toBe('9:30 AM');
		expect(f('iso').text).toBe('2026-10-14T09:30:00.000Z');
		expect(f('iso', '2026-10-14').text).toBe('2026-10-14');
	});
	it("month shows a month's name and its year, the date in the tooltip", () => {
		expect(f('month').text).toBe('Oct 2026');
		expect(f('month', '2026-10-01').text).toBe('Oct 2026');
		expect(f('month').title).toBe(ts);
		// A timestamp's month is the one in the chosen zone.
		expect(
			f('month', '2026-10-31T23:30:00Z', { timeZone: 'Asia/Tokyo' }).text
		).toBe('Nov 2026');
	});
	it('a date-only view of a timestamp uses the chosen time zone', () => {
		expect(
			f('date', '2026-10-14T23:30:00Z', { timeZone: 'Asia/Tokyo' }).text
		).toBe('Oct 15, 2026');
	});
	it('the global relative switch applies when the column has no style', () => {
		expect(f(undefined, ts, { dates: 'relative' }).text).toBe('3 days ago');
		expect(f('date', ts, { dates: 'relative' }).text).toBe('Oct 14, 2026');
	});
	it('epoch numbers take the same styles', () => {
		expect(
			formatValue('updatedAt', now / 1000 - 7200, undefined, {
				...o,
				dates: 'relative'
			}).text
		).toBe('2 hours ago');
	});
	it('the option is validated', () => {
		expect(
			parseAui('{"createdAt": {"dateFormat": "relative"}}').auiOptions.createdAt
		).toEqual({
			dateFormat: 'relative'
		});
		expect(
			parseAui('{"createdAt": {"dateFormat": "fuzzy"}}').errors
		).toHaveLength(1);
	});
});

describe('a day the calendar lacks', () => {
	it.each([
		'2026-02-30',
		'2026-02-29',
		'2026-04-31',
		'2026-02-30T10:00',
		'2026-02-30 10:00:00',
		'2026-02-30T10:00:00Z',
		'2026-02-30T10:00:00+02:00',
		// A day written before its month, and an hour no day has.
		'2026-13-02',
		'2026-02-28T25:00:00Z'
	])('%s stays as written, and is no date', (s) => {
		const marked = {
			kind: 'plain',
			text: s,
			warning: t('value.dateImpossible')
		};
		expect(formatValue('at', s, undefined, o)).toEqual(marked);
		for (const options of [
			{ format: 'date' },
			{ sourceZone: 'Europe/Prague' }
		] as const)
			expect(formatValue('at', s, undefined, o, options)).toEqual(marked);
		expect(toDate(s)).toBe(undefined);
		expect(isoMoment(s)).toBe(undefined);
	});
	it('one in Chinese is marked too', () => {
		expect(formatValue('at', '2026年2月30日', undefined, o)).toEqual({
			kind: 'plain',
			text: '2026年2月30日',
			warning: t('value.dateImpossible')
		});
	});
	it.each([
		// A date never set, as MySQL writes it, and an ID.
		'0000-00-00',
		'1234-56-78',
		'2026年',
		'unpaid'
	])('%s is only text, with no mark', (s) => {
		expect(formatValue('at', s, undefined, o).warning).toBe(undefined);
	});
	it('as text, it has no mark', () => {
		expect(
			formatValue('at', '2026-02-30', undefined, o, { format: 'text' }).warning
		).toBe(undefined);
	});
	it.each([
		['2028-02-29', '2028-02-29T00:00:00.000Z'],
		['2026-01-31T23:59:59Z', '2026-01-31T23:59:59.000Z'],
		// The day written is real, though the moment falls on another in UTC.
		['2026-03-01T00:30:00+02:00', '2026-02-28T22:30:00.000Z'],
		// ISO 8601 writes the end of a day so.
		['2026-02-28T24:00:00Z', '2026-03-01T00:00:00.000Z']
	])('%s is one', (s, iso) => {
		expect(toDate(s)?.toISOString()).toBe(iso);
	});
});

describe("Microsoft's /Date(ms)/", () => {
	// 2023-11-14T22:13:20Z, as old ASP.NET and OData v2 (SAP Gateway, SharePoint) write it.
	const ms = '/Date(1700000000000)/';

	it('reads as the moment its milliseconds name, whatever the key', () => {
		const f = formatValue('CreatedAt', ms, undefined, o);
		expect(f.kind).toBe('date');
		expect(f.text).toBe(
			formatValue('CreatedAt', '2023-11-14T22:13:20Z', undefined, o).text
		);
		expect(formatValue('note', ms, undefined, o).kind).toBe('date');
	});
	it('the same moment with an offset, in hours and minutes (WCF) or in minutes (OData)', () => {
		const plain = formatValue('at', ms, undefined, o).text;
		for (const s of [
			'/Date(1700000000000+0100)/',
			'/Date(1700000000000+0060)/',
			'/Date(1700000000000-0500)/'
		])
			expect(formatValue('at', s, undefined, o).text).toBe(plain);
	});
	it('with the slashes escaped as written in the JSON text, copied into a CSV', () => {
		expect(
			formatValue('at', '\\/Date(1700000000000)\\/', undefined, o).text
		).toBe(formatValue('at', ms, undefined, o).text);
	});
	it("midnight UTC is a day, as OData v2 writes one: the day itself in every reader's zone", () => {
		const day = { ...o, timeZone: 'America/New_York' };
		expect(
			formatValue('DeliveryDate', '/Date(1764201600000)/', undefined, day).text
		).toBe(formatValue('DeliveryDate', '2025-11-27', undefined, day).text);
	});
	it("reaches before 1970 and .NET's DateTime.MinValue", () => {
		expect(formatValue('born', '/Date(-86400000)/', undefined, o).kind).toBe(
			'date'
		);
		expect(
			formatValue('ValidFrom', '/Date(-62135596800000)/', undefined, o).kind
		).toBe('date');
	});
	it('sorts by its moment, not by its text', () => {
		const rows = rowsOf([
			{ at: '/Date(1700000000000)/' },
			{ at: '/Date(-86400000)/' },
			{ at: '/Date(999)/' }
		]);
		expect(keysOf(sortRows(rows, 'at', 'asc', {}))).toEqual([1, 2, 0]);
		expect(toDate('/Date(1700000000000+0100)/')?.getTime()).toBe(
			1_700_000_000_000
		);
	});
	it('only that form: other text that names a date stays text', () => {
		for (const s of [
			'Date(1700000000000)',
			'/Date(abc)/',
			'/Date()/',
			'x /Date(1)/'
		])
			expect(isDateText(s)).toBe(false);
		expect(isDateText(ms)).toBe(true);
		expect(
			formatValue('at', '/Date(99999999999999999)/', undefined, o).kind
		).not.toBe('date');
	});
});

describe('epoch numbers', () => {
	it('a point-in-time word anywhere in the key makes an epoch-sized number a date', () => {
		expect(
			formatValue('startMillisUtc', 1792401300000, undefined, o).kind
		).toBe('date');
		expect(formatValue('end_millis', 1792402500000, undefined, o).kind).toBe(
			'date'
		);
		expect(formatValue('epochSeconds', 1792401300, undefined, o).kind).toBe(
			'date'
		);
	});
	it('a moment word written as two words counts as one: JMeter’s timeStamp', () => {
		for (const key of ['timeStamp', 'time_stamp', 'Time Stamp', 'deadLine'])
			expect(formatValue(key, 1551783627191, undefined, o).kind).toBe('date');
		expect(formatValue('timeStampMs', 1551783627191, undefined, o).kind).toBe(
			'date'
		);
	});
	it('spans and small numbers stay what they were', () => {
		expect(
			formatValue('meetingDurationMillis', 1200000, undefined, o).kind
		).toBe('duration');
		expect(
			formatValue('sessionTtlStart', 1792401300, undefined, o).kind
		).not.toBe('date');
		expect(formatValue('startPage', 3, undefined, o).kind).toBe('number');
	});
	it('reach back to 1973, in seconds and milliseconds alike', () => {
		const s = formatValue('birthDate', 489024000, undefined, o);
		expect(s.kind).toBe('date');
		expect(formatValue('birthDate', 489024000000, undefined, o).text).toBe(
			s.text
		);
	});
	it('an 8-digit yyyymmdd number is that day, not an epoch in 1970', () => {
		const f = formatValue('date', 20231114, undefined, o);
		expect(f.kind).toBe('date');
		expect(f.text).toContain('2023');
	});
});

describe('time zones', () => {
	it('show their offset and the time there now', () => {
		const f = formatValue('timeZone', 'Europe/Prague', undefined, o);
		expect(f).toMatchObject({
			kind: 'plain',
			text: 'Europe/Prague',
			title: 'GMT+02:00 · 2:00 PM there now'
		});
		// "GMT" or "GMT+00:00", by engine.
		expect(formatValue('tz', 'UTC', undefined, o).title).toMatch(
			/^GMT(\+00:00)? · 12:00 PM there now$/
		);
	});
	it('a name the browser does not know is just text', () => {
		expect(
			formatValue('timeZone', 'Mars/Olympus', undefined, o).title
		).toBeUndefined();
		expect(formatValue('zone', 'B', undefined, o).title).toBeUndefined();
	});
});
