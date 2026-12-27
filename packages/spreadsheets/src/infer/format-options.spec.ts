import { describe, expect, it } from 'vitest';
import { currencyOf, optionsFromFormats, optionsOf } from './format-options';

describe('optionsOf', () => {
	it('reads numbers, percentages and text as Excel shows them', () => {
		expect(optionsOf('0')).toEqual({
			format: 'number',
			decimals: 0,
			look: { ungrouped: 'always' }
		});
		expect(optionsOf('#,##0.00')).toEqual({ format: 'number', decimals: 2 });
		expect(optionsOf('0%')).toEqual({
			format: 'percent',
			sourceUnit: 'fraction',
			decimals: 0
		});
		expect(optionsOf('0.0%')).toMatchObject({ format: 'percent', decimals: 1 });
		expect(optionsOf('@')).toEqual({ format: 'text' });
	});

	it('reads money from the currency the code shows, its negative section aside', () => {
		expect(optionsOf('[$€-407] #,##0.00')).toEqual({
			format: 'money',
			currency: 'EUR',
			decimals: 2
		});
		expect(optionsOf('#,##0.00 "Kč";[Red]-#,##0.00 "Kč"')).toEqual({
			format: 'money',
			currency: 'CZK',
			decimals: 2
		});
		// Excel's Accounting format: padding (`_`) and fill (`*`) around the number.
		expect(
			optionsOf(
				'_-* #,##0.00 [$£-809]_-;-* #,##0.00 [$£-809]_-;_-* "-"?? [$£-809]_-;_-@_-'
			)
		).toMatchObject({ format: 'money', currency: 'GBP' });
	});

	it('reads what a code writes around a number, and the scale it shows it in', () => {
		expect(optionsOf('0.0"%"')?.look).toEqual({ after: '%' });
		expect(optionsOf('_-* #,##0.0,,"M"_-;\\-* #,##0.0,,"M"_-')?.look).toEqual({
			times: 1e-6,
			after: 'M'
		});
		expect(optionsOf('0.0\\°\\C')?.look).toMatchObject({ after: '°C' });
		expect(optionsOf('"~" #,##0')?.look).toEqual({ before: '~ ' });
		expect(optionsOf('00000')?.look).toEqual({
			ungrouped: 'always',
			digits: 5
		});
		// Padding, fill and a currency's own sign are nothing to write.
		expect(optionsOf('_(* #,##0_);_(* \\-#,##0')?.look).toBeUndefined();
		expect(optionsOf('"€ "#,##0.00')?.look).toBeUndefined();
		// A first section for small numbers only.
		expect(optionsOf('[<0.5]0;#,##0.0')).toBeUndefined();
	});

	it('reads what the sections for a negative number and a zero have otherwise', () => {
		// Parentheses, a red number and a dash for a zero are Excel's way to write what a minus and a 0 say.
		for (const code of [
			'_(* #,##0_);_(* \\(#,##0\\);_(* "-"??_)',
			'$#,##0;($#,##0)',
			'(#,##0);(#,##0)',
			'(#,##0)',
			'#,##0;[Red]#,##0',
			'-#,##0;#,##0'
		])
			expect(optionsOf(code)?.look, code).toBeUndefined();
		expect(optionsOf('0" up";0" down";"–"')?.look).toEqual({
			ungrouped: 'always',
			after: ' up',
			negative: { after: ' down' },
			zero: {}
		});
		expect(optionsOf('+0.0;-0.0')?.look).toEqual({
			before: '+',
			negative: { before: '-' },
			zero: {}
		});
		// A name's own hyphen and parentheses are no sign.
		expect(optionsOf('"INV-"0')?.look).toMatchObject({ before: 'INV-' });
		expect(optionsOf('"(net) "0')?.look).toMatchObject({ before: '(net) ' });
		expect(optionsOf('#,##0.00;-#,##0.00;0')?.look).toEqual({
			zero: { decimals: 0 }
		});
		expect(optionsOf('0.0##')).toEqual({
			format: 'number',
			decimals: 3,
			look: { least: 1 }
		});
		expect(optionsOf(';;;')?.look).toMatchObject({ hidden: true });
	});

	it('reads which parts of a date show', () => {
		expect(optionsOf('dd.mm.yyyy')).toEqual({ dateFormat: 'date' });
		expect(optionsOf('mmmm yyyy')).toEqual({ dateFormat: 'month' });
		expect(optionsOf('mmm-yy')).toEqual({ dateFormat: 'month' });
		expect(optionsOf('d-mmm')).toEqual({ dateFormat: 'date' });
		expect(optionsOf('yyyy-mm-dd hh:mm')).toEqual({ dateFormat: 'datetime' });
		expect(optionsOf('[$-409]m/d/yy h:mm AM/PM')).toEqual({
			dateFormat: 'datetime'
		});
	});

	it('says nothing where an option would guess: General, a time alone, fractions, scientific', () => {
		for (const code of ['General', 'h:mm', '# ?/?', '0.00E+00'])
			expect(optionsOf(code), code).toBeUndefined();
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

describe('optionsFromFormats', () => {
	it('gives each column the format most of its cells with a value have, and its heading as written', () => {
		const auiOptions = optionsFromFormats([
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
		expect(auiOptions).toEqual({
			'$["Monthly totals"]': {
				label: 'Monthly totals',
				// One cell in euros, in a column of numbers.
				cellLooks: {
					looks: [{ format: 'money', currency: 'EUR', decimals: 2 }],
					patterns: [{ Revenue: 0 }],
					rows: [
						[-1, 1],
						[0, 1],
						[-1, 1]
					],
					columns: {
						Month: { dateFormat: 'month' },
						Revenue: { format: 'number', decimals: 2 },
						'Customer no.': { format: 'text' }
					}
				}
			},
			'$["Monthly totals"][].Month': { dateFormat: 'month' },
			'$["Monthly totals"][].Revenue': { format: 'number', decimals: 2 },
			'$["Monthly totals"][]["Customer no."]': {
				format: 'text',
				label: 'Customer no.'
			}
		});
	});

	it('states the column order where a heading such as 2025 would move to the front', () => {
		const auiOptions = optionsFromFormats([
			{
				name: 'Revenue',
				columns: ['Region', '2025', '2026'],
				records: [{ Region: 'North', 2025: 1, 2026: 2 }],
				formats: { Region: [null], 2025: [null], 2026: [null] }
			}
		]);
		expect(auiOptions['$.Revenue']).toEqual({
			columns: ['Region', '2025', '2026']
		});
	});

	it('orders a grid by its letters and gives its columns no format', () => {
		const auiOptions = optionsFromFormats([
			{
				name: 'Form',
				columns: ['Row', 'A', 'B'],
				records: [
					{ Row: 1, B: '2025' },
					{ Row: 2, A: 'Region', B: 'H1' }
				],
				formats: {},
				grid: true
			}
		]);
		expect(auiOptions).toEqual({
			'$.Form': { columns: ['Row', 'A', 'B'] },
			// Row 1024, as Excel numbers it.
			'$.Form[].Row': {
				format: 'number',
				decimals: 0,
				look: { ungrouped: 'always' }
			}
		});
	});
});
