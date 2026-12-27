/**
 * CSV against its specs: RFC 4180, the cases of the public test suites (csv-spectrum, csv-test-data,
 * JavaCsvComparison, which also covers what the 4180bis draft adds), and what exporters write where
 * the RFC is silent. Each case is written here in our own words; the suite it comes from is named.
 *
 * Where the product reads a case differently from a suite on purpose, the spec says so and why.
 * `it.fails` marks a gap still open: a fix makes it fail, and it becomes `it`.
 */
import { describe, expect, it } from 'vitest';
import {
	delimitedCells,
	delimitedLayout,
	parseDelimited,
	readsAsDelimitedFile,
	rowRanges
} from './csv';
import { toCsv } from '../table';
import { cols, labels } from '../infer-testing';
import { parseResponse } from '../wire';

/** Returns the cells as written, header first: the product always reads the first row as one. */
function cells(text: string): string[][] {
	const { head, body } = delimitedCells(text);
	// Copies leave out which fields were quoted (QuotedRow), which the suites don't say.
	return (head.length ? [head, ...body] : body).map((row) => [...row]);
}

const ENDINGS = [
	['LF', '\n'],
	['CRLF', '\r\n'],
	['CR', '\r']
] as const;

/** Runs `test` once per line ending, `⏎` in a case standing for it. */
const eachEnding = (
	cases: [string, string[][]][],
	name = '%s'
): [string, string, string[][]][] =>
	ENDINGS.flatMap(([ending, eol]) =>
		cases.map(
			([text, rows]) =>
				[
					`${name.replace('%s', JSON.stringify(text))} (${ending})`,
					text.replaceAll('⏎', eol),
					rows.map((r) => r.map((c) => c.replaceAll('⏎', eol)))
				] as [string, string, string[][]]
		)
	);

describe('RFC 4180 (csv-spectrum, csv-test-data)', () => {
	it.each([
		[
			'a comma inside quotes',
			'a,b\r\n1,"x, y"\r\n',
			[
				['a', 'b'],
				['1', 'x, y']
			]
		],
		[
			'a doubled quote inside quotes',
			'a,b\r\n1,"ha ""ha"" ha"\r\n',
			[
				['a', 'b'],
				['1', 'ha "ha" ha']
			]
		],
		[
			'JSON in a quoted field',
			'key,val\r\n1,"{""type"": ""Point"", ""c"": [102.0, 0.5]}"\r\n',
			[
				['key', 'val'],
				['1', '{"type": "Point", "c": [102.0, 0.5]}']
			]
		],
		[
			'quoted empty fields',
			'a,b,c\r\n1,"",""\r\n2,3,4',
			[
				['a', 'b', 'c'],
				['1', '', ''],
				['2', '3', '4']
			]
		],
		[
			'an unquoted empty field',
			'a,b,c\r\n1,,3',
			[
				['a', 'b', 'c'],
				['1', '', '3']
			]
		],
		[
			'a quoted field of spaces',
			'a,b\r\n"Field with spaces",1',
			[
				['a', 'b'],
				['Field with spaces', '1']
			]
		],
		[
			'spaces are part of a field',
			'a,b,c\r\n1, lead,trail ',
			[
				['a', 'b', 'c'],
				['1', ' lead', 'trail ']
			]
		],
		[
			'UTF-8 past ASCII',
			'a,b,c\r\n4,ʤ,😎',
			[
				['a', 'b', 'c'],
				['4', 'ʤ', '😎']
			]
		],
		[
			'no line break after the last record',
			'a,b\r\n1,2',
			[
				['a', 'b'],
				['1', '2']
			]
		],
		[
			'a line break after the last record',
			'a,b\r\n1,2\r\n',
			[
				['a', 'b'],
				['1', '2']
			]
		],
		['one column', 'a\r\n1\r\n', [['a'], ['1']]],
		[
			'LF line endings',
			'a,b\n1,2',
			[
				['a', 'b'],
				['1', '2']
			]
		]
	])('%s', (_, text, rows) => {
		expect(cells(text)).toEqual(rows);
	});

	// The suites write a line break inside quotes as \n; the RFC makes CR LF inside quotes part of the
	// field, and the product keeps what was written in the file.
	it.each([
		[
			'CRLF in a CRLF file',
			'a,b\r\n"Once upon \r\na time",5\r\n',
			'Once upon \r\na time'
		],
		['LF in a CRLF file', 'a,b\r\n"x\ny",1\r\n', 'x\ny'],
		['a lone CR', 'a,b\n"x\ry",1\n', 'x\ry'],
		[
			'several, with doubled quotes',
			'a,b\r\n1,"ha \r\n""ha"" \r\nha"\r\n',
			'ha \r\n"ha" \r\nha'
		]
	])('a line break inside quotes is kept as written: %s', (_, text, field) => {
		expect(cells(text)[1]).toContain(field);
	});

	it('a file with only a header has no rows, and shows as an empty table with its headings', () => {
		expect(cells('a,b,c')).toEqual([['a', 'b', 'c']]);
		expect(readsAsDelimitedFile('a,b,c')).toBe(true);
		expect(parseResponse('a,b,c\n', 'empty.csv')).toEqual({
			value: [],
			csv: ',',
			comments: { $: { columns: ['a', 'b', 'c'] } }
		});
	});

	it('keeps the header’s order where a heading such as 2025 would move to the front', () => {
		expect(
			parseResponse('Region,2025,2026\nNorth,1,2\n', 'years.csv').comments
		).toMatchObject({ $: { columns: ['Region', '2025', '2026'] } });
		// Headings records keep in order state nothing.
		expect(
			parseResponse('Region,Total\nNorth,1\n', 'plain.csv').comments?.$
		).toBeUndefined();
	});

	// The RFC reads a blank line as a record of one empty field; the product drops it, as FastCSV and
	// Python's csv do: a blank line in a table is never a row someone meant.
	it.each([
		['\r\n\r\n', []],
		['a\r\n\r\n', [['a']]],
		[
			'a,b\n1,2\n\n3,4\n',
			[
				['a', 'b'],
				['1', '2'],
				['3', '4']
			]
		],
		[
			'\na,b\n1,2\n',
			[
				['a', 'b'],
				['1', '2']
			]
		]
	])('blank lines are no rows: %j', (text, rows) => {
		expect(cells(text)).toEqual(rows);
	});
});

