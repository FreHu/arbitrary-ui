import { describe, expect, it } from 'vitest';
import { dateFormat, spokenDuration as said } from './intl';

// Some languages put no-break spaces between a number and its unit.
const spokenDuration = (...a: Parameters<typeof said>) =>
	said(...a).replace(/\s/g, ' ');

describe('a length of time said aloud', () => {
	it('in whole minutes and seconds, as a clock shows it', () => {
		expect(spokenDuration('en', 17, false)).toBe('17 seconds');
		expect(spokenDuration('en', 92.4, false)).toBe('1 minute, 32 seconds');
		expect(spokenDuration('en', 3725, false)).toBe(
			'1 hour, 2 minutes, 5 seconds'
		);
		expect(spokenDuration('en', 0, false)).toBe('0 seconds');
		expect(spokenDuration('en', NaN, false)).toBe('');
	});
	it('a short one with its tenths, in the language’s words', () => {
		expect(spokenDuration('en', 2.54, true)).toBe('2.5 seconds');
		expect(spokenDuration('cs', 92, false)).toBe('1 minuta a 32 sekund');
		expect(spokenDuration('cs', 2.5, true)).toBe('2,5 sekundy');
	});
});

describe('dates in the Gregorian calendar', () => {
	const day = new Date(Date.UTC(2024, 2, 1));
	const year = (locale: string) =>
		dateFormat(locale, { year: 'numeric', timeZone: 'UTC' }).format(day);

	// Thai and Persian default to the Buddhist (2567) and Persian (1402) years.
	it.each(['th-TH', 'fa-IR', 'en-US', 'ja-JP'])(
		'%s reads 2024, as the data and its groups do',
		(locale) => {
			expect(year(locale)).toMatch(/2024|۲۰۲۴/);
		}
	);

	it('a locale that names its calendar gets it', () => {
		expect(year('th-TH-u-ca-buddhist')).toContain('2567');
		expect(year('ja-JP-u-ca-japanese')).not.toContain('2024');
	});
});
