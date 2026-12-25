import { describe, expect, it } from 'vitest';
import {
	breakLines,
	brokenValues,
	checkedAgainst,
	schemaBreaks,
	schemaFile,
	MAX_SCHEMA_BREAKS
} from './schema-file';

/** Builds tickets, one with a misspelt priority. */
const tickets = () =>
	Array.from({ length: 2000 }, (_, n) => ({
		key: `OPS-${n + 1}`,
		priority: n === 42 ? 'hihg' : ['low', 'high'][n % 2]
	}));

describe('schemaFile', () => {
	it('writes the data’s schema, and tells where the data breaks it', () => {
		const { text, breaks, more } = schemaFile(tickets());
		// Most common first.
		expect(JSON.parse(text).items.properties.priority.enum).toEqual([
			'high',
			'low'
		]);
		expect(text.endsWith('}\n')).toBe(true);
		expect(breaks.map((b) => b.path)).toEqual(['$[42].priority']);
		expect(breaks[0].text).toMatch(/high/);
		expect(more).toBe(0);
	});

	it('keeps the comments in the schema by default, lists them apart or leaves them out', () => {
		const value = {
			orders: [
				{ id: 1, tags: ['a'] },
				{ id: 2, tags: [] }
			],
			locales: { 'cs-CZ': { decimal: ',' }, 'en-US': { decimal: '.' } }
		};
		const inline = schemaFile(value);
		expect(
			JSON.parse(inline.text).properties.orders.items.properties.id.$comment
		).toBe('In all 2 items. All are whole numbers');
		expect(inline.comments).toEqual([]);

		const listed = schemaFile(value, { comments: 'stdout' });
		expect(listed.text).not.toContain('$comment');
		expect(listed.comments).toEqual([
			'$.orders[].id: In all 2 items. All are whole numbers',
			'$.orders[].tags: In all 2 items',
			'$.locales: Keyed by name: 2 entries',
			'$.locales.*.decimal: In all 2 entries'
		]);

		const none = schemaFile(value, { comments: 'none' });
		expect(none.text).toBe(listed.text);
		expect(none.comments).toEqual([]);
	});
});

describe('schemaBreaks', () => {
	it('tells the first breaks by path and counts the rest', () => {
		const value = Array.from({ length: MAX_SCHEMA_BREAKS + 5 }, () => 'x');
		const { breaks, more } = schemaBreaks(value, {
			type: 'array',
			items: { type: 'integer' }
		});
		expect(breaks).toHaveLength(MAX_SCHEMA_BREAKS);
		expect(breaks[0].path).toBe('$[0]');
		expect(more).toBe(5);
	});

	it('counts a value that breaks two rules once, listed or not', () => {
		const found = schemaBreaks(Array(MAX_SCHEMA_BREAKS + 1).fill('a'), {
			type: 'array',
			items: { type: 'string', minLength: 3, pattern: '^\\d+$' }
		});
		expect(brokenValues(found)).toBe(MAX_SCHEMA_BREAKS + 1);
		const { lines, more } = breakLines(found);
		expect(new Set(lines.map((l) => l.split(':')[0])).size + more).toBe(
			MAX_SCHEMA_BREAKS + 1
		);
		expect(breakLines(found, 3).more).toBe(MAX_SCHEMA_BREAKS - 1);
	});

	it('counts each missing field, past those listed too', () => {
		const found = schemaBreaks(
			Array.from({ length: MAX_SCHEMA_BREAKS }, () => ({})),
			{ items: { required: ['a/b', 'c'] } }
		);
		expect(found.breaks[1].path).toBe('$[0].c');
		expect(brokenValues(found)).toBe(2 * MAX_SCHEMA_BREAKS);
	});
});

