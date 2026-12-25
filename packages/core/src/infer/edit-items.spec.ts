import { describe, expect, it } from 'vitest';
import { editValue, type TextEdit } from './edit';
import { addItem, deleteItem, newItemField } from './edit-items';
import { parseResponse } from './wire';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;
const add = (text: string, key: string, to: string, list: string[] = []) =>
	result(addItem(text, list, key, to, 'json'));
const del = (text: string, i: number, list: string[] = []) =>
	result(deleteItem(text, [...list, i], 'json'));
const fill = (text: string, i: number, key: string, to: string) =>
	result(editValue(text, [i, key], to, 'json'));

describe('an item added to a JSON list is written as its neighbors are', () => {
	it.each([
		[
			'one line each',
			'[\n  { "id": 1, "name": "a" },\n  { "id": 2, "name": "b" }\n]\n',
			'[\n  { "id": 1, "name": "a" },\n  { "id": 2, "name": "b" },\n  { "id": 3 }\n]\n'
		],
		[
			'a line per field, Windows line ends, tabs',
			'[\r\n\t{\r\n\t\t"id": 1\r\n\t}\r\n]',
			'[\r\n\t{\r\n\t\t"id": 1\r\n\t},\r\n\t{\r\n\t\t"id": 3\r\n\t}\r\n]'
		],
		['no spaces', '[{"id":1},{"id":2}]', '[{"id":1},{"id":2},{"id":3}]'],
		['all on one line', '[{"id": 1}]', '[{"id": 1}, {"id": 3}]'],
		[
			'trailing commas',
			'[\n  {\n    "id": 1,\n  },\n]\n',
			'[\n  {\n    "id": 1,\n  },\n  {\n    "id": 3,\n  },\n]\n'
		],
		[
			'comments, each left with its own item',
			'[\n  { "id": 1 }, // one\n  { "id": 2 } // two\n  // more to come\n]\n',
			'[\n  { "id": 1 }, // one\n  { "id": 2 }, // two\n  { "id": 3 }\n  // more to come\n]\n'
		],
		[
			'commas that start a line',
			'[\n  {"id": 1}\n, {"id": 2}\n]',
			'[\n  {"id": 1}\n, {"id": 2}\n, {"id": 3}\n]'
		],
		[
			'items that share a line with a comment after them',
			'[{ "id": 1 }, { "id": 2 } // both\n]',
			'[{ "id": 1 }, { "id": 2 }, // both\n{ "id": 3 }\n]'
		],
		[
			'an empty line between items',
			'[\n  {"id": 1},\n\n  {"id": 2}\n]',
			'[\n  {"id": 1},\n\n  {"id": 2},\n\n  {"id": 3}\n]'
		]
	])('%s', (_, before, after) => {
		expect(add(before, 'id', '3')).toBe(after);
	});

	it('goes on in the order of its neighbors, spaced as they are', () => {
		const text = '[\n  { "id": 1, "name": "a", "note": "x", "price": 5 }\n]';
		const item = (now: string) => text.replace('5 }', `5 },\n  ${now}`);
		const added = add(text, 'name', 'b');
		expect(added).toBe(item('{ "name": "b" }'));
		const priced = fill(added, 1, 'price', '7');
		expect(priced).toBe(item('{ "name": "b", "price": 7 }'));
		const noted = fill(priced, 1, 'note', 'y');
		expect(noted).toBe(item('{ "name": "b", "note": "y", "price": 7 }'));
		expect(fill(noted, 1, 'id', '2')).toBe(
			item('{ "id": 2, "name": "b", "note": "y", "price": 7 }')
		);
	});

	it('leaves a field’s comment with it as another goes after it', () => {
		const text =
			'[\n  {\n    "a": 1, // one\n    "b": 2 // two\n  },\n  {\n    "a": 3 // three\n  }\n]';
		expect(fill(text, 1, 'b', '4')).toBe(
			text.replace('3 // three', '3, // three\n    "b": 4')
		);
	});

	it('takes its column’s kind: digits are text among texts, a number among numbers', () => {
		const text = '[{"zip": "60200", "n": 1}, {"zip": null, "n": 2}]';
		const added = add(text, 'zip', '81101');
		expect(added).toBe(text.replace(']', ', {"zip": "81101"}]'));
		expect(fill(added, 2, 'n', '3')).toContain('{"zip": "81101", "n": 3}');
		expect(fill('[{"n": 1}, {"zip": "60200"}]', 0, 'zip', '81101')).toBe(
			'[{"n": 1, "zip": "81101"}, {"zip": "60200"}]'
		);
		expect(fill(text, 1, 'zip', '81101')).toBe(text.replace('null', '"81101"'));
	});
});

