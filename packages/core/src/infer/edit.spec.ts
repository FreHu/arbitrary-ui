import { describe, expect, it } from 'vitest';
import { editValue, writtenValue, type TextEdit } from './edit';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;

describe('editValue in a CSV', () => {
	const csv = 'id,name,note\r\n1,Ann,"says ""hi"""\r\n2,Bob,\r\n';

	it('changes the one field, the rest of the text as it was', () => {
		const edit = editValue(csv, [0, 'name'], 'Anna', 'csv', 'a.csv');
		expect(edit.text).toBe(
			'id,name,note\r\n1,Anna,"says ""hi"""\r\n2,Bob,\r\n'
		);
		expect(edit.text?.slice(edit.range?.start, edit.range?.end)).toBe('Anna');
		expect(edit.was).toBe('Ann');
	});

	it('quotes a field that needs it, and keeps a quoted field quoted', () => {
		expect(
			result(editValue(csv, [1, 'name'], 'Bob, Jr.', 'csv', 'a.csv'))
		).toBe('id,name,note\r\n1,Ann,"says ""hi"""\r\n2,"Bob, Jr.",\r\n');
		expect(
			result(editValue(csv, [0, 'note'], 'said "no"', 'csv', 'a.csv'))
		).toBe('id,name,note\r\n1,Ann,"said ""no"""\r\n2,Bob,\r\n');
	});

	it('fills an empty field and empties a filled one', () => {
		expect(result(editValue(csv, [1, 'note'], 'late', 'csv', 'a.csv'))).toBe(
			'id,name,note\r\n1,Ann,"says ""hi"""\r\n2,Bob,late\r\n'
		);
		expect(result(editValue(csv, [1, 'name'], '', 'csv', 'a.csv'))).toBe(
			'id,name,note\r\n1,Ann,"says ""hi"""\r\n2,,\r\n'
		);
	});

	it('takes a word among numbers: the column reads as text, the rows stay', () => {
		expect(
			result(editValue('n\n1\n2\n', [1, 'n'], 'TBD', 'csv', 'a.csv'))
		).toBe('n\n1\nTBD\n');
	});

	it('writes a line break inside quotes: the rows stay as many', () => {
		expect(
			result(editValue(csv, [1, 'name'], 'Bob\nJr.', 'csv', 'a.csv'))
		).toBe('id,name,note\r\n1,Ann,"says ""hi"""\r\n2,"Bob\nJr.",\r\n');
	});

	it('writes a cell opened by a stray quote where it is written, the quote gone if the edit drops it; refuses a whole row', () => {
		const stray =
			'id,customer,amount\n1,Ann,120.50\n3,"Cara,45.10\n4,Dan,300.00\n';
		// The cell shows `"Cara` as written, on its line alone: the edit replaces that, not the line's rest.
		expect(
			result(editValue(stray, [1, 'customer'], 'Cara', 'csv', 'a.csv'))
		).toBe(stray.replace('"Cara', 'Cara'));
		expect(
			result(editValue(stray, [0, 'customer'], 'Anna', 'csv', 'a.csv'))
		).toBe(stray.replace('Ann', 'Anna'));
		expect(result(editValue(csv, [0], 'x', 'csv', 'a.csv'))).toBe('place');
	});

	it('writes a field its row leaves out at the row’s end, the fields between empty', () => {
		const rest = '4,5,6\r\n7,8,9\r\n1,2,3\r\n4,5,6\r\n';
		const short = `a,b,c\r\n1\r\n${rest}`;
		expect(result(editValue(short, [0, 'b'], 'x', 'csv', 'a.csv'))).toBe(
			`a,b,c\r\n1,x\r\n${rest}`
		);
		expect(result(editValue(short, [0, 'c'], 'x, y', 'csv', 'a.csv'))).toBe(
			`a,b,c\r\n1,,"x, y"\r\n${rest}`
		);
	});

	it('edits the first row of a file with no header, which the table shows as row 0', () => {
		const list = '1,google.com\n2,cloudflare.com\n3,microsoft.com\n';
		expect(
			result(editValue(list, [0, 'column 2'], 'example.com', 'csv', 'a.csv'))
		).toBe(list.replace('google.com', 'example.com'));
	});

	it('edits the row the aui file’s header makes it: read with a header, row 0 is the second line', () => {
		const survey = '1,2,3\n4,5,2\n3,3,1\n';
		expect(
			result(editValue(survey, [0, '1'], '9', 'csv', 'a.csv', { header: true }))
		).toBe('1,2,3\n9,5,2\n3,3,1\n');
	});

	it('refuses a column the text doesn’t have', () => {
		expect(result(editValue(csv, [0, 'total'], 'x', 'csv', 'a.csv'))).toBe(
			'place'
		);
	});
});