describe('breakLines', () => {
	const found = {
		breaks: ['a', 'b', 'c', 'd'].map((p) => ({
			at: [],
			path: `$.${p}`,
			text: 'Expected a number'
		})),
		more: 6
	};

	it('writes each break as its path and text, counting the rest', () => {
		expect(breakLines(found)).toEqual({
			lines: [
				'$.a: Expected a number',
				'$.b: Expected a number',
				'$.c: Expected a number',
				'$.d: Expected a number'
			],
			more: 6
		});
		expect(breakLines(found, 1)).toEqual({
			lines: ['$.a: Expected a number'],
			more: 9
		});
	});
});

describe('a masked field', () => {
	const rows = Array.from({ length: 1000 }, (_, i) => ({
		status: ['paid', 'due'][i % 2],
		owner: { salary: 43_000 + (i % 7) }
	}));
	rows[7].status = 'dueee';

	it('is told by its type alone, and no value of it as a mistake', () => {
		const auiOptions = {
			status: { mask: 'redact' },
			'$[].owner.salary': { mask: 'redact' }
		} as const;
		const { text, breaks, comments } = schemaFile(rows, {
			auiOptions,
			comments: 'stdout'
		});
		const { properties } = JSON.parse(text).items;
		expect(properties.status).toEqual({ type: 'string' });
		expect(properties.owner.properties.salary).toEqual({ type: 'integer' });
		expect(breaks).toEqual([]);
		expect([text, ...comments].join('\n')).not.toMatch(/paid|due|43/);
	});

	it('is told by its type alone where the mask names one place', () => {
		const names = ['ann', 'bob', 'eva'];
		// Keyed by name, so all three share one place in the schema.
		const staff = Object.fromEntries(
			names.map((name) => [
				name,
				{ log: rows.map((_, i) => ({ grade: `${name}${i % 2}` })) }
			])
		);
		for (const [value, auiOptions] of [
			[{ staff }, { ann: { mask: 'redact' } }],
			[{ staff }, { '$.staff.ann': { mask: 'redact' } }],
			[
				rows.map((r, i) => (i ? r : { ...r, status: 'ann' })),
				{ '$[0].status': { mask: 'redact' } }
			]
		] as const) {
			const { text } = schemaFile(value, { auiOptions });
			expect(text).toMatch(/bob0|"owner"/);
			expect(text).not.toMatch(/ann\d|"ann"(?!:)/);
		}
	});

	it('is not quoted in an object that is an exception', () => {
		const value = Array.from({ length: 1200 }, (_, i) => ({
			owner: i === 5 ? { salary: 43_000 } : 'Ann'
		}));
		const { text } = schemaFile(value, {
			auiOptions: { salary: { mask: 'redact' } }
		});
		expect(text).toContain('Exceptions: 1 object"');
	});

	it('that is always null is told by nothing', () => {
		const { text } = schemaFile(
			{ salary: null },
			{ auiOptions: { salary: { mask: 'redact' } } }
		);
		expect(JSON.parse(text).properties).toEqual({ salary: {} });
	});

	it('on "$", leaves the type of the whole alone', () => {
		const { text } = schemaFile(rows, {
			auiOptions: { $: { mask: 'redact' } }
		});
		expect(Object.keys(JSON.parse(text)).toSorted()).toEqual([
			'$schema',
			'type'
		]);
	});
});

describe('checkedAgainst', () => {
	const rows = '{"items":{"properties":{"n":{"type":"integer","maximum":5}}}}';

	it('counts values, not broken rules, past any limit', () => {
		expect(checkedAgainst([{ n: 7.5 }, { n: 2 }], rows)).toEqual({ broken: 1 });
		const many = Array.from({ length: 12_000 }, () => ({ n: 9 }));
		expect(checkedAgainst(many, rows)).toEqual({ broken: 12_000 });
	});

	it('reads what the schema refers to', () => {
		expect(
			checkedAgainst(['x'], '{"items":{"$ref":"n.json"}}', {
				'n.json': '{"type":"number"}'
			})
		).toEqual({ broken: 1 });
	});

	it('gives a reason in place of a number where the schema can’t be used', () => {
		for (const text of ['{ nope', '3'])
			expect(checkedAgainst([], text)).toEqual({
				unchecked: expect.stringMatching(/./) as string
			});
	});
});