describe('invalid by RFC 4180, read leniently and named (csv-test-data)', () => {
	it('a quote never closed: the rest in one cell, the row named', () => {
		const text = 'a,b,c\r\n1,"I forgot to close this one,3';
		expect(cells(text)).toEqual([
			['a', 'b', 'c'],
			['1', 'I forgot to close this one,3']
		]);
		expect(parseDelimited(text).problems?.unclosedQuote).toEqual({
			row: 0,
			line: 2
		});
	});

	it.each([
		[
			'inside a quoted field',
			'a,b,c\r\n1,"Hey, I missed " it",3',
			'Hey, I missed " it'
		],
		[
			'inside an unquoted field',
			'a,b,c\r\n1,This "quotes" must be escaped,3',
			'This "quotes" must be escaped'
		],
		['ending an unquoted field', 'a,b\n5\'3",1\nx,2\n', '5\'3"']
	])('a quote not doubled %s stays in its cell', (_, text, field) => {
		expect(cells(text)[1]).toContain(field);
	});

	it('a row longer than the header is read and named', () => {
		const text = 'a,b,c\r\n1,2,3,4';
		expect(cells(text)).toEqual([
			['a', 'b', 'c'],
			['1', '2', '3', '4']
		]);
		expect(parseDelimited(text).problems?.longRows).toEqual([
			{ row: 0, line: 2, fields: 4 }
		]);
	});

	it('fields past the header show under columns named by their place, as spreadsheets name them', () => {
		const { names, rows } = parseDelimited('a,b,column 4\n1,2,3,4,5\n6,7\n');
		expect(names).toEqual(['a', 'b', 'column 4', 'column 4 (2)', 'column 5']);
		expect(rows).toEqual([
			{ a: 1, b: 2, 'column 4': 3, 'column 4 (2)': 4, 'column 5': 5 },
			{ a: 6, b: 7 }
		]);
	});

	it('a row shorter than the header is read, its missing fields left out', () => {
		expect(parseDelimited('a,b,c\r\n1,2\r\n3,4,5').rows[0]).toEqual({
			a: 1,
			b: 2
		});
	});

	it('a file whose rows mostly leave off empty fields at their end is a table, and nothing is out of place', () => {
		const text = 'id,name,note,tag\n1,a\n2,b,c\n3,d\n4,e,f,g\n5,h\n';
		const read = parseResponse(text, 'export.csv');
		expect(read.value).toEqual([
			{ id: 1, name: 'a' },
			{ id: 2, name: 'b', note: 'c' },
			{ id: 3, name: 'd' },
			{ id: 4, name: 'e', note: 'f', tag: 'g' },
			{ id: 5, name: 'h' }
		]);
		expect(read).not.toHaveProperty('csvProblems');
	});

	it('text after a closing quote: the row as written, named as a stray quote', () => {
		const text = 'a,b\n"x"y,1\nz,2\n';
		expect(cells(text)).toEqual([
			['a', 'b'],
			['"x"y', '1'],
			['z', '2']
		]);
		expect(parseDelimited(text).problems?.strayQuotes).toEqual([
			{ row: 0, line: 2 }
		]);
	});

	it('quotes escaped with a backslash (MySQL) are no CSV: read as written, named', () => {
		const text = 'a,b\n"say \\"hi\\"",1\n"x",2\n';
		expect(cells(text)[1]).toEqual(['"say \\"hi\\""', '1']);
		expect(parseDelimited(text).problems?.strayQuotes).toHaveLength(1);
	});
});