describe('editValue in JSON', () => {
	const json =
		'{\n\t// kept\n\t"name": "Ann",\n\t"age": 41,\n\t"tags": ["a"]\n}\n';

	it('changes a string inside its quotes, escaped, the comment and layout kept', () => {
		expect(result(editValue(json, ['name'], 'An "A" n', 'json'))).toBe(
			json.replace('"Ann"', '"An \\"A\\" n"')
		);
	});

	it('keeps a number bare when the new value is one, and quotes anything else', () => {
		expect(result(editValue(json, ['age'], '42', 'json'))).toBe(
			json.replace('41', '42')
		);
		expect(result(editValue(json, ['age'], 'unknown', 'json'))).toBe(
			json.replace('41', '"unknown"')
		);
	});

	it('changes the value the reader keeps of a key written twice: the last', () => {
		expect(result(editValue('{"a":1,"a":2}', ['a'], '3', 'json'))).toBe(
			'{"a":1,"a":3}'
		);
	});

	it('writes a field an object lacks after its others, laid out as the file is', () => {
		expect(result(editValue(json, ['city'], 'Brno', 'json'))).toBe(
			json.replace('"tags": ["a"]', '"tags": ["a"],\n\t"city": "Brno"')
		);
		const rows = '[{ "id": 1, "total": 5 }, { "id": 2 }]';
		expect(result(editValue(rows, [1, 'total'], '7.5', 'json'))).toBe(
			'[{ "id": 1, "total": 5 }, { "id": 2, "total": 7.5 }]'
		);
	});

	it('writes it into an object with no fields, and after a comma the last field ends with', () => {
		expect(result(editValue('[{}]', [0, 'a'], '1', 'json'))).toBe(
			'[{ "a": 1 }]'
		);
		expect(result(editValue('{\n  "a": 1,\n}\n', ['b'], 'x', 'json'))).toBe(
			'{\n  "a": 1,\n  "b": "x",\n}\n'
		);
	});

	it('refuses a field of something the text doesn’t write, or of a list', () => {
		expect(result(editValue(json, ['address', 'city'], 'x', 'json'))).toBe(
			'place'
		);
		expect(result(editValue(json, ['tags', 3], 'x', 'json'))).toBe('place');
	});
});

describe('editValue in markdown', () => {
	const md =
		'# Report\n\n| Step | Took |\n| --- | --- |\n| build | 3 s |\n| test | 40 s |\n\nDone.\n\n```csv #timings\nstep,ms\nbuild,3000\ntest,40000\n```\n';

	it('changes a table’s cell, a pipe escaped, the table’s other marks kept', () => {
		expect(
			result(
				editValue(
					md,
					['blocks', 1, 'rows', 1, 'Took'],
					'41 s',
					'markdown',
					'r.md'
				)
			)
		).toBe(md.replace('40 s', '41 s'));
		expect(
			result(
				editValue(
					md,
					['blocks', 1, 'rows', 0, 'Step'],
					'build | lint',
					'markdown',
					'r.md'
				)
			)
		).toBe(md.replace('| build |', '| build \\| lint |'));
	});

	it('writes the backslash back before a pipe in a cell of code', () => {
		const code = '| A |\n| --- |\n| `a \\| b` |\n';
		const at = ['blocks', 0, 'rows', 0, 'A'];
		expect(writtenValue(code, at, 'markdown', 'r.md')).toBe('`a | b`');
		expect(result(editValue(code, at, '`a | c`', 'markdown', 'r.md'))).toBe(
			code.replace('b`', 'c`')
		);
	});

	it('fills an empty cell with a space each side, and writes a cell its row leaves out', () => {
		const gaps =
			'| A | B | C |\n| --- | --- | --- |\n| 1 |  | 3 |\n| 4 |\n| 7 | 8\n';
		const set = (row: number, column: string) =>
			result(
				editValue(
					gaps,
					['blocks', 0, 'rows', row, column],
					'x',
					'markdown',
					'r.md'
				)
			);
		expect(set(0, 'B')).toBe(gaps.replace('| 1 |  | 3 |', '| 1 | x | 3 |'));
		expect(set(1, 'C')).toBe(gaps.replace('| 4 |\n', '| 4 |  | x |\n'));
		expect(set(2, 'C')).toBe(gaps.replace('| 7 | 8\n', '| 7 | 8 | x |\n'));
	});

	it('changes a value inside a block of data, as a file of its language', () => {
		expect(
			result(
				editValue(
					md,
					['blocks', 3, 'value', 0, 'step'],
					'build, fast',
					'markdown',
					'r.md'
				)
			)
		).toBe(md.replace('build,3000', '"build, fast",3000'));
	});

	it('refuses the text around the tables: that is edited as text', () => {
		expect(
			result(editValue(md, ['blocks', 0, 'text', 0], 'x', 'markdown', 'r.md'))
		).toBe('place');
	});
});

