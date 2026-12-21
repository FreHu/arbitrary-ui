/**
 * CSV files that tools upstream got wrong, by how hostile they are. Commonly hostile ones show as
 * written. In rarely hostile ones every row is still there, or the file shows as its text. Adversarial
 * ones stay within a time budget.
 *
 * `it.fails` marks a gap still open: it passes while the product gets the case wrong and fails once
 * the case is fixed, so the fix turns it into `it`.
 */
import { describe, expect, it } from 'vitest';
import { delimiterOf, looksDelimited, parseDelimited, rowRanges } from './csv';
import { parseResponse } from '../wire';
import { locate, pathAt } from '../locate';
import { budgetsChecked, expectWithin } from '../../timing-testing';

const HEADER = 'id,name,amount';
const line = (i: number) => `${i},row ${i},${i}.5`;

/** Writes a file of `n` rows under the header, `at` replacing chosen rows' lines. */
function file(n: number, at: Record<number, string> = {}, header = HEADER) {
	const lines = Array.from({ length: n }, (_, i) => at[i] ?? line(i));
	return `${header}\n${lines.join('\n')}\n`;
}

/** Reads a file as one named `.csv` opens: its rows, or undefined where it shows as its text. */
function opened(text: string) {
	const { value } = parseResponse(text, 'data.csv');
	return Array.isArray(value)
		? (value as Record<string, unknown>[])
		: undefined;
}

describe('commonly hostile CSV shows as written', () => {
	// Papa takes one line ending for the whole file: guessing \r\n, it reads two lines ended by \n as
	// one row; guessing \n, it leaves a \r on the last cell of a line ended by \r\n.
	it.each([
		['\\r\\n', '\r\n', '\n'],
		['\\n', '\n', '\r\n']
	])(
		'line endings mixed within a file, the first line ended by %s: every row read',
		(_, first, other) => {
			// Every other line ends the other way; the header's as the first. Text last, where a \r
			// left on it would show; a number reads past one.
			const ends = (i: number) => (i % 2 ? other : first);
			const text = `id,amount,name${first}${Array.from(
				{ length: 1000 },
				(_, i) => `${i},${i}.5,row ${i}${ends(i)}`
			).join('')}`;
			expect(opened(text)).toEqual(
				Array.from({ length: 1000 }, (_, i) => ({
					id: i,
					amount: i + 0.5,
					name: `row ${i}`
				}))
			);
		}
	);

	it.each([
		[
			'\\r\\n',
			'id,name,amount\r\n1,"Ann",1.5\n2,"B\r\nb",2.5\r\n3,Cy,"3.5"\r\n4,"D""i",4.5\n5,"E\nf","5.5"\n'
		],
		[
			'\\n',
			'id,name,amount\n1,"Ann",1.5\r\n2,"B\r\nb",2.5\n3,Cy,"3.5"\n4,"D""i",4.5\r\n5,"E\nf","5.5"\r\n'
		]
	])(
		'line endings mixed within a file of quoted fields, the first line ended by %s: every field read',
		(_, text) => {
			expect(opened(text)).toEqual([
				{ id: 1, name: 'Ann', amount: 1.5 },
				{ id: 2, name: 'B\r\nb', amount: 2.5 },
				{ id: 3, name: 'Cy', amount: 3.5 },
				{ id: 4, name: 'D"i', amount: 4.5 },
				{ id: 5, name: 'E\nf', amount: 5.5 }
			]);
			expect(parseDelimited(text).problems?.strayQuotes).toBeUndefined();
		}
	);

	it.each([
		['a null byte', 'ro\u0000w'],
		['an emoji cut in half', 'row \uD83D'],
		['a quote inside an unquoted cell', 'say "hi" there'],
		['text that a spreadsheet runs as a formula', '=HYPERLINK("http://x")'],
		['trailing spaces', 'row  ']
	])('%s stays in its cell as written', (_, cell) => {
		const rows = opened(file(1000, { 500: `500,${cell},1` }));
		expect(rows).toHaveLength(1000);
		expect(rows?.[500]).toEqual({
			id: 500,
			name: cell,
			amount: 1
		});
		expect(rows?.[501]).toEqual({
			id: 501,
			name: 'row 501',
			amount: 501.5
		});
	});

	it('a row missing its last field: the row read, the field missing', () => {
		const rows = opened(file(1000, { 500: '500,a' }));
		expect(rows).toHaveLength(1000);
		expect(rows?.[500]).toEqual({ id: 500, name: 'a' });
	});

	it('lines ended by a carriage return alone open', () => {
		const rows = opened(file(1000).replace(/\n/g, '\r'));
		expect(rows).toHaveLength(1000);
	});
});