describe('what RFC 4180 leaves open (JavaCsvComparison)', () => {
	it.each(
		eachEnding([
			['"D"', [['D']]],
			['" D "', [[' D ']]],
			['"A",B', [['A', 'B']]],
			['A,"B"', [['A', 'B']]],
			['"""D"', [['"D']]],
			['"D"""', [['D"']]],
			['"A""B"', [['A"B']]],
			['"A⏎B"', [['A⏎B']]],
			['A⏎B', [['A'], ['B']]],
			['D⏎', [['D']]],
			['D', [['D']]],
			['A,B', [['A', 'B']]],
			[',D', [['', 'D']]],
			['A,"B', [['A', 'B']]],
			['"A,B', [['A,B']]],
			['A,B"', [['A', 'B"']]],
			['A⏎B,C', [['A'], ['B', 'C']]],
			['A,B⏎C', [['A', 'B'], ['C']]],
			[' D', [[' D']]],
			[' A , B ', [[' A ', ' B ']]],
			['D,', [['D', '']]],
			[
				'A,⏎B,C',
				[
					['A', ''],
					['B', 'C']
				]
			],
			[' "D"', [[' "D"']]],
			[' "D" ', [[' "D" ']]],
			[' "A,B" ', [[' "A', 'B" ']]],
			['⏎A⏎B⏎', [['A'], ['B']]],
			['', []]
		])
	)('%s', (_, text, rows) => {
		expect(cells(text)).toEqual(rows);
	});

	// A row of only empty or blank fields is dropped, where the suite keeps it: spreadsheets export
	// their empty rows as `,,,`.
	it.each(
		eachEnding([
			[' ', []],
			[' , ', []],
			[', ', []],
			[',', []],
			[' ,⏎A,B', [['A', 'B']]],
			[',⏎A,B', [['A', 'B']]],
			['⏎A⏎ ⏎', [['A']]]
		])
	)('a row of only blank fields is no row: %s', (_, text, rows) => {
		expect(cells(text)).toEqual(rows);
	});

	it('a space after a closing quote, followed by a delimiter or line break, is dropped', () => {
		expect(cells('a,b\n"x" ,1\n"y",2\n')).toEqual([
			['a', 'b'],
			['x', '1'],
			['y', '2']
		]);
	});

	// JavaCsvComparison expects `D ` here, the space kept: FastCSV's own reading. On purpose, the space
	// is dropped as it is before a delimiter or line break (above), so the last line reads as the others.
	it('a space after a closing quote at the end of the file is dropped too', () => {
		expect(cells('"D" ')).toEqual([['D']]);
		expect(cells('"A,B" ')).toEqual([['A,B']]);
	});

	// RFC 4180bis and FastCSV read a `#` line as a comment anywhere. On purpose, a `#` line past the
	// header is a row: in real files it starts a new table (GA4 exports, USGS water data) or is data
	// (`#FF0000`, `#1`), never a lone remark. Before the header, `#` lines are skipped, unless
	// one is as wide as the line after them: then it is the header, as `#` alone names a column.
	it.each(
		eachEnding([
			['A⏎#B,C⏎D', [['A'], ['#B', 'C'], ['D']]],
			['#A⏎#B⏎C', [['#A'], ['#B'], ['C']]],
			['#A⏎ #B⏎C', [['#A'], [' #B'], ['C']]]
		])
	)('a line starting with # past the header is a row: %s', (_, text, rows) => {
		expect(cells(text)).toEqual(rows);
	});
});

