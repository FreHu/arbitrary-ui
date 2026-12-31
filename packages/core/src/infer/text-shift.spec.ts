import { describe, expect, it } from 'vitest';
import {
	changedText,
	linePlace,
	rangeAfter,
	shiftBetween,
	textMark
} from './text-shift';

/** Finds where the word `[…]` marks in `from` went in `to`, as the text there with `[…]` around it. */
function moved(from: string, to: string): string | undefined {
	const start = from.indexOf('[');
	const end = from.indexOf(']') - 1;
	const r = rangeAfter({ start, end }, from.replace(/[[\]]/g, ''), to);
	return (
		r
		&& `${to.slice(0, r.start)}[${to.slice(r.start, r.end)}]${to.slice(r.end)}`
	);
}

describe('where a place in a text went', () => {
	it.each([
		[
			'a row added above',
			'h\n1,aaa\n2,[bbb]\n',
			'h\n0,new\n1,aaa\n2,bbb\n',
			'h\n0,new\n1,aaa\n2,[bbb]\n'
		],
		[
			'a row added right above',
			'h\n1,aaa\n[2],bbb\n',
			'h\n1,aaa\n9,new\n2,bbb\n',
			'h\n1,aaa\n9,new\n[2],bbb\n'
		],
		[
			'a row added below',
			'h\n[aaa]\nbbb\n',
			'h\naaa\nbbb\nccc\n',
			'h\n[aaa]\nbbb\nccc\n'
		],
		['a row removed above', 'h\naaa\n[bbb]\n', 'h\nbbb\n', 'h\n[bbb]\n'],
		['the first line removed above', 'aaa\n[bbb]\n', 'bbb\n', '[bbb]\n'],
		['nothing', 'h\n[aaa]\n', 'h\naaa\n', 'h\n[aaa]\n']
	])('%s: it is there', (_, from, to, there) => {
		expect(moved(from, to)).toBe(there);
	});

	it.each([
		['it was removed', 'h\naaa\n[bbb]\nccc\n', 'h\naaa\nccc\n'],
		['it changed', 'h\n[aaa]\nbbb\n', 'h\naab\nbbb\n'],
		['it grew at its end', '{"n": [1]}', '{"n": 12}'],
		['it grew at its start', '{"n": [1]}', '{"n": 21}'],
		['the rows were sorted', 'c\n[b]\na\n', 'a\nb\nc\n'],
		['two changes are around it', '1\n[b]\n2\n', '3\nb\n4\n'],
		['a row like it was added beside it', 'h\nx\n[x]\n', 'h\nx\nx\nx\n']
	])('%s: nobody can tell', (_, from, to) => {
		expect(moved(from, to)).toBeUndefined();
	});

	it('goes with its row: not into another that holds the same at that place', () => {
		const from = 'h\n1,open\n2,open\n3,open\n';
		const row = { start: from.indexOf('3'), end: from.length - 1 };
		const status = { start: row.start + 2, end: row.end, row };
		// Row 1 dropped and row 4 added in one write: row 4 stands where row 3 was.
		const to = 'h\n2,open\n3,open\n4,open\n';
		expect(rangeAfter(status, from, to)).toBeUndefined();
		const added = 'h\n0,new\n1,open\n2,open\n3,open\n';
		const at = rangeAfter(status, from, added)!;
		expect(added.slice(at.start - 2, at.end)).toBe('3,open');
	});

	it('an item’s closing bracket may get a comma after it, and a number no digit', () => {
		const row = { start: 1, end: 8 };
		const n = { start: 6, end: 7, row };
		expect(rangeAfter(n, '[{"n":1}]', '[{"n":1}, 2]')).toEqual({
			start: 6,
			end: 7
		});
		const bare = { start: 1, end: 2, row: { start: 1, end: 2 } };
		expect(rangeAfter(bare, '[1]', '[12]')).toBeUndefined();
	});

	it('compares long texts piece by piece', () => {
		const long = Array.from({ length: 5000 }, (_, i) => `${i},row\n`).join('');
		const at = long.indexOf('4000,row');
		const to = long.replace('30,row\n', '30,row\nnew\n');
		expect(rangeAfter({ start: at, end: at + 4 }, long, to)).toEqual({
			start: at + 4,
			end: at + 8
		});
		expect(shiftBetween(long, long)).toBeUndefined();
	});
});

it('a place by its line is the same whatever ends the lines', () => {
	const mixed = 'id,a\n1,5\r\n2,5\r3,«5»\r\n';
	const at = (text: string) => linePlace(text, text.indexOf('«'));
	expect(at(mixed)).toEqual({ line: 3, character: 2 });
	expect(at(mixed.replace(/\r\n?|\n/g, '\r\n'))).toEqual(at(mixed));
	expect(linePlace(mixed, 0)).toEqual({ line: 0, character: 0 });
});

describe('a text’s mark', () => {
	it('is another for another text, and the same whatever its line ends', () => {
		expect(textMark('a,1\nb,2\n')).toBe(textMark('a,1\r\nb,2\n'));
		expect(textMark('a,1\nb,2\n')).not.toBe(textMark('b,2\na,1\n'));
	});
});

describe('changedText', () => {
	const change = {
		start: 10,
		end: 11,
		text: '20',
		was: '2',
		of: '[1,\n {"n":2}]'
	};

	it('writes the change where its place moved to', () => {
		expect(changedText(change, change.of)).toBe('[1,\n {"n":20}]');
		expect(changedText(change, '[0,\n {"n":2}]')).toBe('[0,\n {"n":20}]');
	});

	it('writes nothing where the place changed, or holds something else', () => {
		expect(changedText(change, '[1,\n {"n":3}]')).toBeUndefined();
		expect(changedText({ ...change, was: '3' }, change.of)).toBeUndefined();
	});
});
