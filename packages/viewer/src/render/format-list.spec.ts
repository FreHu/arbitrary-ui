// The one list of number and date formats: what each picker offers of it, and how its search finds one.
import { describe, expect, it } from 'vitest';
import {
	knownLocales,
	sourceExample
} from '@arbitrary-ui/core/infer/values/source-locale';
import {
	browserFormats,
	FORMATS,
	isWritable,
	settingsFormats
} from '../locales';
import {
	formatName,
	formatRows,
	isSameFormat,
	searchFormats
} from './format-list';

const rows = formatRows(FORMATS);
const found = (query: string) => searchFormats(rows, query).map((r) => r.tag);

describe('the formats offered', () => {
	it('are those a file can be stated in, with a country, in both pickers', () => {
		expect(FORMATS).toEqual(knownLocales().filter((t) => t.includes('-')));
		expect(FORMATS.length).toBeGreaterThan(60);
		// The settings add what only a page is written in, and leave out what the browser can't write.
		expect(settingsFormats().filter((t) => t !== 'ar-EG')).toEqual(
			FORMATS.filter(isWritable)
		);
		expect(settingsFormats()).toContain('ar-EG');
	});

	it('start with the browser’s languages, one without a country as in its main one', () => {
		expect(
			browserFormats(FORMATS, ['de-CH', 'cs', 'en', 'cs-CZ', 'xx', 'tlh'])
		).toEqual(['de-CH', 'cs-CZ', 'en-US']);
	});

	it('name the country where a language has several, sorted by name, its main country first', () => {
		const names = rows.map(formatName);
		expect(names).toContain('German (Switzerland)');
		expect(names).toContain('Czech');
		const languages = rows.map((r) => r.name);
		expect(languages).toEqual(
			languages.toSorted((a, b) => a.localeCompare(b, 'en'))
		);
		expect(
			rows.filter((r) => r.name === 'German').map((r) => r.country)
		).toEqual([
			'Germany',
			'Austria',
			'Belgium',
			'Liechtenstein',
			'Luxembourg',
			'Switzerland'
		]);
		expect(rows.find((r) => r.tag === 'de-DE')).toMatchObject({
			number: '1.420,50',
			day: '15.3.2024'
		});
	});

	it('give a file’s own example where the browser can’t write one', () => {
		const same = (s: string) => s.replace(/\s/g, ' ').replaceAll('’', "'");
		for (const r of rows)
			expect([r.tag, same(sourceExample(r.tag).number)]).toEqual([
				r.tag,
				same(r.number)
			]);
		expect(sourceExample('de-DE').day).toBe('15.03.2024');
	});

	it('take a tag however it is cased, and one nothing knows', () => {
		expect(isSameFormat('de-de', 'de-DE')).toBe(true);
		expect(isSameFormat(undefined, 'de-DE')).toBe(false);
		expect(formatRows(['sl', 'not a tag']).map((r) => r.name)).toEqual([
			'not a tag',
			'Slovenian'
		]);
	});
});

describe('the search', () => {
	it.each([
		['German', 'de-DE'],
		['deutsch', 'de-DE'],
		['Schweiz', 'de-CH'],
		['swiss', undefined],
		['german switz', 'de-CH'],
		['cestina', 'cs-CZ'],
		['ČESKO', 'cs-CZ'],
		['日本', 'ja-JP'],
		['de-ch', 'de-CH'],
		['german austria', 'de-AT']
	])('finds %s by its names, whatever the accents and the case', (q, tag) => {
		if (tag) expect(found(q)[0]).toBe(tag);
		else expect(found(q)).toEqual([]);
	});

	it('puts names that start with it first', () => {
		expect(found('sl').slice(0, 2).sort()).toEqual(['sk-SK', 'sl-SI']);
	});

	it.each([
		["1'234", ['de-CH', 'de-LI', 'it-CH'], ['de-DE', 'en-US']],
		['1’234', ['de-CH'], ['en-US']],
		['1.234', ['de-DE', 'it-IT'], ['en-US', 'cs-CZ']],
		['1,234', ['en-US', 'ja-JP'], ['de-DE']],
		['1 234,5', ['cs-CZ', 'uk-UA'], ['de-DE', 'en-US']],
		['1.234.567,89', ['de-DE'], ['en-US']],
		['1,5', ['de-DE', 'cs-CZ'], ['en-US']],
		['1.420,50', ['de-DE'], ['en-US']],
		['15/3/2024', ['en-GB', 'fr-FR'], ['en-US', 'de-DE']],
		['3/15/2024', ['en-US'], ['en-GB']],
		['15.3.2024', ['de-DE'], ['en-GB']],
		['2024-03-15', ['sv-SE', 'fr-CA'], ['en-US', 'de-DE']],
		["1'2", ['de-CH'], ['en-US']]
	])('finds the formats that write %s', (q, holds, lacks) => {
		const tags = found(q);
		for (const tag of holds) expect(tags).toContain(tag);
		for (const tag of lacks) expect(tags).not.toContain(tag);
	});

	it('finds nothing for a look no format has', () => {
		expect(found('1_234')).toEqual([]);
		expect(found("1'234/5")).toEqual([]);
	});
});
