import { describe, expect, it } from 'vitest';
import { readText } from '@arbitrary-ui/viewer/source';
import type { SchemaErrors } from '@arbitrary-ui/viewer/render/schema-index';
import {
	cssSuggester,
	explainAt,
	keySuggester,
	shapeOf,
	problemMarks
} from './editor-help';

/** Returns the text a mark covers. */
const covered = (text: string, m: { from: number; to: number }) =>
	text.slice(m.from, m.to);

describe('problemMarks', () => {
	it('marks the last of a key written twice, the one shown', () => {
		const text = '{\n  "id": 1,\n  "id": 2\n}';
		const { duplicates } = readText(text, 'a.json');
		const [mark] = problemMarks(text, 'json', { duplicates });
		expect(covered(text, mark)).toBe('"id": 2');
		expect(mark.severity).toBe('warning');
		expect(mark.message).toContain('2');
	});

	it('marks a CSV row wider than its header on its line', () => {
		const text = 'name,amount\nAda,1\nBob,2\nCy,3,4\nDee,5\n';
		const { csvProblems } = readText(text, 'a.csv');
		const [mark] = problemMarks(text, 'csv', { csvProblems });
		expect(covered(text, mark)).toBe('Cy,3,4');
	});

	it('marks a value that breaks the schema, on its first line only', () => {
		const text = '{\n  "order": {\n    "id": 1\n  }\n}';
		const schema: SchemaErrors = {
			at: new Map([
				[
					'order',
					[
						{
							path: ['order'],
							keyword: 'type',
							expected: 'string',
							actual: 'object'
						}
					]
				]
			]),
			missing: new Map(),
			total: 1
		};
		const [mark] = problemMarks(text, 'json', { schema });
		expect(covered(text, mark)).toBe('"order": {');
		expect(mark.severity).toBe('error');
	});
});

describe('explainAt', () => {
	const text = '{ "createdAt": 1732550400, "name": "Ada" }';
	const value = JSON.parse(text);
	const explain = (at: string) =>
		explainAt(
			text,
			'json',
			value,
			{},
			{ locale: 'en', timeZone: 'UTC' },
			text.indexOf(at)
		);

	it('says what a value reads as and how it shows', () => {
		const said = explain('1732550400');
		expect(said?.text).toMatch(/^Date and time · .*2024/);
		expect(covered(text, said!)).toBe('"createdAt": 1732550400');
	});

	it('says nothing about text, which reads as written', () => {
		expect(explain('Ada')).toBeNull();
	});

	it.each([
		['probability', '0.8', '3.5', '0.8'],
		['cpuPercent', '0.4', '3', '0.4%'],
		['duration', '"45:00"', '"1:00:00"', '45 min']
	])(
		'explains a %s as its column reads it, settled by its other values',
		(key, one, other, shown) => {
			const list = `[{"${key}": ${one}}, {"${key}": ${other}}]`;
			const said = explainAt(
				list,
				'json',
				JSON.parse(list),
				{},
				{ locale: 'en', timeZone: 'UTC' },
				list.indexOf(one)
			);
			expect(said?.text.split(' · ')[1]).toBe(shown);
		}
	);

	it("explains a CSV's cell, as the table reads it", () => {
		const csv =
			'name,paid\nAda,2024-11-25T14:00:00Z\nBob,2024-11-26T09:00:00Z\n';
		const offset = csv.indexOf('2024-11-26');
		const said = explainAt(
			csv,
			'csv',
			readText(csv, 'a.csv').value,
			{},
			{ locale: 'en', timeZone: 'UTC' },
			offset
		);
		expect(said?.text).toMatch(/^Date and time · .*2024/);
		expect(covered(csv, said!)).toBe('2024-11-26T09:00:00Z');
	});
});

describe('keySuggester', () => {
	const suggest = keySuggester(
		shapeOf(() => ({
			orders: [{ status: 'paid' }, { status: 'open' }, { status: 'paid' }]
		}))
	);
	const at = (s: string) => suggest(s.replace('|', ''), s.indexOf('|'));

	it("offers the data's field names and paths where a key goes", () => {
		const found = at('{ "|" }');
		expect(found?.options.map((o) => o.label)).toEqual([
			'orders',
			'status',
			'$.orders',
			'$.orders[].status'
		]);
		expect(found?.from).toBe(3);
	});

	it("offers a field's values under its values", () => {
		const found = at('{ "status": { "values": { "|" } } }');
		expect(found?.options.map((o) => o.label)).toEqual(['paid', 'open']);
	});
});

it('cssSuggester offers field names inside [data-key="…"]', () => {
	const suggest = cssSuggester(() => ['amount', 'status']);
	const text = '.au-td[data-key="am';
	const found = suggest(text, text.length);
	expect(found?.from).toBe(text.length - 2);
	expect(found?.options.map((o) => o.label)).toEqual(['amount', 'status']);
	expect(suggest('.au-td { co', 11)).toBeNull();
});