describe('rarely hostile CSV: every row there, or the file turned down', () => {
	it('a quote never closed at row 500: that row as written, the rows after it read', () => {
		const text = file(1000, { 500: '500,"oops,1' });
		const rows = opened(text);
		expect(rows).toHaveLength(1000);
		expect(rows?.[500]).toEqual({
			id: 500,
			name: '"oops',
			amount: 1
		});
		expect(rows?.[501]).toEqual({
			id: 501,
			name: 'row 501',
			amount: 501.5
		});
		// Where each row sits in the text agrees: the row after the quote is its own line.
		const ranges = rowRanges(text);
		expect(ranges).toHaveLength(1000);
		expect(text.slice(ranges[500].start, ranges[500].end)).toBe('500,"oops,1');
		expect(text.slice(ranges[501].start, ranges[501].end)).toBe(line(501));
		expect(text.slice(ranges[999].start, ranges[999].end)).toBe(line(999));
	});

	it('a quote never closed in the first row keeps the rows after it', () => {
		const rows = opened(file(200_000, { 0: '0,"oops,1' }));
		expect(rows).toHaveLength(200_000);
	});

	it('quotes never closed in several rows: each row as written', () => {
		const rows = opened(
			file(1000, {
				10: '10,"a,1',
				500: '500,"b,1',
				998: '998,"c,1'
			})
		);
		expect(rows).toHaveLength(1000);
		expect(rows?.map((r) => r.id)).toEqual(
			Array.from({ length: 1000 }, (_, i) => i)
		);
	});

	it('names each row read past a quote never closed, and its line', () => {
		// A blank line and a byte-order mark: the line counts the blank one, the row doesn't.
		const bom = String.fromCharCode(0xfeff);
		const text = `${bom}${file(1000, { 10: '10,"a,1', 500: '500,"b,1' }).replace('\n499,', '\n\n499,')}`;
		expect(parseDelimited(text).problems?.strayQuotes).toEqual([
			{ row: 10, line: 12 },
			{ row: 500, line: 503 }
		]);
		expect(parseResponse(text).csvProblems?.strayQuotes).toEqual([
			{ row: 10, line: 12 },
			{ row: 500, line: 503 }
		]);
		expect(parseDelimited(file(1000))).not.toHaveProperty('problems');
	});

	it('a file cut off inside a quoted field over several lines keeps it one cell, and names its line', () => {
		const text = 'id,fact\n1,ok\n2,"{\n  ""a"": 1,\n  ""b';
		expect(opened(text)).toEqual([
			{ id: 1, fact: 'ok' },
			{ id: 2, fact: '{\n  "a": 1,\n  "b' }
		]);
		expect(parseDelimited(text).problems?.unclosedQuote).toEqual({
			row: 1,
			line: 3
		});
		expect(parseResponse(text).csvProblems?.unclosedQuote).toEqual({
			row: 1,
			line: 3
		});
	});

	it('a stray quote before a quoted field: the rows between read, the quoted field whole', () => {
		const rows = opened(
			'id,name,amount\n1,"Cara,45\n2,Dan,300\n3,"Bob, Jr.",80\n4,Eve,12\n'
		);
		expect(rows).toEqual([
			{
				id: 1,
				name: '"Cara',
				amount: 45
			},
			{
				id: 2,
				name: 'Dan',
				amount: 300
			},
			{
				id: 3,
				name: 'Bob, Jr.',
				amount: 80
			},
			{
				id: 4,
				name: 'Eve',
				amount: 12
			}
		]);
	});

	// Papa pairs the stray quote with the one that ends `5'3"` and says nothing: no error to go by.
	it('a stray quote before a quote ending the last field: the rows between read, the stray one named', () => {
		// Papa pairs the two quotes and reports nothing; the row it reads is narrower than the header.
		const text =
			'id,customer,height\n1,"Cara,160\n2,Dan,182\n3,Eve,5\'3"\n4,Finn,175\n';
		expect(opened(text)?.map((r) => r.customer)).toEqual([
			'"Cara',
			'Dan',
			'Eve',
			'Finn'
		]);
		expect(parseDelimited(text).problems?.strayQuotes).toEqual([
			{ row: 0, line: 2 }
		]);
	});

	it('a quoted last field followed by spaces or a stray carriage return at the end of the file reads whole', () => {
		for (const text of [
			'id,name\n1,"Cara"   ',
			'id,name\n1,"Cara"\r',
			'id,name\r\n1,"Cara"\r\n2,"Dan"\r'
		]) {
			const read = parseDelimited(text);
			expect(read.rows.at(-1)?.name, JSON.stringify(text)).toMatch(
				/^(Cara|Dan)$/
			);
			expect(read, JSON.stringify(text)).not.toHaveProperty('problems');
		}
	});

	it('a quote not doubled at the end of a quoted value keeps the fields apart', () => {
		// As a Brazilian state's procurement data writes `43"` (inches): `"…Smart Tv 43"";"4201…"`.
		const fields = parseDelimited(
			'item;ref;qty\n"Smart Tv 43"";"4201";"2"\n"Radio";"4202";"1"\n'
		);
		expect(fields.rows).toEqual([
			{ item: 'Smart Tv 43"', ref: 4201, qty: 2 },
			{ item: 'Radio', ref: 4202, qty: 1 }
		]);
		expect(fields).not.toHaveProperty('problems');
		// At a row's end, the next row stays a row of its own.
		const rows = parseDelimited('item,qty\n"TV 43""\n"Radio",1\n');
		expect(rows.rows.map((r) => r.item)).toEqual(['TV 43"', 'Radio']);
	});

	it('lines ended by \\r\\r\\n, as Python writes them on Windows, leave no \\r in a cell', () => {
		const read = parseDelimited(
			'id,name,note\r\r\n1,Cara,"a, b"\r\r\n2,Dan,plain\r\r\n'
		);
		expect(read.rows).toEqual([
			{ id: 1, name: 'Cara', note: 'a, b' },
			{ id: 2, name: 'Dan', note: 'plain' }
		]);
		expect(read).not.toHaveProperty('problems');
	});

	it('a quote out of place within one line: that field as written, the row named', () => {
		const text =
			'item,size,price\nTV,55",499\nTV,"Ultra" 65",899\n"Poster, big",24" x 36",15\n';
		expect(opened(text)?.map((r) => r.size)).toEqual([
			'55"',
			'"Ultra" 65"',
			'24" x 36"'
		]);
		expect(parseDelimited(text).problems?.strayQuotes).toEqual([
			{ row: 1, line: 3 }
		]);
	});

	it('a quote out of place in a row whose quoted field holds the delimiter still names the row', () => {
		const text = 'item,size,price\n"TV, big","Ultra" 65",899\n';
		expect(parseDelimited(text).problems?.strayQuotes).toEqual([
			{ row: 0, line: 2 }
		]);
	});

	it('a row narrower than the header with a quoted line break that is no stray quote stays one cell', () => {
		const text = 'id,note,amount\n1,"first line\nsecond line"\n2,plain,3\n';
		const read = parseDelimited(text);
		expect(read.rows[0]).toEqual({ id: 1, note: 'first line\nsecond line' });
		expect(read.problems?.strayQuotes).toBeUndefined();
	});

	it('a stray quote before a field ending in a quote, the row as wide as the header: the rows between read, the stray one named', () => {
		const text =
			'id,name,amount\n1,"Cara,45\n2,Dan,300\n3,5\'3",80\n4,Eve,12\n';
		expect(opened(text)?.map((r) => r.name)).toEqual([
			'"Cara',
			'Dan',
			'5\'3"',
			'Eve'
		]);
		expect(parseDelimited(text).problems?.strayQuotes).toEqual([
			{ row: 0, line: 2 }
		]);
	});

	it('a quoted note over three lines, each with the delimiter, in a row as wide as the header stays one cell', () => {
		const note =
			'Leave at door, not porch\nRing twice, then wait\nGate code 4, 5';
		const text = `id,note,amount\n1,"${note}",9\n2,plain,3\n`;
		const read = parseDelimited(text);
		expect(read.rows[0]).toEqual({ id: 1, note, amount: 9 });
		expect(read.problems?.strayQuotes).toBeUndefined();
	});

	it('a quoted field over several lines stays one cell, also across the end of what is read at once', () => {
		// Rows up to just short of a megabyte, then a quoted field whose first line runs past it: the first
		// line break past the megabyte, where the first window ends, is inside the quotes.
		let filler = 0;
		for (let length = HEADER.length + 1; length < 1024 * 1024 - 100; filler++)
			length += line(filler).length + 1;
		const head = file(filler).slice(0, -1);
		const street = `${'y'.repeat(200)} Main St 1\nSpringfield, 12345`;
		const text = `${head}\n${filler},"${street}",9\n${filler + 1},row,1\n`;
		const edge = text.indexOf('\n', 1024 * 1024);
		expect(text.slice(text.lastIndexOf('\n', edge - 1) + 1, edge)).toMatch(
			/,"y+ Main St 1$/
		);
		const read = parseDelimited(text);
		expect(read.rows).toHaveLength(filler + 2);
		expect(read.rows[filler]).toEqual({
			id: filler,
			name: street,
			amount: 9
		});
		expect(read.rows[filler + 1]).toEqual({
			id: filler + 1,
			name: 'row',
			amount: 1
		});
		expect(read).not.toHaveProperty('problems');
	});

	it('a row with a field more than the header keeps that field, in a column of its own', () => {
		const rows = opened(file(1000, { 500: '500,a,1,EXTRA' }));
		expect(rows?.[500]).toEqual({
			id: 500,
			name: 'a',
			amount: 1,
			'column 4': 'EXTRA'
		});
		expect(rows?.[501]).toEqual({
			id: 501,
			name: 'row 501',
			amount: 501.5
		});
	});

	// `;` is a list separator, so each row after the switch reads as one cell holding a list.
	it.fails(
		'a separator that changes at row 500 doesn’t pack rows into lists',
		() => {
			const at = Object.fromEntries(
				Array.from({ length: 500 }, (_, i) => [
					500 + i,
					line(500 + i).replaceAll(',', ';')
				])
			);
			const rows = opened(file(1000, at));
			expect(rows?.[0]).toEqual({
				id: 0,
				name: 'row 0',
				amount: 0.5
			});
			expect(Array.isArray(rows?.[600]?.id)).toBe(false);
		}
	);

	// Two exports joined: the second header would be read as a row, and every column become text.
	it('the header again at row 500 keeps the columns’ numbers, and is no row', () => {
		const rows = opened(file(1000, { 500: HEADER }));
		expect(rows?.[0]).toEqual({
			id: 0,
			name: 'row 0',
			amount: 0.5
		});
		expect(rows).toHaveLength(999);
		expect(rows?.[500]).toEqual({
			id: 501,
			name: 'row 501',
			amount: 501.5
		});
	});

	it('names where the header is written again by the row after it, which a click shows', () => {
		const text = file(1000, { 500: HEADER });
		expect(parseResponse(text, 'data.csv').csvProblems).toEqual({
			repeatedHeaders: [{ row: 500, line: 503 }]
		});
		// Where each row sits skips the header too, so the row after it is the next one in the text.
		const at = rowRanges(text)[500];
		expect(text.slice(at.start, at.end)).toBe(line(501));
	});

	it('a header of one field written again is a value, not the header', () => {
		const { rows } = parseDelimited('code\nA\ncode\nB\n');
		expect(rows.map((r) => r.code)).toEqual(['A', 'code', 'B']);
	});

	it('a file named as CSV with a field more at row 10 opens, and names the rows wider than the header', () => {
		const text = file(1000, { 10: '10,a,1,EXTRA', 700: '700,b,2,X,Y' });
		expect(opened(text)).toHaveLength(1000);
		expect(parseResponse(text, 'data.csv').csvProblems).toEqual({
			longRows: [
				{
					row: 10,
					line: 12,
					fields: 4
				},
				{
					row: 700,
					line: 702,
					fields: 5
				}
			]
		});
		// Rows with fewer fields aren't named: exporters leave off empty fields at a row's end.
		expect(
			parseResponse(file(1000, { 10: '10,a' }), 'data.csv')
		).not.toHaveProperty('csvProblems');
	});

	it('pasted text with a ragged row among the first rows still isn’t taken for a table', () => {
		expect(looksDelimited(file(1000, { 10: '10,a,1,EXTRA' }))).toBe(false);
	});

	it('a file named as CSV whose rows mostly don’t match the header shows as its cells, saying where', () => {
		// The separator switches to `;` at line 5.
		const text = 'id,name,amount\n1,a,1\n2,b,2\n3,c,3\n4;d;4\n5;e;5\n6;f;6\n';
		const read = parseResponse(text, 'data.csv');
		expect(read.value).toEqual([
			{ Row: 1, A: 'id', B: 'name', C: 'amount' },
			{ Row: 2, A: 1, B: 'a', C: 1 },
			{ Row: 3, A: 2, B: 'b', C: 2 },
			{ Row: 4, A: 3, B: 'c', C: 3 },
			{ Row: 5, A: '4;d;4' },
			{ Row: 6, A: '5;e;5' },
			{ Row: 7, A: '6;f;6' }
		]);
		// The row the warning names is the grid's, the line's.
		expect(read.csvProblems).toEqual({
			asCells: { header: 3, row: 4, line: 5 }
		});
		// No rows to point at: why, without a line.
		expect(parseResponse('just a sentence', 'notes.csv')).toMatchObject({
			value: [{ Row: 1, A: 'just a sentence' }],
			csvProblems: { asCells: { header: 1 } }
		});
		// Rows mostly wider than the header: the first of them.
		const wide = 'id,name\n1,a\n2,b,x,y\n3,c,x,y\n4,d,x,y\n';
		expect(parseResponse(wide, 'data.csv').csvProblems).toEqual({
			asCells: { header: 2, row: 2, line: 3 }
		});
	});

	it('finds a grid’s cell, its blank lines numbered with the rest, and the way back', () => {
		const text = 'Title;2024\n\nid;x;y\n1;2;3,5\n';
		expect(parseResponse(text, 'data.csv').value).toEqual([
			{ Row: 1, A: 'Title', B: 2024 },
			{ Row: 2 },
			{ Row: 3, A: 'id', B: 'x', C: 'y' },
			{ Row: 4, A: 1, B: 2, C: 3.5 }
		]);
		// The first row that doesn't fit is where its cells are, past the blank line before it.
		expect(parseResponse(text, 'data.csv').csvProblems).toEqual({
			asCells: { header: 2, row: 2, line: 3 }
		});
		const r = locate(text, [3, 'C'], 'csv')!;
		expect(text.slice(r.start, r.end)).toBe('3,5');
		expect(pathAt(text, text.indexOf('3,5'), 'csv')).toEqual([3, 'C']);
	});

	it('a file named as CSV whose rows mostly leave off empty fields at the end opens as a table', () => {
		const at = Object.fromEntries(
			Array.from({ length: 1000 }, (_, i) => [i, `${i},row ${i}`])
		);
		const rows = opened(file(1000, { ...at, 500: line(500) }));
		expect(rows).toHaveLength(1000);
		expect(rows?.[0]).toEqual({ id: 0, name: 'row 0' });
		expect(rows?.[500]).toEqual({ id: 500, name: 'row 500', amount: 500.5 });
	});

	it('a file named as CSV of one column is a table, as RFC 4180 allows; unnamed text of one is not', () => {
		const text = 'email\nann@example.com\nbo@example.com\n';
		expect(parseResponse(text, 'subscribers.csv')).toMatchObject({
			value: [{ email: 'ann@example.com' }, { email: 'bo@example.com' }],
			csv: expect.any(String)
		});
		expect(looksDelimited(text)).toBe(false);
	});
});

