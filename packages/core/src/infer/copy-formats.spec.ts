import { describe, expect, it } from 'vitest';
import {
	numberFormatOf,
	toHtmlTable,
	toMarkdownTable,
	type ShownCell
} from './copy-formats';

const cell = (text: string, numeric = false): ShownCell => ({ text, numeric });
const headers = ['City', 'Amount'];
const rows = [
	[cell('Brno'), cell('1 830,91 €', true)],
	[cell('A <b> & "c"'), cell('', true)]
];

describe('an HTML table', () => {
	it('escapes what the cells hold and lines numbers up right, a column of them from its heading', () => {
		const html = toHtmlTable(headers, rows);
		expect(html).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
		expect(html).not.toContain('<b>');
		const aligns = (tag: string) =>
			[...html.matchAll(new RegExp(`<${tag} [^>]*text-align:(\\w+)`, 'g'))].map(
				(m) => m[1]
			);
		expect(aligns('th')).toEqual(['left', 'right']);
		expect(aligns('td').slice(0, 2)).toEqual(['left', 'right']);
	});

	it('gives Excel and Sheets the value under the text, inside the namespace and tag each reads it in', () => {
		const html = toHtmlTable(
			['Amount', 'Paid', 'When', 'Day'],
			[
				[
					{ text: '915,17 CZK', numeric: true, value: 915.17 },
					{ text: 'Nie', numeric: false, value: false },
					{
						text: 'pred 3 mesiacmi',
						numeric: false,
						value: {
							ms: Date.UTC(2026, 7, 26, 10),
							time: true,
							zone: 'Europe/Prague'
						}
					},
					{
						text: '26. 8. 2026',
						numeric: false,
						value: { ms: Date.UTC(2026, 7, 26), time: false, zone: 'UTC' }
					}
				]
			]
		);
		expect(html).toMatch(
			/^<html xmlns:o="[^"]+" xmlns:x="urn:schemas-microsoft-com:office:excel">/
		);
		expect(html).toContain('<google-sheets-html-origin><table');
		expect(html).toContain(
			`x:num="915.17" data-sheets-value='{"1":3,"3":915.17}'>915,17 CZK</td>`
		);
		expect(html).toContain(
			`x:bool="FALSE" data-sheets-value='{"1":4,"4":0}'>Nie</td>`
		);
		// 10:00 UTC is noon in Prague in August: the date the reader sees, on their zone's clock.
		const days =
			(Date.UTC(2026, 7, 26, 12) - Date.UTC(1899, 11, 30)) / 86_400_000;
		expect(html).toContain(
			`mso-number-format:'yyyy-mm-dd hh:mm'" x:num="${days}"`
		);
		expect(html).toContain(
			`mso-number-format:'yyyy-mm-dd'" x:num="${Math.floor(days)}"`
		);
	});

	it('keeps a line break in a cell as one', () => {
		expect(toHtmlTable(['Note'], [[cell('one\ntwo')]])).toContain('one<br>two');
	});
});

describe('a number format for a pasted cell', () => {
	it.each([
		['915,17 CZK', 915.17, 'sk', '#,##0.00 "CZK"'],
		['1 403,02 USD', 1403.02, 'sk', '#,##0.00 "USD"'],
		['244,55 €', 244.55, 'sk', '#,##0.00 "€"'],
		['$1,403.02', 1403.02, 'en-US', '"$"#,##0.00'],
		['-12.5 kg', -12.5, 'en-US', '#,##0.0 "kg"'],
		['3', 3, 'en-US', '#,##0'],
		['12345', 12345, 'en-US', '0'],
		['0,00 €', 0.000398, 'sk', '#,##0.00 "€"']
	])('shows %s as it reads', (text, value, locale, format) => {
		expect(numberFormatOf(text, value, locale)).toBe(format);
	});

	it.each([
		['25 %', 0.25],
		['1.2 MB', 1_234_567],
		['3 min', 180_000],
		['3', 7]
	])(
		'gives none where the text shows something other than the value: %s',
		(text, value) => {
			expect(numberFormatOf(text, value, 'en-US')).toBeUndefined();
		}
	);

	it('writes it for Excel in plain double quotes and for Sheets as a number format', () => {
		const html = toHtmlTable(
			['Amount'],
			[
				[
					{
						text: '915,17 CZK',
						numeric: true,
						value: 915.17,
						format: '#,##0.00 "CZK"'
					}
				]
			]
		);
		expect(html).toContain(
			`style='border:1px solid #c8c8c8;padding:4px 8px;text-align:right;vertical-align:top;mso-number-format:"#,##0.00 \\"CZK\\""'`
		);
		expect(html).toContain(
			`data-sheets-numberformat='{"1":2,"2":"#,##0.00 \\"CZK\\"","3":1}'`
		);
	});
});

describe('a Markdown table', () => {
	it('writes a GitHub table, numbers right, pipes and breaks kept inside their cell', () => {
		expect(
			toMarkdownTable(
				['Name', 'Total'],
				[
					[cell('a|b'), cell('10', true)],
					[cell('x\ny'), cell('2', true)]
				]
			)
		).toBe(
			'| Name | Total |\n| --- | ---: |\n| a\\|b | 10 |\n| x<br>y | 2 |\n'
		);
	});
});
