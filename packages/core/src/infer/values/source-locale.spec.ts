import { describe, expect, it } from 'vitest';
import { isLocale, readSourceColumn, sourceReader } from './source-locale';

const de = sourceReader({ locale: 'de-DE' });

describe('a number in the file’s locale', () => {
	const number = (locale: string, cell: string) =>
		sourceReader({ locale }).number(cell);

	it.each([
		['de-DE', '1.234.567,80', '1234567.80'],
		['de-DE', '1.420', '1420'],
		['de-DE', '-0,5', '-0.5'],
		['de-DE', '1234,5', '1234.5'],
		['en-US', '1,234.50', '1234.50'],
		['en-US', '1.420', '1.420'],
		['cs-CZ', '1 234,50', '1234.50'],
		['cs-CZ', '1\u00a0234,50', '1234.50'],
		['fr-FR', '1\u202f234,50', '1234.50'],
		['de-CH', "1'234.50", '1234.50'],
		['de-CH', '1’234.50', '1234.50'],
		['hi-IN', '12,34,567.5', '1234567.5'],
		['es-ES', '1.420,50', '1420.50']
	])('%s reads %s', (locale, cell, digits) => {
		expect(number(locale, cell)).toBe(digits);
	});

	it.each([
		['de-DE', '1,234.50'],
		['de-DE', '9.50'],
		['de-DE', '1 234,50'],
		['en-US', '1.234,50'],
		['en-US', '9,50'],
		['cs-CZ', '1.234,50'],
		['cs-CZ', '1 23,5'],
		['de-DE', '12-34'],
		['de-DE', '1.2.3']
	])('%s leaves %s', (locale, cell) => {
		expect(number(locale, cell)).toBeUndefined();
	});

	it('goes by a column’s own decimal separator over the locale’s', () => {
		const dot = sourceReader({ locale: 'de-DE', decimal: '.' });
		expect(dot.number('1.420')).toBe('1.420');
		expect(dot.number('1,420')).toBe('1420');
		const comma = sourceReader({ decimal: ',' });
		expect(comma.number('1.420')).toBe('1420');
		expect(comma.number('1,42')).toBe('1.42');
		expect(comma.number('1.42')).toBeUndefined();
	});
});

describe('a date in the file’s locale', () => {
	it.each([
		['de-DE', '15.3.2024', '2024-03-15'],
		['de-DE', '15.03.2024 14:30', '2024-03-15T14:30'],
		['de-DE', '15. März 2024', '2024-03-15'],
		['de-DE', '1. Mai 2024', '2024-05-01'],
		['cs-CZ', '15. 3. 2024', '2024-03-15'],
		['cs-CZ', '15.03.2024', '2024-03-15'],
		['cs-CZ', '15. března 2024', '2024-03-15'],
		['en-US', '03/04/2024', '2024-03-04'],
		['en-GB', '03/04/2024', '2024-04-03'],
		['en-US', 'Mar 15, 2024', '2024-03-15'],
		['en-US', '9/12/2022 10:52:43 AM', '2022-09-12T10:52:43'],
		['en-US', '9/12/2022 12:05 PM', '2022-09-12T12:05'],
		['es-ES', '15 de marzo de 2024', '2024-03-15'],
		['hu-HU', '2024. 03. 15.', '2024-03-15'],
		['fr-FR', '15 mars 2024', '2024-03-15'],
		['ja-JP', '2024/3/15', '2024-03-15']
	])('%s reads %s', (locale, cell, iso) => {
		expect(sourceReader({ locale }).date!(cell)).toBe(iso);
	});

	it.each([
		['de-DE', '03/15/2024'],
		['de-DE', '31.02.2024'],
		['en-US', '15/03/2024'],
		['en-US', '15.03.2024'],
		['de-DE', '15 mars 2024'],
		['en-US', '9/12/2022 13:05 PM']
	])('%s leaves %s', (locale, cell) => {
		expect(sourceReader({ locale }).date!(cell)).toBeUndefined();
	});
});

describe('a column', () => {
	const read = (cells: (string | undefined)[], reader = de) =>
		readSourceColumn(cells, reader, new Set(['NULL']));

	it('reads what fits and tells the first cell that doesn’t, and how many', () => {
		expect(read(['1.420,50', '9.50', 'NULL', '3', '7.25'])).toEqual({
			values: [1420.5, '9.50', undefined, 3, '7.25'],
			changed: true,
			unread: { index: 1, text: '9.50', count: 2 }
		});
		expect(read(['15.03.2024', '03/16/2024', '2024-03-17'])).toMatchObject({
			values: ['2024-03-15', '03/16/2024', '2024-03-17'],
			unread: { index: 1, count: 1 }
		});
		expect(read(['9,5 %', '12 %', '3.5%'])).toMatchObject({
			values: ['9.5%', '12%', '3.5%'],
			unread: { text: '3.5%' }
		});
	});

	it('leaves words among numbers, untold, and a column of text', () => {
		expect(read(['1,5', '2,5', 'unknown'])).toEqual({
			values: [1.5, 2.5, 'unknown'],
			changed: true
		});
		expect(read(['see 12', '1,5', 'a note'])).toBeUndefined();
	});

	it('leaves codes and phone numbers', () => {
		expect(read(['007', '012'])).toBeUndefined();
		const cs = sourceReader({ locale: 'cs-CZ' });
		expect(read(['777 123 456', '602 111 222'], cs)).toBeUndefined();
		expect(read(['100 000', '250 000'], cs)?.values).toEqual([1e5, 2.5e5]);
	});

	it('reads yes and no in the locale’s words where both are there', () => {
		expect(read(['ja', 'Nein', undefined, 'JA'])?.values).toEqual([
			true,
			false,
			undefined,
			true
		]);
		expect(read(['WAHR', 'FALSCH'])?.values).toEqual([true, false]);
		// A language's code is no yes.
		expect(read(['ja', 'ja'])).toBeUndefined();
		expect(read(['ja', 'de', 'nein'])).toBeUndefined();
	});
});

it('knows a locale from any other text', () => {
	expect(['de-DE', 'cs', 'pt-BR'].every(isLocale)).toBe(true);
	expect(['german', '', 'de_DE', 5].some(isLocale)).toBe(false);
	// Browsers have no data for these, or another locale's.
	expect(['bs-BA', 'is-IS', 'kk-KZ', 'en-UA'].some(isLocale)).toBe(false);
});