describe('adversarial CSV stays within a time budget', () => {
	const repeat = (s: string, n: number) => s.repeat(n);
	// The slow cases are held to how their work grows, not to a time: four times the input may take
	// at most eight times as long. Work that grows with the size takes about four times, with its
	// square sixteen, on any machine; the gap leaves room for a busy machine's noise either way. A
	// fixed budget can't tell them apart when CI runs several times slower than a laptop (one run
	// took 2.6 s for what takes 0.36 s here).
	/** Writes a file of `rows` rows with a quote never closed on every other one. */
	const strays = (rows: number) =>
		file(
			rows,
			Object.fromEntries(
				Array.from({ length: rows / 2 }, (_, i) => [2 * i, `${2 * i},"x,1`])
			)
		);
	/** Writes a header and a row of `n` columns. */
	const columns = (n: number) => {
		const names = Array.from({ length: n }, (_, i) => `c${i}`);
		return `${names.join(',')}\n${names.map((_, i) => i).join(',')}\n`;
	};
	/** Times `run` on `text` at its best of three, so a pause to collect garbage doesn't count. */
	const best = (run: (text: string) => unknown, text: string) =>
		Math.min(
			...[0, 1, 2].map(() => {
				const t0 = performance.now();
				run(text);
				return performance.now() - t0;
			})
		);
	// Each case at a quarter of its size and at its size; the smaller still takes over ten
	// milliseconds, enough for the ratio to mean something.
	it.each([
		[
			'where each row sits, with a quote never closed every other row of 20k',
			rowRanges,
			strays
		],
		['a quote never closed every other row of 20k', opened, strays],
		[
			'1.6 MB of escaped quotes in one cell',
			opened,
			(n: number) => `a,b\n1,"${repeat('""', n * 40)}"\n`
		],
		[
			'400k blank lines',
			opened,
			(n: number) => `a,b\n1,2\n${repeat('\n', n * 20)}3,4\n`
		],
		['40k columns', opened, (n: number) => columns(n * 2)],
		[
			'a 2 MB line of commas',
			opened,
			(n: number) => `a,b\n${repeat(',', n * 100)}\n`
		],
		[
			'a 320 KB line of quotes opened after spaces and never closed',
			opened,
			(n: number) => `a,b\n1${repeat(', "x', n * 4)}\n`
		]
	] as const)(
		'%s: four times the input takes at most eight times as long',
		{ timeout: 60_000 },
		(_, run, make) => {
			const whole = make(20_000);
			// On CI, once and unmeasured: it still has to get through it.
			if (!budgetsChecked) {
				expect(() => run(whole)).not.toThrow();
				return;
			}
			const small = best(run, make(5_000));
			const large = best(run, whole);
			expectWithin(large / small, 8);
		}
	);
	it.each([
		['one 20 MB cell', `a,b\n1,${repeat('x', 20_000_000)}\n`],
		['one 20 MB quoted cell', `a,b\n1,"${repeat('x', 20_000_000)}"\n`],
		['200k rows of one field', `a,b\n1,2\n${repeat('3\n', 200_000)}`]
	])('%s', (_, text) => {
		const t0 = performance.now();
		expect(() => opened(text)).not.toThrow();
		// These take a few milliseconds on a fast laptop: far under the budget even on a slow
		// machine, and work that grows with the square of the size takes seconds.
		expectWithin(performance.now() - t0, 1500);
	});
	it('guesses the delimiter of 8 MB of quoted text with an unquoted last field from its start', () => {
		// The shape of R's and pandas' exports that quote text only. A delimiter tried that isn't the
		// file's never sees a quoted field end, so a guess reading past the start reads all of it, once
		// per delimiter tried.
		const line = (i: number) =>
			`"ALL","All regions","AUS","Australia","HIN","High income","${i}",0.5,,\n`;
		const text = `REGION,Region,LOCATION,Country,INC,Income,ID,Value,Flag,Flags\n${Array.from(
			{ length: 110_000 },
			(_, i) => line(i)
		).join('')}`;
		const t0 = performance.now();
		expect(delimiterOf(text)).toBe(',');
		expectWithin(performance.now() - t0, 100);
	});
});
