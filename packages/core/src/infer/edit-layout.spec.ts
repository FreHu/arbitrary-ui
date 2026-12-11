/**
 * Edits to CSV files laid out the ways real files are: each changes the bytes it is about and no
 * other. A save that rewrites untouched rows turns a one-cell edit into a whole-file diff.
 */
import { describe, expect, it } from 'vitest';
import { editValue, type TextEdit } from './edit';
import { addRow, deleteColumn, deleteRow, renameColumn } from './edit-table';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;

/** Returns `text` with its one `from` replaced by `to`; throws when `from` isn't there exactly once. */
function only(text: string, from: string, to: string) {
	const at = text.indexOf(from);
	if (at < 0 || text.indexOf(from, at + 1) >= 0)
		throw new Error(`"${from}" isn't in the text exactly once`);
	return text.slice(0, at) + to + text.slice(at + from.length);
}

/** Changes the cell at `row`, `column` of a CSV file to `to`. */
const set = (text: string, row: number, column: string, to: string) =>
	result(editValue(text, [row, column], to, 'csv', 'data.csv'));

describe('a cell edit changes that field alone', () => {
	it('keeps blank lines between rows and at the end', () => {
		const text = 'id,name\n1,Ann\n\n2,Bob\n\n\n3,Cy\n\n';
		expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
		expect(set(text, 2, 'name', 'Cid')).toBe(only(text, 'Cy', 'Cid'));
		expect(set(text, 1, 'id', '9')).toBe(only(text, '\n2,', '\n9,'));
	});

	it('keeps comment lines before the header', () => {
		const text = '# exported 2026-12-11\n# by hand\nid,name\n1,Ann\n2,Bob\n';
		expect(set(text, 0, 'name', 'Anna')).toBe(only(text, 'Ann\n', 'Anna\n'));
	});

	it('keeps Excel’s sep= line and the delimiter it names', () => {
		const text = 'sep=;\nid;name;price\n1;Ann;1,50\n2;Bob;2,75\n';
		expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
	});

	it('keeps a byte-order mark', () => {
		const text = '﻿id,name\n1,Ann\n2,Bob\n';
		expect(set(text, 0, 'name', 'Anna')).toBe(only(text, 'Ann\n', 'Anna\n'));
	});

	it.each([
		['first line ended by \\r\\n', 'id,name\r\n1,Ann\n2,Bob\r\n3,Cy\n'],
		['first line ended by \\n', 'id,name\n1,Ann\r\n2,Bob\n3,Cy\r\n']
	])(
		'keeps each line’s own line ending in a file that mixes them, %s',
		(_, text) => {
			expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
			expect(set(text, 0, 'name', 'Anna')).toBe(only(text, 'Ann', 'Anna'));
			expect(set(text, 2, 'id', '9')).toBe(only(text, '3,', '9,'));
		}
	);

	it('keeps lines ended by a carriage return alone', () => {
		const text = 'id,name\r1,Ann\r2,Bob\r';
		expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
	});

	it('keeps a file without a line break at its end without one', () => {
		const text = 'id,name\n1,Ann\n2,Bob';
		expect(set(text, 1, 'name', 'Bea')).toBe('id,name\n1,Ann\n2,Bea');
	});

	it('keeps rows shorter and longer than the header as they are', () => {
		const text = 'id,name,note\n1,Ann\n2,Bob,x,extra\n3,Cy,y\n';
		expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
		expect(set(text, 2, 'note', 'z')).toBe(only(text, ',y\n', ',z\n'));
	});

	it('keeps every field quoted in a file that quotes them all', () => {
		const quoted = '"id","name"\n"1","Ann"\n"2","Bob"\n';
		expect(set(quoted, 1, 'name', 'Bea')).toBe(only(quoted, '"Bob"', '"Bea"'));
	});

	it('keeps "" and an empty field apart in the other rows', () => {
		const text = 'id,name,note\n1,Ann,""\n2,Bob,\n';
		expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
	});

	it('keeps the details written before the table', () => {
		const text =
			'Account;CZ65 0800\nCurrency;CZK\n\nDate;Amount;Note\n2026-12-01;-120,50;Rent\n2026-12-02;45,00;Refund\n';
		const edit = editValue(
			text,
			['rows', 1, 'Note'],
			'Refund 2',
			'csv',
			'data.csv'
		);
		expect(result(edit)).toBe(only(text, 'Refund', 'Refund 2'));
	});

	it('changes a row after the header written again', () => {
		const text = 'id,name\n1,Ann\nid,name\n2,Bob\n';
		expect(set(text, 1, 'name', 'Bea')).toBe(only(text, 'Bob', 'Bea'));
	});

	it('changes a row past the first megabyte, after a quoted field over several lines', () => {
		const filler = Array.from(
			{ length: 30_000 },
			(_, i) => `${i},row ${i} with some padding text`
		);
		filler[100] = '100,"first line\nsecond line"';
		const text = `id,name\n${filler.join('\n')}\n`;
		expect(text.length).toBeGreaterThan(1024 * 1024);
		expect(set(text, 29_999, 'name', 'last')).toBe(
			only(text, 'row 29999 with some padding text', 'last')
		);
	});
});

describe('a row or column edit changes its own lines alone', () => {
	it('removes a row and its line, blank lines and comment lines around it kept', () => {
		const text = '# note\nid,name\n1,Ann\n\n2,Bob\n3,Cy\n';
		expect(result(deleteRow(text, [1], 'csv'))).toBe(only(text, '2,Bob\n', ''));
	});

	it('adds a row in the file’s line ending, to a file without a line break at its end', () => {
		expect(result(addRow('id,name\r\n1,Ann', [], { name: 'Bob' }, 'csv'))).toBe(
			'id,name\r\n1,Ann\r\n,Bob'
		);
	});

	it('renames a column under comment lines and a sep= line', () => {
		const text = 'sep=;\nid;name\n1;Ann\n';
		expect(result(renameColumn(text, [], 'name', 'who', 'csv'))).toBe(
			only(text, 'id;name', 'id;who')
		);
	});

	it('removes a column without padding a short row', () => {
		const text = 'id,name,note\n1,Ann\n2,Bob,x\n';
		expect(result(deleteColumn(text, [], 'note', 'csv'))).toBe(
			'id,name\n1,Ann\n2,Bob\n'
		);
	});
});