describe('what exporters write', () => {
	it.each([
		['a tab', 'a\tb\n1\t2\n', '\t'],
		['a pipe', 'a|b\n1|2\n', '|'],
		['a semicolon, with comma decimals', 'a;b\n1,5;2\n3,25;4\n', ';'],
		[
			'a comma, with semicolons in the data',
			'name,tags\nx,a;b;c\ny,d;e;f\nz,g;h;i\n',
			','
		]
	])('the delimiter is guessed: %s', (_, text, delimiter) => {
		expect(delimitedCells(text).delimiter).toBe(delimiter);
	});

	it('one column of quoted values holding commas stays one column', () => {
		expect(cells('name\n"Smith, John"\n"Doe, Jane"\n"Roe, Rick"\n')).toEqual([
			['name'],
			['Smith, John'],
			['Doe, Jane'],
			['Roe, Rick']
		]);
	});

	it.each([
		['before a plain header', '﻿a,b\n1,2\n'],
		['before a quoted header', '﻿"a","b"\n1,2\n']
	])('a byte-order mark is no part of the header: %s', (_, text) => {
		expect(cells(text)[0]).toEqual(['a', 'b']);
	});

	it('a header holding the delimiter or a line break, quoted', () => {
		expect(cells('"a,b",c\n1,2\n')[0]).toEqual(['a,b', 'c']);
		expect(cells('"first\nname",b\n1,2\n')[0]).toEqual(['first\nname', 'b']);
	});

	it('a trailing delimiter on every line names an empty column', () => {
		expect(parseDelimited('a,b,\n1,2,\n3,4,\n').names).toEqual([
			'a',
			'b',
			'column 3'
		]);
	});

	it('repeated and blank header names are numbered and named', () => {
		expect(parseDelimited('a,a,b\n1,2,3\n').names).toEqual(['a', 'a (2)', 'b']);
		expect(parseDelimited('a,,c\n1,2,3\n').names).toEqual([
			'a',
			'column 2',
			'c'
		]);
	});

	it('a formula is text as written', () => {
		expect(parseDelimited('a,b\n"=SUM(1,2)",1\n').rows[0]).toEqual({
			a: '=SUM(1,2)',
			b: 1
		});
	});

	it('quoted leading zeros stay text', () => {
		expect(parseDelimited('zip,n\n"007",1\n"010",2\n').rows[0]).toEqual({
			zip: '007',
			n: 1
		});
	});

	it.each([
		['sep=;\na;b\n1;2\n3;4\n', ';'],
		['sep=;\r\na;b\r\n1;2\r\n3;4\r\n', ';'],
		['﻿sep=;\na;b\n1;2\n3;4\n', ';'],
		['SEP=;\na;b\n1;2\n3;4\n', ';'],
		['sep=,\na,b\n1,2\n3,4\n', ','],
		['sep=\t\na\tb\n1\t2\n3\t4\n', '\t'],
		['sep=|\na|b\n1|2\n3|4\n', '|'],
		['sep=;;;\na;b\n1;2\n3;4\n', ';']
	])(
		'Excel’s sep= line names the delimiter and is no header: %j',
		(text, d) => {
			expect(delimitedCells(text).delimiter).toBe(d);
			expect(cells(text)).toEqual([
				['a', 'b'],
				['1', '2'],
				['3', '4']
			]);
		}
	);

	it('the delimiter a sep= line names wins over the one the rows suggest', () => {
		expect(cells('sep=|\na,x|b,y\n1,5|2,5\n3,5|4,5\n')).toEqual([
			['a,x', 'b,y'],
			['1,5', '2,5'],
			['3,5', '4,5']
		]);
	});

	it('a file with a sep= line reads as a table, each row found where it is written', () => {
		const text = 'sep=;\nname;qty\nfoo;1\nbar;2\n';
		expect(readsAsDelimitedFile(text)).toBe(true);
		expect(parseResponse(text, 'export.csv').value).toEqual([
			{ name: 'foo', qty: 1 },
			{ name: 'bar', qty: 2 }
		]);
		expect(
			rowRanges(text).map(({ start, end }) => text.slice(start, end))
		).toEqual(['foo;1', 'bar;2']);
	});

	it('a sep= line under the first line is a row', () => {
		expect(cells('a;b\nsep=;\n1;2\n')[1]).toEqual(['sep=', '']);
	});

	it.each(
		eachEnding([
			[
				'# exported 2024-01-01⏎a,b⏎1,2⏎3,4⏎',
				[
					['a', 'b'],
					['1', '2'],
					['3', '4']
				]
			],
			[
				'#⏎# two⏎⏎a,b⏎1,2⏎',
				[
					['a', 'b'],
					['1', '2']
				]
			],
			// As wide as the header, a `#` line is the header: `#` names the row number.
			[
				'# notes⏎#,name⏎1,a⏎',
				[
					['#', 'name'],
					['1', 'a']
				]
			],
			[
				'# a, b⏎x,y⏎1,2⏎',
				[
					['# a', ' b'],
					['x', 'y'],
					['1', '2']
				]
			],
			// Past the header, a `#` line is a row.
			[
				'# notes⏎a,b⏎#1,2⏎',
				[
					['a', 'b'],
					['#1', '2']
				]
			],
			// Nothing but comments: no header to read past them to.
			['# one⏎# two⏎', [['# one'], ['# two']]]
		])
	)('# comment lines before the header are no rows: %s', (_, text, rows) => {
		expect(cells(text)).toEqual(rows);
	});

	it('a sep= line and comment lines before the header both go', () => {
		expect(cells('sep=;\n# exported\na;b\n1,5;2\n')).toEqual([
			['a', 'b'],
			['1,5', '2']
		]);
	});

	// Made up in the shape of a Universal Analytics report export: a comment block, a blank line, the table.
	const ANALYTICS = [
		'# ----------------------------------------',
		'# www.example.com',
		'# All Traffic',
		'# 20140301-20140310',
		'# ----------------------------------------',
		'',
		'Source / Medium,Visits,% New Visits,Avg. Visit Duration',
		'google / organic,702,81.77%,00:01:02',
		'(direct) / (none),213,72.30%,00:00:46',
		'bing / organic,71,54.93%,00:00:59',
		''
	].join('\n');

	it('an analytics export with a comment block reads as a table, its rows where they are written', () => {
		expect(readsAsDelimitedFile(ANALYTICS)).toBe(true);
		const { value } = parseResponse(ANALYTICS, 'analytics.csv');
		expect(value).toHaveLength(3);
		expect((value as Record<string, unknown>[])[0]).toMatchObject({
			'Source / Medium': 'google / organic',
			Visits: 702
		});
		expect(
			rowRanges(ANALYTICS).map(({ start, end }) => ANALYTICS.slice(start, end))
		).toEqual([
			'google / organic,702,81.77%,00:01:02',
			'(direct) / (none),213,72.30%,00:00:46',
			'bing / organic,71,54.93%,00:00:59'
		]);
	});

	it('pasted text keeps a # heading: unnamed, it is no CSV comment', () => {
		expect(
			parseResponse('# Notes\nsome words, more\nother, text\n').value
		).toBe('# Notes\nsome words, more\nother, text\n');
	});

	it('a header named # is a header, not a comment', () => {
		expect(cells('#,name\n1,a\n2,b\n')).toEqual([
			['#', 'name'],
			['1', 'a'],
			['2', 'b']
		]);
	});

	it.each(
		eachEnding([
			[
				'a,b⏎1, "x,y"⏎2,z⏎',
				[
					['a', 'b'],
					['1', 'x,y'],
					['2', 'z']
				]
			],
			[
				'a,b⏎1,   "x,y"⏎',
				[
					['a', 'b'],
					['1', 'x,y']
				]
			],
			[
				'a;b;c⏎1; "x;y" ;2⏎',
				[
					['a', 'b', 'c'],
					['1', 'x;y', '2']
				]
			],
			[
				'a,b⏎1, "say ""hi"", ok"⏎',
				[
					['a', 'b'],
					['1', 'say "hi", ok']
				]
			],
			[
				'a,b⏎1, "x⏎y"⏎2,z⏎',
				[
					['a', 'b'],
					['1', 'x⏎y'],
					['2', 'z']
				]
			]
		])
	)(
		'a space after a delimiter, before an opening quote, still opens a quoted field: %s',
		(_, text, rows) => {
			expect(cells(text)).toEqual(rows);
		}
	);

	it.each([
		// Text after the closing quote: no quoted field, the field as written.
		[
			'a,b\n1, "x" y,2\n',
			[
				['a', 'b'],
				['1', ' "x" y', '2']
			]
		],
		// Never closed: the field as written, the rows after it left alone.
		[
			'a,b\n1, "x\n2,z\n3,w\n',
			[
				['a', 'b'],
				['1', ' "x'],
				['2', 'z'],
				['3', 'w']
			]
		]
	])(
		'a field after spaces that doesn’t close as quoted stays as written: %j',
		(text, rows) => {
			expect(cells(text)).toEqual(rows);
		}
	);

	it('a quoted field after spaces counts as quoted: `""` is an empty text', () => {
		const { body } = delimitedCells('a,b\n1, ""\n2,\n');
		expect(body[0].quoted).toEqual([1]);
		expect(body[1].quoted).toBeUndefined();
	});

	it('a file with no header keeps its first row, the columns numbered, and says so', () => {
		const read = parseDelimited('1,2,3\n4,5,6\n7,8,9\n');
		expect(read.rows).toHaveLength(3);
		expect(read.rows[0]).toEqual({
			'column 1': 1,
			'column 2': 2,
			'column 3': 3
		});
		expect(read.problems?.noHeader).toBe(true);
	});

	it.each([
		// The Tranco and Cisco Umbrella top-million lists: a rank and a domain.
		[
			'a ranked list',
			'1,google.com\n2,cloudflare.com\n3,microsoft.com\n',
			{ 'column 1': 1, 'column 2': 'google.com' }
		],
		// UCI's iris: measurements and a class.
		[
			'measurements and a class',
			'5.1,3.5,1.4,0.2,Iris-setosa\n4.9,3.0,1.4,0.2,Iris-setosa\n',
			{
				'column 1': 5.1,
				'column 2': 3.5,
				'column 3': 1.4,
				'column 4': 0.2,
				'column 5': 'Iris-setosa'
			}
		],
		// UCI's adult: a space after each comma.
		[
			'spaces after the commas',
			'39, State-gov, 77516\n50, Self-emp-not-inc, 83311\n',
			{ 'column 1': 39, 'column 2': ' State-gov', 'column 3': 77516 }
		],
		[
			'amounts grouped by spaces, with comma decimals',
			'Prague;1 004,40;x\nBrno;2 100,00;y\nOstrava;3 050,10;z\n',
			{ 'column 1': 'Prague', 'column 2': 1004.4, 'column 3': 'x' }
		],
		[
			'amounts grouped by commas, in quotes',
			'Prague,"1,004.40"\nBrno,"2,100.00"\nOstrava,"3,050.10"\n',
			{ 'column 1': 'Prague', 'column 2': 1004.4 }
		],
		[
			'a grouped amount first, small ones below',
			'Prague;1 004,40;x\nBrno;21,00;y\nOstrava;30,10;z\n',
			{ 'column 1': 'Prague', 'column 2': 1004.4, 'column 3': 'x' }
		]
	])('headerless as published, %s: the first row is data', (_, text, first) => {
		expect(parseDelimited(text).rows[0]).toEqual(first);
	});

	it.each([
		['a word over each column of numbers', 'id,amount\n1,12.5\n2,7\n'],
		[
			'years over amounts',
			'region,2022,2023\nNorth,1200,1350\nSouth,800,950\n'
		],
		[
			'years over grouped amounts',
			'region;2022;2023\nNorth;1 200,50;1 350,00\nSouth;1 800,00;1 950,10\n'
		],
		[
			'text alone, where nothing tells a header from data',
			'name,city\nAnn,Brno\nBob,Lleida\n'
		],
		['one row', '1,2,3\n']
	])('keeps the first row as the header: %s', (_, text) => {
		expect(parseDelimited(text).problems?.noHeader).toBeUndefined();
	});

	it('a table under details keeps its header: the details name what comes below', () => {
		const text = 'Account;CZ123\nBalance;100,00\n\n1;2\n3;4\n';
		expect(parseDelimited(text).problems?.noHeader).toBeUndefined();
	});

	it('the aui file’s header settles it either way, whatever the guess', () => {
		// Question numbers over answers on a 1–5 scale: guessed headerless, a header after all.
		const survey = '1,2,3\n4,5,2\n3,3,1\n';
		expect(parseDelimited(survey).problems?.noHeader).toBe(true);
		expect(parseDelimited(survey, { header: true }).rows[0]).toEqual({
			'1': 4,
			'2': 5,
			'3': 2
		});
		const named = 'id,amount\n1,12.5\n';
		expect(parseDelimited(named, { header: false }).rows).toEqual([
			{ 'column 1': 'id', 'column 2': 'amount' },
			{ 'column 1': '1', 'column 2': '12.5' }
		]);
		expect(delimitedLayout(survey, {}, true).header).toBeDefined();
		expect(delimitedLayout(named, {}, false).rows).toHaveLength(2);
	});

	it('finds rows and cells of a file with no header as the table shows them', () => {
		const text = '1,google.com\n2,cloudflare.com\n';
		const layout = delimitedLayout(text);
		expect(layout.header).toBeUndefined();
		expect(layout.rows.map((r) => text.slice(r.start, r.end))).toEqual([
			'1,google.com',
			'2,cloudflare.com'
		]);
		expect(layout.names).toEqual(['column 1', 'column 2']);
	});

	// data.census.gov: codes as the header, their labels in the row under it.
	const CENSUS =
		'"GEO_ID","NAME","B01003_001E","B01003_001M"\n'
		+ '"id","Geographic Area Name","Estimate!!Total","Margin of Error!!Total"\n'
		+ '"0400000US08","Colorado","5695564","*****"\n'
		+ '"0400000US18","Indiana","6691878","*****"\n'
		+ '"0400000US21","Kentucky","4468402","*****"\n'
		+ '"0400000US22","Louisiana","4659978","*****"\n'
		+ '"0400000US23","Maine","1338404","*****"\n';

	it('a row of labels under the header describes the columns and is no item', () => {
		const read = parseResponse(CENSUS, 'state_pop.csv');
		const rows = read.value as Record<string, unknown>[];
		expect(rows).toHaveLength(5);
		expect(rows[0]).toMatchObject({ NAME: 'Colorado', B01003_001E: 5695564 });
		expect(read.comments?.['$[].B01003_001E']).toMatchObject({
			description: 'Estimate!!Total'
		});
	});

	it('finds the rows under a row of labels as the table shows them', () => {
		const layout = delimitedLayout(CENSUS);
		expect(CENSUS.slice(layout.rows[0].start, layout.rows[0].end)).toMatch(
			/^"0400000US08"/
		);
		expect(layout.rows).toHaveLength(5);
	});

	const five = '1,2\n2,3\n3,4\n4,5\n5,6\n';
	it.each([
		['a number in the column of numbers', `id,amount\nx,12.5\n${five}`],
		['a missing value in the column of numbers', `id,amount\nx,NA\n${five}`],
		[
			'an empty cell',
			`id,amount,note\nx,y,\n1,2,a\n2,3,b\n3,4,c\n4,5,d\n5,6,e\n`
		],
		[
			'a cell written again below',
			`id,amount\n1x,y\n1x,2\n2,3\n3,4\n4,5\n5,6\n`
		],
		[
			'text alone',
			'name,city\nid,place\nAnn,Brno\nBob,Lleida\nCara,Kyiv\nDan,Rome\nEva,Oslo\n'
		],
		['too few rows to tell', 'id,amount\nkey,value\n1,12.5\n2,7\n'],
		// A SQL tool's export: a line of dashes under the header.
		['a line of dashes', `id,amount\n-----,-----\n${five}`]
	])('keeps the row under the header an item: %s', (_, text) => {
		expect(parseDelimited(text).descriptions).toBeUndefined();
	});
});

