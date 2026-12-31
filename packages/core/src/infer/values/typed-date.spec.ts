import { dayAfter } from './written-as';
import { knownLocales } from './source-locale';
import { describe, expect, it } from 'vitest';
import { dateFormat } from '../../i18n/intl';
import { bucketLabel } from '../shapes/buckets';
import { dateOrder, readTypedDay, spelledDay, dayAsTyped } from './typed-date';

describe('typed dates', () => {
	it('knows each locale’s order', () => {
		expect(dateOrder('sk-SK')).toEqual(['day', 'month', 'year']);
		expect(dateOrder('en-US')).toEqual(['month', 'day', 'year']);
		expect(dateOrder('ja-JP')).toEqual(['year', 'month', 'day']);
	});

	it('reads the locale’s order with any separator', () => {
		for (const text of [
			'25.11.2026',
			'25. 11. 2026',
			'25/11/2026',
			'25-11-2026',
			'25 11 2026'
		])
			expect(readTypedDay(text, 'sk-SK', 2026)).toBe('2026-11-25');
		expect(readTypedDay('11/25/2026', 'en-US', 2026)).toBe('2026-11-25');
		// The same text, the other order: 25 is no month.
		expect(readTypedDay('11/25/2026', 'sk-SK', 2026)).toBeUndefined();
	});

	/** Reads each text in each locale, for a table of what it should be. */
	const reads = (locales: string[], days: [string, string | undefined][]) => {
		for (const locale of locales)
			for (const [text, day] of days)
				expect([locale, text, readTypedDay(text, locale, 2026)]).toEqual([
					locale,
					text,
					day
				]);
	};
	const YEAR_FIRST = [
		'sv-SE',
		'ja-JP',
		'zh-CN',
		'en-CA',
		'fr-CA',
		'lt-LT',
		'ko-KR',
		'hu-HU'
	];

	it('reads the day first where dots part it, in a locale that writes no dots too', () => {
		reads(
			['en-US', 'en-GB', 'de-DE', 'sk-SK'],
			[
				['7.2.24', '2024-02-07'],
				['7.2.', '2026-02-07'],
				['7.2', '2026-02-07']
			]
		);
		expect(readTypedDay('07/02/2024', 'en-US', 2026)).toBe('2024-07-02');
		expect(readTypedDay('07-02-2024', 'en-US', 2026)).toBe('2024-07-02');
	});

	it('reads the day first before a whole year, whatever the locale', () => {
		reads(
			['en-US', 'de-DE', ...YEAR_FIRST],
			[
				['07.02.2024', '2024-02-07'],
				['7. 2. 2024', '2024-02-07'],
				['07.02.2024 10:30', '2024-02-07'],
				['10:30 07.02.2024', '2024-02-07'],
				['2024.02.07', '2024-02-07'],
				// 27 is no month, as it isn't between slashes.
				['02.27.2024', undefined]
			]
		);
	});

	it('keeps month before day where a locale puts the year first', () => {
		reads(YEAR_FIRST, [
			['3. 5.', '2026-03-05'],
			['3.5', '2026-03-05'],
			['12.31', '2026-12-31'],
			['24. 3. 5.', '2024-03-05'],
			['24.2.7', '2024-02-07'],
			['2024. 3. 5.', '2024-03-05'],
			['3. 5. 10:30', '2026-03-05']
		]);
	});

	it('takes this year when none is typed, and two digits as this century', () => {
		expect(readTypedDay('3.4.', 'sk-SK', 2026)).toBe('2026-04-03');
		expect(readTypedDay('3.4.27', 'sk-SK', 2026)).toBe('2027-04-03');
		expect(readTypedDay('4/3', 'en-US', 2026)).toBe('2026-04-03');
	});

	it('reads a year written first whatever the locale', () => {
		expect(readTypedDay('2026-11-25', 'en-US', 2026)).toBe('2026-11-25');
		expect(readTypedDay('2026.11.25', 'sk-SK', 2026)).toBe('2026-11-25');
	});

	// Locales whose own calendar isn't the Gregorian one the cells show.
	const OTHER_CALENDARS = ['th-TH', 'fa-IR', 'ar-SA'];
	// The locales dates can be shown in (the viewer's settingsFormats), which core can't import, and
	// two a browser may set. Not th-TH: its short months have dots in them, which don't read yet.
	const LOCALES = [
		...knownLocales().filter((tag) => tag.includes('-')),
		'ar-EG',
		'fa-IR',
		'ar-SA'
	];
	const DAYS = ['2026-03-03', '2026-09-30', '2026-12-25', '2027-01-07'];

	it('reads back the day as a filter chip and the field itself write it, in every locale', () => {
		for (const locale of LOCALES)
			for (const day of DAYS) {
				for (const written of [
					bucketLabel(day, 'day', locale),
					spelledDay(day, locale),
					dayAsTyped(day, locale),
					dateFormat(locale, {
						dateStyle: 'long',
						timeZone: 'UTC'
					}).format(new Date(`${day}T00:00:00Z`))
				])
					expect([
						locale,
						written,
						readTypedDay(written, locale, 2026)
					]).toEqual([locale, written, day]);
			}
	});

	it('writes the year the cells show into the field, whatever calendar the locale has or names', () => {
		for (const locale of [...OTHER_CALENDARS, 'th-TH-u-ca-buddhist']) {
			const written = dayAsTyped('2026-11-25', locale);
			expect([locale, readTypedDay(written, locale, 2026)]).toEqual([
				locale,
				'2026-11-25'
			]);
		}
	});

	it('reads a day typed in Persian or Arabic digits', () => {
		reads(
			['fa-IR'],
			[
				['۲۰۲۶/۱۱/۲۵', '2026-11-25'],
				['۲۵.۱۱.۲۰۲۶', '2026-11-25'],
				['۲۵ نوامبر ۲۰۲۶', '2026-11-25']
			]
		);
		reads(
			['ar-SA', 'ar-EG'],
			[
				['٢٥/١١/٢٠٢٦', '2026-11-25'],
				['٢٥\u200f/١١\u200f/٢٠٢٦', '2026-11-25'],
				['٢٥/١١', '2026-11-25'],
				['٢٥ نوفمبر ٢٠٢٦', '2026-11-25']
			]
		);
	});

	it('reads a month written as a word, short or long, in either case', () => {
		expect(readTypedDay('3 Mar 2026', 'en-GB', 2026)).toBe('2026-03-03');
		expect(readTypedDay('3 mar 2026', 'en-US', 2026)).toBe('2026-03-03');
		expect(readTypedDay('march 3', 'en-US', 2026)).toBe('2026-03-03');
		expect(readTypedDay('3. března 2026', 'cs-CZ', 2026)).toBe('2026-03-03');
		expect(readTypedDay('3 Sep 2026', 'en-GB', 2026)).toBe('2026-09-03');
		// English beside the reader's own language: data often comes in it.
		expect(readTypedDay('3 Mar 2026', 'sk-SK', 2026)).toBe('2026-03-03');
		expect(readTypedDay('3 Foo 2026', 'en-GB', 2026)).toBeUndefined();
		// A prefix two months share names neither.
		expect(readTypedDay('3 ju 2026', 'en-GB', 2026)).toBeUndefined();
	});

	it('takes the day of a date with a time', () => {
		expect(readTypedDay('2026-03-03T10:00Z', 'sk-SK', 2026)).toBe('2026-03-03');
		expect(readTypedDay('2026-03-03 10:00:12.5+02:00', 'sk-SK', 2026)).toBe(
			'2026-03-03'
		);
		expect(readTypedDay('3. 3. 2026 10:00', 'sk-SK', 2026)).toBe('2026-03-03');
		expect(readTypedDay('Mar 3, 2026, 10:00 AM', 'en-US', 2026)).toBe(
			'2026-03-03'
		);
		expect(readTypedDay('3/3/2026, 10:00:05 PM', 'en-US', 2026)).toBe(
			'2026-03-03'
		);
	});

	it('refuses what isn’t a day', () => {
		for (const text of [
			'',
			'tomorrow',
			'31.2.2026',
			'25',
			'1.2.3.4',
			'25.11.226'
		])
			expect(readTypedDay(text, 'sk-SK', 2026)).toBeUndefined();
	});

	it('writes a day as the locale types it, and steps across months', () => {
		expect(dayAsTyped('2026-11-25', 'en-US')).toBe('11/25/2026');
		expect(readTypedDay(dayAsTyped('2026-03-04', 'sk-SK'), 'sk-SK', 2026)).toBe(
			'2026-03-04'
		);
		expect(dayAfter('2026-12-31', 1)).toBe('2027-01-01');
		expect(dayAfter('2026-03-01', -1)).toBe('2026-02-28');
	});
});
