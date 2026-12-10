import { describe, expect, it } from 'vitest';
import { editValue, type TextEdit } from './edit';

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

	it('refuses an edit that would make the text read as other rows: a field after a stray quote, a whole row', () => {
		const stray =
			'id,customer,amount\n1,Ann,120.50\n3,"Cara,45.10\n4,Dan,300.00\n';
		expect(
			result(editValue(stray, [1, 'customer'], 'Cara', 'csv', 'a.csv'))
		).toBe('broke');
		expect(
			result(editValue(stray, [0, 'customer'], 'Anna', 'csv', 'a.csv'))
		).toBe(stray.replace('Ann', 'Anna'));
		expect(result(editValue(csv, [0], 'x', 'csv', 'a.csv'))).toBe('place');
	});

	it('refuses a field the row doesn’t write, and a column the text doesn’t have', () => {
		expect(result(editValue('a,b\n1\n', [0, 'b'], 'x', 'csv', 'a.csv'))).toBe(
			'place'
		);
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

	it('refuses a path the text doesn’t have', () => {
		expect(result(editValue(json, ['city'], 'x', 'json'))).toBe('place');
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

describe('editValue', () => {
	it('refuses a format it doesn’t write yet', () => {
		expect(result(editValue('a: 1\n', ['a'], '2', 'yaml', 'a.yaml'))).toBe(
			'format'
		);
	});
});
