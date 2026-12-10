import { describe, expect, it } from 'vitest';
import type { TextEdit } from './edit';
import {
	addColumn,
	addRow,
	deleteColumn,
	deleteRow,
	renameColumn
} from './edit-table';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;

const CSV =
	'sku,price,note\r\nA-1,10.50,"big, red"\r\nB-2,20.00,\r\nC-3,30.00,x\r\n';
const MD =
	'# Stock\n\n| Sku | Price |\n| --- | ---: |\n| A-1 | 10 |\n| B-2 | 20 |\n\nDone.\n';
const TABLE = ['blocks', 1, 'rows'];

describe('rows of a CSV', () => {
	it('adds a row as the last, or after one, with the file’s line ends and the cells given', () => {
		expect(result(addRow(CSV, [], { sku: 'D-4' }, 'csv'))).toBe(
			`${CSV.trimEnd()}\r\nD-4,,\r\n`
		);
		expect(
			result(addRow(CSV, [], { sku: 'A-2', note: 'new, in' }, 'csv', 0))
		).toBe(CSV.replace('"big, red"\r\n', '"big, red"\r\nA-2,,"new, in"\r\n'));
	});

	it('says what it replaced: the one place the row went', () => {
		const edit = addRow(CSV, [], { sku: 'D-4' }, 'csv');
		expect(edit.was).toBe('');
		expect(edit.text?.slice(edit.range?.start, edit.range?.end)).toBe(
			'D-4,,\r\n'
		);
	});

	it('refuses a row with no value: a line of delimiters reads as no row', () => {
		expect(result(addRow(CSV, [], {}, 'csv'))).toBe('broke');
	});

	it('adds the first row of a table that has only its header', () => {
		expect(result(addRow('a,b\n', [], { a: '1' }, 'csv'))).toBe('a,b\n1,\n');
	});

	it('removes a row with its line, the first and the last too', () => {
		expect(result(deleteRow(CSV, [1], 'csv'))).toBe(
			CSV.replace('B-2,20.00,\r\n', '')
		);
		expect(result(deleteRow(CSV, [2], 'csv'))).toBe(
			CSV.replace('\r\nC-3,30.00,x', '')
		);
		expect(result(deleteRow(CSV, [0], 'csv'))).toBe(
			CSV.replace('A-1,10.50,"big, red"\r\n', '')
		);
		expect(result(deleteRow(CSV, [9], 'csv'))).toBe('place');
	});
});

describe('columns of a CSV', () => {
	it('adds a column as the last or after one: its heading, an empty field in each row', () => {
		expect(result(addColumn(CSV, [], 'stock', 'csv'))).toBe(
			'sku,price,note,stock\r\nA-1,10.50,"big, red",\r\nB-2,20.00,,\r\nC-3,30.00,x,\r\n'
		);
		expect(result(addColumn(CSV, [], 'unit', 'csv', 'sku'))).toBe(
			'sku,unit,price,note\r\nA-1,,10.50,"big, red"\r\nB-2,,20.00,\r\nC-3,,30.00,x\r\n'
		);
	});

	it('leaves a row that writes fewer fields as short as it was', () => {
		const short = 'a,b\n1,2\n3\n4,5\n6,7\n8,9\n1,2\n';
		expect(result(addColumn(short, [], 'c', 'csv'))).toBe(
			'a,b,c\n1,2,\n3\n4,5,\n6,7,\n8,9,\n1,2,\n'
		);
	});

	it('refuses a name the table has, and an empty one', () => {
		expect(result(addColumn(CSV, [], 'price', 'csv'))).toBe('place');
		expect(result(addColumn(CSV, [], ' ', 'csv'))).toBe('place');
	});

	it('removes a column: its heading and its field in every row, a quoted one whole', () => {
		expect(result(deleteColumn(CSV, [], 'note', 'csv'))).toBe(
			'sku,price\r\nA-1,10.50\r\nB-2,20.00\r\nC-3,30.00\r\n'
		);
		expect(result(deleteColumn(CSV, [], 'sku', 'csv'))).toBe(
			'price,note\r\n10.50,"big, red"\r\n20.00,\r\n30.00,x\r\n'
		);
		expect(result(deleteColumn('a\n1\n2\n', [], 'a', 'csv'))).toBe('place');
	});

	it('renames a column in its heading alone', () => {
		expect(result(renameColumn(CSV, [], 'price', 'unit price', 'csv'))).toBe(
			CSV.replace('sku,price,note', 'sku,unit price,note')
		);
		expect(result(renameColumn(CSV, [], 'price', 'note', 'csv'))).toBe('place');
	});
});