describe('missing values', () => {
	const NUMBERS = (cell: string) =>
		`id,amount,day\n1,12.5,2024-03-01\n2,${cell},${cell}\n3,7,2024-03-03\n`;

	it('an empty cell is missing, and the column still reads', () => {
		expect(parseDelimited(NUMBERS('')).rows).toEqual([
			{ id: 1, amount: 12.5, day: '2024-03-01' },
			{ id: 2 },
			{ id: 3, amount: 7, day: '2024-03-03' }
		]);
	});

	it.each(['NULL', '\\N', 'NA', 'N/A', '#N/A'])(
		'%s among numbers or ISO dates is missing, and the column still reads',
		(word) => {
			const { rows } = parseDelimited(NUMBERS(word));
			expect(rows[0].amount).toBe(12.5);
			expect(rows[1]).toEqual({ id: 2 });
		}
	);

	it('an Excel error is a value, the column text beside it', () => {
		expect(parseDelimited(NUMBERS('#NULL!')).rows[1]).toMatchObject({
			id: 2,
			amount: '#NULL!'
		});
	});

	it('among dates written as digits, and true and false', () => {
		expect(
			parseDelimited('d,ok\n15.03.2024,true\nNULL,NULL\n16.03.2024,false\n')
				.rows
		).toEqual([
			{ d: '2024-03-15', ok: true },
			{},
			{ d: '2024-03-16', ok: false }
		]);
	});

	it('a column of nothing but NA stays text: it may be Namibia', () => {
		expect(parseDelimited('country,n\nNA,1\nNA,2\n').rows[0]).toEqual({
			country: 'NA',
			n: 1
		});
	});

	it('text quoted and the word bare, as R writes them: the bare word is missing, the quoted one text', () => {
		const text =
			'"country","code","pop"\n"Namibia","NA",2.6\n"Norway",NA,5.5\n"Nepal","NP",NA\n';
		expect(parseDelimited(text).rows).toEqual([
			{ country: 'Namibia', code: 'NA', pop: 2.6 },
			{ country: 'Norway', pop: 5.5 },
			{ country: 'Nepal', code: 'NP' }
		]);
	});

	it('digits quoted by a writer that quotes text and not numbers stay text: a ZIP code, an ID', () => {
		// As R's write.csv and pandas' QUOTE_NONNUMERIC write: text columns quoted, numbers and NA bare.
		const text =
			'"id","zip","customer","amount","since"\n'
			+ '"10023","60601","Ann",12.5,"2024-03-04"\n'
			+ '"10024","10001","Bob",7,NA\n'
			+ '"10031",NA,"Cara",3.25,"2024-05-06"\n';
		expect(parseDelimited(text).rows).toEqual([
			{
				id: '10023',
				zip: '60601',
				customer: 'Ann',
				amount: 12.5,
				since: '2024-03-04'
			},
			{ id: '10024', zip: '10001', customer: 'Bob', amount: 7 },
			{ id: '10031', customer: 'Cara', amount: 3.25, since: '2024-05-06' }
		]);
	});

	it('quotes only where needed, or around everything, say nothing of type: the numbers read', () => {
		// Excel and Google Sheets quote a cell holding the delimiter: a column of grouped amounts, all quoted.
		expect(
			parseDelimited('item,price\nTV,"1,234.50"\nRadio,"2,000.00"\n').rows
		).toEqual([
			{ item: 'TV', price: 1234.5 },
			{ item: 'Radio', price: 2000 }
		]);
		expect(
			parseDelimited('"item","qty"\n"TV","2"\n"Radio","5"\n').rows
		).toEqual([
			{ item: 'TV', qty: 2 },
			{ item: 'Radio', qty: 5 }
		]);
	});

	it('every row counts: digits bare in one row of 1,500 say the column is quoted by need', () => {
		const rows = Array.from(
			{ length: 1500 },
			(_, i) => `"N${i}",${i === 1400 ? '60601' : '"60601"'}`
		);
		const read = parseDelimited(`"name","zip"\n${rows.join('\n')}\n`);
		expect(read.rows[0]).toEqual({ name: 'N0', zip: 60601 });
	});

	it('a column quoted in some rows and bare in others says the writer quotes by need: digits read', () => {
		expect(parseDelimited('"name","n"\n"Ann",1\nBob,"2"\n').rows).toEqual([
			{ name: 'Ann', n: 1 },
			{ name: 'Bob', n: 2 }
		]);
	});

	it('a word in a column of text not all quoted stays: nothing tells it from text', () => {
		expect(parseDelimited('code,n\nNA,1\n"NO",2\nNP,3\n').rows[0]).toEqual({
			code: 'NA',
			n: 1
		});
	});

	it('a column of text keeps the words as written: None is an answer', () => {
		expect(parseDelimited('allergies,n\nNone,1\nNuts,2\n').rows[0]).toEqual({
			allergies: 'None',
			n: 1
		});
	});

	it('reads the words given in place of the usual ones', () => {
		const dash = 'a,b\n1,-\n2,3\n';
		expect(parseDelimited(dash, { missing: ['-'] }).rows).toEqual([
			{ a: 1 },
			{ a: 2, b: 3 }
		]);
		expect(parseDelimited(dash).rows[1]).toEqual({ a: 2, b: '3' });
		// NA left out of the words: a column with it is text.
		expect(
			parseDelimited('a,b\n1,NA\n2,3\n', { missing: ['-'] }).rows[1]
		).toEqual({ a: 2, b: '3' });
	});

	it('a file that quotes every field means nothing by "": empty cells are missing', () => {
		expect(parseDelimited('"a","b"\n"1",""\n"2","x"\n').rows[0]).toEqual({
			a: 1
		});
	});

	it.each([
		['commas', 'a,b,c\n1,"",\n2,x,y\n'],
		['semicolons, CRLF', 'a;b;c\r\n1;"";\r\n2;x;y\r\n']
	])(
		'a file writing both "" and empty fields: "" is an empty text, empty is missing (PostgreSQL): %s',
		(_, text) => {
			expect(parseDelimited(text).rows).toEqual([
				{ a: 1, b: '' },
				{ a: 2, b: 'x', c: 'y' }
			]);
		}
	);

	it('a "" inside a quoted field is a quote, not an empty field', () => {
		expect(parseDelimited('a,b,c\n1,"say "",""hi",\n2,x,y\n').rows[0]).toEqual({
			a: 1,
			b: 'say ","hi'
		});
	});

	it('a column of numbers with an empty text in it is text; one with a missing value still numbers', () => {
		expect(parseDelimited('a,b\n1,""\n,2\n3,4\n').rows).toEqual([
			{ a: 1, b: '' },
			{ b: '2' },
			{ a: 3, b: '4' }
		]);
	});

	it('what the writer writes reads back: an empty text, a missing value', () => {
		const csv = toCsv(cols('a', 'b', 'c'), labels('a', 'b', 'c'), [
			{ key: 0, cells: { a: 'x', b: '', c: null } },
			{ key: 1, cells: { a: 'y', b: 'z', c: 'w' } }
		]);
		expect(parseDelimited(csv).rows).toEqual([
			{ a: 'x', b: '' },
			{ a: 'y', b: 'z', c: 'w' }
		]);
	});
});

describe('writing', () => {
	it('quotes a field holding a comma, a quote, a line break or edge spaces; CRLF ends each line', () => {
		expect(
			toCsv(cols('a', 'b', 'c', 'd'), labels('A', 'B', 'C', 'D'), [
				{
					key: 0,
					cells: { a: 'x,y', b: 'say "hi"', c: 'two\nlines', d: ' pad ' }
				}
			])
		).toBe('A,B,C,D\r\n"x,y","say ""hi""","two\nlines"," pad "\r\n');
	});

	it('writes an empty string as "" and a missing value as nothing, as PostgreSQL does', () => {
		expect(
			toCsv(cols('a', 'b', 'c'), labels('A', 'B', 'C'), [
				{ key: 0, cells: { a: '', b: null } }
			])
		).toBe('A,B,C\r\n"",,\r\n');
	});

	it('a formula is written as it is', () => {
		expect(
			toCsv(cols('a'), labels('A'), [{ key: 0, cells: { a: '=1+1' } }])
		).toBe('A\r\n=1+1\r\n');
	});
});
