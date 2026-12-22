// A mask that hides nothing is never silent: each way one is written and dropped gets a line here.
import { describe, expect, it } from 'vitest';
import type { AuiOptions } from './aui';
import { parseMarkdown } from './markdown';
import { unusedMasks } from './unused-masks';

const people = [
	{ name: 'Ann', email: 'a@x.cz', card: { number: 1 } },
	{ name: 'Bob', text: '{"phone": "123"}', empty: null }
];
const page = parseMarkdown(
	'---\nowner: a@x.cz\n---\n\nBy Ann\n\n| id | email |\n| - | - |\n| 1 | a@x.cz |\n\n```json #sales\n[{"email": "a@x.cz"}]\n```\n'
);
/** Lists which of the masks at `patterns` hide nothing in `value`. */
const unused = (
	value: unknown,
	patterns: string[],
	auiOptions: AuiOptions = {}
) =>
	unusedMasks(patterns, value, {
		...auiOptions,
		...Object.fromEntries(patterns.map((p) => [p, { mask: 'redact' }]))
	});

describe('masks that hide nothing', () => {
	it.each<[string, unknown, string[]]>([
		[
			'by name and by path, an empty value and one in a text of JSON among them',
			people,
			['email', 'number', 'phone', 'empty', '$', '$[*].email', '$[1].name']
		],
		[
			'in markdown: front matter, a paragraph, a table, a named block',
			page,
			[
				'owner',
				'$.blocks[0]',
				'$.blocks[0].text',
				'$.blocks[1]',
				'$.blocks.sales',
				'$.blocks.sales[].email',
				'id'
			]
		],
		['in one of two files compared', { a: people, b: [] }, ['$[][].email']]
	])('are none of those that match %s', (_, value, patterns) => {
		expect(unused(value, patterns)).toEqual([]);
	});

	it.each<[string, unknown, string, string | undefined]>([
		['a misspelt name', people, 'emial', 'email'],
		['a name in another case', people, 'Email', 'email'],
		['a misspelt path', people, '$[].emial', '$[].email'],
		['a path from a level too low', people, '$.email', undefined],
		['a place past the end', people, '$[7].email', undefined],
		['a block that is gone', page, '$.blocks.orders[].email', undefined],
		['a paragraph that is gone', page, '$.blocks[9]', undefined],
		['a field a block lacks', page, '$.blocks.sales[].mail', undefined]
	])('name %s, with the closest there is', (_, value, pattern, suggestion) => {
		expect(unused(value, [pattern])).toEqual([
			{ name: pattern, ...(suggestion && { suggestion }) }
		]);
	});

	it('are none on a column the options add, which is masked', () => {
		const options: AuiOptions = { $: { compute: { full: 'name' } } };
		expect(unused(people, ['full', '$[].full'], options)).toEqual([]);
	});

	it('name one on a field of two texts compared, whose fields only markdown has', () => {
		const text = (language?: string) =>
			unused({ a: 'email: x', b: 'email: y' }, ['email'], {
				$: { view: 'diff', ...(language && { language }) }
			});
		expect(text()).toHaveLength(1);
		const doc = '---\nemail: x\n---\n';
		const options: AuiOptions = { $: { view: 'diff', language: 'md' } };
		expect(unused({ a: doc, b: doc }, ['email'], options)).toEqual([]);
	});

	it('leave open what a file embedded and not read may hold, and only that', () => {
		const doc = parseMarkdown('[People](people.csv "embed")\n');
		expect(
			unused(doc, ['email', '$.blocks.people[].email', '$.blocks.gone'])
		).toEqual([{ name: '$.blocks.gone' }]);
	});
});