describe('a markdown table', () => {
	it('adds and removes a row, the text around the table as it was', () => {
		expect(
			result(addRow(MD, TABLE, { Sku: 'C-3', Price: '30' }, 'markdown'))
		).toBe(MD.replace('| B-2 | 20 |\n', '| B-2 | 20 |\n| C-3 | 30 |\n'));
		expect(result(addRow(MD, TABLE, { Sku: 'a | b' }, 'markdown', 0))).toBe(
			MD.replace('| A-1 | 10 |\n', '| A-1 | 10 |\n| a \\| b |  |\n')
		);
		expect(result(deleteRow(MD, [...TABLE, 0], 'markdown'))).toBe(
			MD.replace('| A-1 | 10 |\n', '')
		);
	});

	it('adds a column: its heading, its part of the rule, an empty cell in each row', () => {
		expect(result(addColumn(MD, TABLE, 'Note', 'markdown'))).toBe(
			MD.replace('| Sku | Price |', '| Sku | Price | Note |')
				.replace('| --- | ---: |', '| --- | ---: | --- |')
				.replace('| A-1 | 10 |', '| A-1 | 10 |  |')
				.replace('| B-2 | 20 |', '| B-2 | 20 |  |')
		);
		expect(result(addColumn(MD, TABLE, 'Unit', 'markdown', 'Sku'))).toBe(
			MD.replace('| Sku | Price |', '| Sku | Unit | Price |')
				.replace('| --- | ---: |', '| --- | --- | ---: |')
				.replace('| A-1 | 10 |', '| A-1 |  | 10 |')
				.replace('| B-2 | 20 |', '| B-2 |  | 20 |')
		);
	});

	it('removes and renames a column', () => {
		expect(result(deleteColumn(MD, TABLE, 'Price', 'markdown'))).toBe(
			MD.replace('| Sku | Price |', '| Sku |')
				.replace('| --- | ---: |', '| --- |')
				.replace('| A-1 | 10 |', '| A-1 |')
				.replace('| B-2 | 20 |', '| B-2 |')
		);
		expect(result(deleteColumn(MD, TABLE, 'Sku', 'markdown'))).toBe(
			MD.replace('| Sku | Price |', '| Price |')
				.replace('| --- | ---: |', '| ---: |')
				.replace('| A-1 | 10 |', '| 10 |')
				.replace('| B-2 | 20 |', '| 20 |')
		);
		expect(
			result(renameColumn(MD, TABLE, 'Price', 'Unit price', 'markdown'))
		).toBe(MD.replace('| Sku | Price |', '| Sku | Unit price |'));
	});
});

describe('a block of CSV in a markdown file', () => {
	const doc =
		'Timings:\n\n```csv #timings\nstep,ms\nbuild,3000\ntest,40000\n```\n';

	it('takes the same changes, on its code alone', () => {
		const table = ['blocks', 1, 'value'];
		expect(
			result(addRow(doc, table, { step: 'lint', ms: '900' }, 'markdown'))
		).toBe(doc.replace('test,40000\n', 'test,40000\nlint,900\n'));
		expect(result(deleteRow(doc, [...table, 0], 'markdown'))).toBe(
			doc.replace('build,3000\n', '')
		);
		expect(result(addColumn(doc, table, 'runs', 'markdown'))).toBe(
			doc.replace(
				'step,ms\nbuild,3000\ntest,40000',
				'step,ms,runs\nbuild,3000,\ntest,40000,'
			)
		);
	});
});

describe('what has no rows and columns to change', () => {
	it('refuses a JSON file, and a table the text doesn’t have', () => {
		expect(result(addRow('[{"a":1}]', [], { a: '2' }, 'json'))).toBe('format');
		expect(result(addRow(MD, ['blocks', 0, 'rows'], {}, 'markdown'))).toBe(
			'place'
		);
		expect(result(deleteColumn(CSV, [], 'stock', 'csv'))).toBe('place');
	});
});