describe('an item deleted from a JSON list takes its comma along', () => {
	const LINES =
		'[\n  // Europe\n  { "id": 1 }, // one\n  { "id": 2 }, // two\n  { "id": 3 } // three\n]\n';
	it.each<[string, string, number, string]>([
		['the first', LINES, 0, LINES.replace('  { "id": 1 }, // one\n', '')],
		['one between', LINES, 1, LINES.replace('  { "id": 2 }, // two\n', '')],
		[
			'the last',
			LINES,
			2,
			LINES.replace(', // two\n  { "id": 3 } // three', ' // two')
		],
		['on one line, the first', '[{"a":1}, {"a":2}]', 0, '[{"a":2}]'],
		['on one line, the last', '[ {"a":1}, {"a":2} ]', 1, '[ {"a":1} ]'],
		[
			'the last of a list with trailing commas',
			'[\n  {"a":1},\n  {"a":2},\n]',
			1,
			'[\n  {"a":1},\n]'
		],
		['the only one', '[\n  {\n    "a": 1\n  }\n]\n', 0, '[]\n'],
		[
			'the only one beside a comment',
			'[\n  // none yet\n  {"a": 1}\n]',
			0,
			'[\n  // none yet\n]'
		],
		[
			'one that starts a line shared with the next',
			'[\n  {"a":1}, {"a":2},\n  {"a":3}\n]',
			0,
			'[\n  {"a":2},\n  {"a":3}\n]'
		],
		[
			'one that ends a line',
			'[\n  {"a":1}, {"a":2}, // a pair\n  {"a":3}\n]',
			1,
			'[\n  {"a":1}, // a pair\n  {"a":3}\n]'
		],
		[
			'one with a comma that starts a line',
			'[\n  {"a":1}\n, {"a":2}\n, {"a":3}\n]',
			2,
			'[\n  {"a":1}\n, {"a":2}\n]'
		]
	])('%s', (_, text, i, left) => {
		expect(del(text, i)).toBe(left);
	});

	it('in a nested list, and in a markdown file’s block', () => {
		const text = '{"orders": [{"id": 1}, {"id": 2}], "n": 2}';
		expect(del(text, 0, ['orders'])).toBe('{"orders": [{"id": 2}], "n": 2}');
		expect(add(text, 'id', '3', ['orders'])).toBe(
			text.replace('2}]', '2}, {"id": 3}]')
		);
		const md = `# Orders\n\n\`\`\`json #orders\n${LINES}\`\`\`\n\nEnd.\n`;
		const table = ['blocks', 1, 'value'];
		expect(result(deleteItem(md, [...table, 1], 'markdown'))).toBe(
			md.replace('  { "id": 2 }, // two\n', '')
		);
		expect(result(addItem(md, table, 'id', '4', 'markdown'))).toBe(
			md.replace('3 } // three', '3 }, // three\n  { "id": 4 }')
		);
	});
});

it('refuses what is no list of objects, and other formats', () => {
	expect(add('[]', 'a', '1')).toBe('place');
	expect(add('[1, 2]', 'a', '1')).toBe('place');
	expect(del('[1, 2]', 0)).toBe('place');
	expect(del('[{"a":1}]', 4)).toBe('place');
	expect(result(deleteItem('- a: 1\n', [0], 'yaml'))).toBe('format');
});

