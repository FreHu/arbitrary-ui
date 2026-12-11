import { describe, expect, it } from 'vitest';
import { ColumnScan, columnSpans, type ColumnSpan } from './csv-columns';

/** Shows each span as its text and column: `a:0`, `,:-1`. */
const read = (text: string, spans: ColumnSpan[]) =>
	spans.map((s) => `${text.slice(s.start, s.end)}:${s.column}`);

describe('columnSpans', () => {
	it('colors each field by its column, the delimiters apart', () => {
		const text = 'a,b,c\n1,2,3\n';
		expect(read(text, columnSpans(text, ','))).toEqual([
			'a:0',
			',:-1',
			'b:1',
			',:-1',
			'c:2',
			'1:0',
			',:-1',
			'2:1',
			',:-1',
			'3:2'
		]);
	});

	it('reads a delimiter inside quotes as the field, and "" as a quote', () => {
		const text = 'x,"a, ""b""",y\n';
		expect(read(text, columnSpans(text, ','))).toEqual([
			'x:0',
			',:-1',
			'"a, ""b""":1',
			',:-1',
			'y:2'
		]);
	});

	it('goes on with a quoted field past a line break, in the same column', () => {
		const text = 'x,"one\ntwo",y\r\nz\r\n';
		expect(read(text, columnSpans(text, ','))).toEqual([
			'x:0',
			',:-1',
			'"one:1',
			'two":1',
			',:-1',
			'y:2',
			'z:0'
		]);
	});

	it('lists only what overlaps the window, knowing a quote opened above it', () => {
		const text = 'h1,h2\n"a\nb,c",d\ne,f\n';
		const from = text.indexOf('b,c');
		const to = text.indexOf('e,f');
		expect(read(text, columnSpans(text, ',', from, to))).toEqual([
			'b,c":0',
			',:-1',
			'd:1'
		]);
	});

	it('takes a delimiter of more than one character, and a tab', () => {
		expect(read('a||b', columnSpans('a||b', '||'))).toEqual([
			'a:0',
			'||:-1',
			'b:1'
		]);
		expect(read('a\tb', columnSpans('a\tb', '\t'))).toEqual([
			'a:0',
			'\t:-1',
			'b:1'
		]);
	});

	it('resumes from a remembered point inside a quoted field as from the start', () => {
		// Line 1000 starts inside the quoted field of line 999, where a point is remembered.
		const rows = Array.from({ length: 2500 }, (_, i) =>
			i === 998 ? `${i},"open\nstill\nquoted, closed",tail` : `${i},b,c`
		);
		const text = rows.join('\n');
		const from = text.indexOf('still');
		const to = text.indexOf('\n999,');
		expect(read(text, new ColumnScan(text, ',').spans(from, to))).toEqual([
			'still:1',
			'quoted, closed":1',
			',:-1',
			'tail:2'
		]);
		const early = text.indexOf('\n5,') + 1;
		expect(
			read(text, new ColumnScan(text, ',').spans(early, early + 5))
		).toEqual(['5:0', ',:-1', 'b:1', ',:-1', 'c:2']);
		const far = text.indexOf('2400,');
		expect(read(text, new ColumnScan(text, ',').spans(far, far + 8))).toEqual([
			'2400:0',
			',:-1',
			'b:1',
			',:-1',
			'c:2'
		]);
	});

	it('ends on an unclosed quote and on empty text without hanging', () => {
		expect(read('a,"b', columnSpans('a,"b', ','))).toEqual([
			'a:0',
			',:-1',
			'"b:1'
		]);
		expect(columnSpans('', ',')).toEqual([]);
		expect(read(',', columnSpans(',', ','))).toEqual([',:-1']);
	});
});
