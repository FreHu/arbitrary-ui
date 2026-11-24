import { describe, expect, it } from 'vitest';
import { currencyOf, formatHints, hintOf } from './format-hints';

describe('hintOf', () => {
	it('reads numbers, percentages and text as Excel shows them', () => {
		expect(hintOf('0')).toEqual({ format: 'number', decimals: 0 });
		expect(hintOf('#,##0.00')).toEqual({ format: 'number', decimals: 2 });
		expect(hintOf('0%')).toEqual({
			format: 'percent',
			sourceUnit: 'fraction',
			decimals: 0
		});
		expect(hintOf('0.0%')).toMatchObject({ format: 'percent', decimals: 1 });
		expect(hintOf('@')).toEqual({ format: 'text' });
	});

	it('reads money from the currency the code shows, its negative section aside', () => {
		expect(hintOf('[$€-407] #,##0.00')).toEqual({
			format: 'money',
			currency: 'EUR',
			decimals: 2
		});
		expect(hintOf('#,##0.00 "Kč";[Red]-#,##0.00 "Kč"')).toEqual({
			format: 'money',
			currency: 'CZK',
			decimals: 2
		});
		// Excel's Accounting format: padding (`_`) and fill (`*`) around the number.
		expect(
			hintOf(
				'_-* #,##0.00 [$£-809]_-;-* #,##0.00 [$£-809]_-;_-* "-"?? [$£-809]_-;_-@_-'
			)
		).toMatchObject({ format: 'money', currency: 'GBP' });
	});

	it('reads which parts of a date show', () => {
		expect(hintOf('dd.mm.yyyy')).toEqual({ dateFormat: 'date' });
		expect(hintOf('mmmm yyyy')).toEqual({ dateFormat: 'month' });
		expect(hintOf('mmm-yy')).toEqual({ dateFormat: 'month' });
		expect(hintOf('d-mmm')).toEqual({ dateFormat: 'date' });
		expect(hintOf('yyyy-mm-dd hh:mm')).toEqual({ dateFormat: 'datetime' });
		expect(hintOf('[$-409]m/d/yy h:mm AM/PM')).toEqual({
			dateFormat: 'datetime'
		});
	});

	it('says nothing where a hint would guess: General, a time alone, fractions, scientific', () => {
		for (const code of ['General', 'h:mm', '[h]:mm:ss', '# ?/?', '0.00E+00'])
			expect(hintOf(code), code).toBeUndefined();
	});
});

describe('currencyOf', () => {
	it("names a dollar or krone by the locale beside it, and a sign it can't name as empty", () => {
		expect(currencyOf('[$$-1009]#,##0.00')).toBe('CAD');
		expect(currencyOf('[$$-409]#,##0.00')).toBe('USD');
		expect(currencyOf('"$"#,##0.00')).toBe('USD');
		expect(currencyOf('#,##0.00 [$kr-41D]')).toBe('SEK');
		expect(currencyOf('#,##0.00 [$kr-999]')).toBe('');
		expect(currencyOf('#,##0.00 [$USD]')).toBe('USD');
		expect(currencyOf('#,##0.00')).toBeUndefined();
	});
});

describe('formatHints', () => {
	it('gives each column the format most of its cells with a value have, and its heading as written', () => {
		const hints = formatHints([
			{
				name: 'Monthly totals',
				columns: ['Month', 'Revenue', 'Customer no.', 'Note'],
				records: [
					{
						Month: '2026-01-01',
						Revenue: 10,
						'Customer no.': '007',
						Note: 'x'
					},
					// An empty cell is a missing field; its format doesn't count.
					{ Month: '2026-02-01', Revenue: 12, 'Customer no.': '008' },
					{ Month: '2026-03-01', 'Customer no.': '009' }
				],
				formats: {
					Month: ['mmm yyyy', 'mmm yyyy', 'mmm yyyy'],
					Revenue: ['0.00', '[$€-407] #,##0.00', '[$€-407] #,##0.00'],
					'Customer no.': ['@', '@', '@'],
					Note: [null, '0%', '0%']
				}
			}
		]);
		expect(hints).toEqual({
			'$["Monthly totals"]': { label: 'Monthly totals' },
			'$["Monthly totals"][].Month': { dateFormat: 'month' },
			'$["Monthly totals"][].Revenue': { format: 'number', decimals: 2 },
			'$["Monthly totals"][]["Customer no."]': {
				format: 'text',
				label: 'Customer no.'
			}
		});
	});
});