describe('editValue outside a table', () => {
	/** Changes the value at `path` to `to`; gives the text, with the one place changed marked. */
	const marked = (
		text: string,
		path: (string | number)[],
		to: string,
		format: 'json' | 'csv' | 'markdown',
		name?: string
	) => {
		const e = editValue(text, path, to, format, name);
		if (e.refused) return e.refused;
		const { start, end } = e.range;
		return `${e.text.slice(0, start)}«${e.text.slice(start, end)}»${e.text.slice(end)}`;
	};
	const order =
		'{\n  "id": 7, // kept\n  "customer": {"address": {"city": "Brno", "zip": null}},\n  "lines": [{"sku": "A", "price": 10.50}, {"sku": "B"}],\n  "tags": ["x", "y"]\n}\n';

	it('changes a field at any depth of a JSON file, and an item of a list', () => {
		const change = (path: (string | number)[], to: string) =>
			marked(order, path, to, 'json');
		expect(change(['customer', 'address', 'city'], 'Žilina')).toBe(
			order.replace('Brno', '«Žilina»')
		);
		expect(change(['customer', 'address', 'zip'], '60200')).toBe(
			order.replace('null', '«60200»')
		);
		expect(change(['lines', 0, 'price'], '11.00')).toBe(
			order.replace('10.50', '«11.00»')
		);
		expect(change(['tags', 1], 'z')).toBe(order.replace('"y"', '"«z»"'));
	});

	it('changes the same in a markdown file’s block of data', () => {
		const md = `# Order\n\n\`\`\`json #order\n${order}\`\`\`\n\nEnd.\n`;
		expect(
			marked(
				md,
				['blocks', 1, 'value', 'customer', 'address', 'city'],
				'Praha',
				'markdown',
				'order.md'
			)
		).toBe(md.replace('Brno', '«Praha»'));
	});

	it('changes a detail a CSV writes before its table, quoted where it was', () => {
		const statement =
			'\uFEFFAccount;12345\nOwner;"Ann; Bob"\nCredit;;3500\n\nDate;Amount;Note\n2026-01-01;10;a\n2026-01-02;20;b\n';
		const change = (name: string, to: string) =>
			marked(statement, [name], to, 'csv', 'statement.csv');
		expect(change('Account', '999')).toBe(statement.replace('12345', '«999»'));
		expect(change('Owner', 'Eve; Joe')).toBe(
			statement.replace('Ann; Bob', '«Eve; Joe»')
		);
		expect(change('Credit', '1')).toBe(statement.replace('3500', '«1»'));
		expect(writtenValue(statement, ['Owner'], 'csv')).toBe('Ann; Bob');
	});
});

describe('writtenValue', () => {
	const csv =
		'id,total,note\n1,10.50,"says ""hi"", twice"\n2,7\n3,8,x\n4,9,y\n5,1,z\n';

	it('gives a CSV field as written: a number’s digits, a quoted field without its quotes', () => {
		expect(writtenValue(csv, [0, 'total'], 'csv', 'a.csv')).toBe('10.50');
		expect(writtenValue(csv, [0, 'note'], 'csv', 'a.csv')).toBe(
			'says "hi", twice'
		);
	});

	it('gives nothing written for a field its row leaves out, and no value for what can’t be written', () => {
		expect(writtenValue(csv, [1, 'note'], 'csv', 'a.csv')).toBe('');
		expect(writtenValue(csv, [1, 'sum'], 'csv', 'a.csv')).toBeUndefined();
		expect(writtenValue(csv, [1], 'csv', 'a.csv')).toBeUndefined();
	});

	it('gives a JSON string without its escapes, and no value for a list', () => {
		const json = '{ "a": "x \\"y\\"", "n": 1.50, "list": [1] }';
		expect(writtenValue(json, ['a'], 'json')).toBe('x "y"');
		expect(writtenValue(json, ['n'], 'json')).toBe('1.50');
		expect(writtenValue(json, ['list'], 'json')).toBeUndefined();
		expect(writtenValue(json, ['b'], 'json')).toBe('');
	});

	it('gives a markdown table’s cell with its pipes as typed, and a value inside a block of data', () => {
		const md =
			'| A | B |\n| --- | --- |\n| a \\| b | 2 |\n\n```csv\nx,y\n1,"p, q"\n```\n';
		expect(
			writtenValue(md, ['blocks', 0, 'rows', 0, 'A'], 'markdown', 'r.md')
		).toBe('a | b');
		expect(
			writtenValue(md, ['blocks', 1, 'value', 0, 'y'], 'markdown', 'r.md')
		).toBe('p, q');
	});
});

describe('editValue', () => {
	it('refuses a format it doesn’t write yet', () => {
		expect(result(editValue('a: 1\n', ['a'], '2', 'yaml', 'a.yaml'))).toBe(
			'format'
		);
	});
});