it('names the field a new item starts with: the first that holds plain values', () => {
	expect(newItemField([{ tags: ['x'], id: 1 }, { name: 'a' }])).toBe('id');
	expect(newItemField([null, { a: null }])).toBe('a');
	expect(newItemField([{ tags: [] }])).toBeUndefined();
	expect(newItemField([])).toBeUndefined();
	expect(newItemField([{ a: 1 }, 2])).toBeUndefined();
});

/** Draws seeded random numbers, so a failure repeats. */
function random(seed: number) {
	const next = () =>
		(seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x80000000;
	return <T>(of: readonly T[]): T => of[Math.floor(next() * of.length)];
}

it('adds to, deletes from and undoes random lists as a parse says, every comment of another item kept', () => {
	const pick = random(11);
	const chance = (of: number) => pick([...Array(of).keys()]) === 0;
	for (let round = 0; round < 1500; round++) {
		const eol = pick(['\n', '\r\n']);
		const gap = () => pick(['', ' ', eol, `${eol}  `, `${eol}${eol}\t`]);
		let n = 0;
		/** Writes spaces, now and then with a comment of its own number. */
		const trivia = (comments: boolean) => {
			if (!comments || !chance(3)) return gap();
			const c = `c${n++}`;
			return `${gap()}${chance(2) ? `/* ${c} */` : `// ${c}${eol}`}${gap()}`;
		};
		const comments = chance(2);
		const trailing = chance(3);
		const item = () => {
			const fields = ['id', 'zip', 'on']
				.filter((k) => k === 'id' || chance(2))
				.map(
					(k) => `"${k}":${gap()}${{ id: '7', zip: '"012"', on: 'null' }[k]}`
				);
			return `{${gap()}${fields.join(`,${gap()}`)}${trailing && chance(2) ? ',' : ''}${gap()}}`;
		};
		const items = Array.from({ length: pick([1, 2, 3, 5]) }, item);
		const list = `[${trivia(comments)}${items.join(`${trivia(comments)},${trivia(comments)}`)}${trivia(comments)}${trailing ? `,${trivia(comments)}` : ''}]`;
		const nested = chance(2);
		const text = nested ? `{"n": 1, "list": ${list}, "z": [{}]}` : list;
		const at = nested ? ['list'] : [];
		const read = (t: string) => {
			const v = parseResponse(t, 'a.json').value;
			return (nested ? (v as { list: unknown[] }).list : v) as unknown[];
		};
		const was = read(text);
		const kept = (t: string) => t.match(/c\d+/g)?.length ?? 0;
		const undone = (e: TextEdit) =>
			e.text!.slice(0, e.range!.start) + e.was + e.text!.slice(e.range!.end);

		const more = addItem(text, at, 'zip', '12', 'json');
		expect(more.refused, text).toBeUndefined();
		const texts = was.some((v) => !!(v as { zip?: string }).zip);
		expect(read(more.text!), text).toEqual([
			...was,
			{ zip: texts ? '12' : 12 }
		]);
		expect(kept(more.text!), text).toBe(kept(text));
		expect(undone(more)).toBe(text);
		const filled = editValue(
			more.text!,
			[...at, was.length, 'id'],
			'8',
			'json',
			'a.json'
		);
		expect(read(filled.text!).at(-1), text).toEqual({
			id: 8,
			zip: texts ? '12' : 12
		});

		const i = pick([...was.keys()]);
		const less = deleteItem(text, [...at, i], 'json');
		expect(less.refused, text).toBeUndefined();
		expect(read(less.text!), text).toEqual(was.toSpliced(i, 1));
		expect(undone(less)).toBe(text);
		// At most the comments on its own line went: one before its comma, one after.
		expect(kept(text) - kept(less.text!), text).toBeLessThanOrEqual(2);
	}
});
