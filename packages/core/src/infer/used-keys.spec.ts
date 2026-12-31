import { describe, expect, it } from 'vitest';
import { placedOptions } from './as-shown';
import type { AuiOptions } from './aui';
import { parseMarkdown } from './markdown';
import { onlyUsed, usedKeys, type DocumentUsing } from './used-keys';
import { parseResponse } from './wire';
import { NOTE_COLUMN } from './shape';

/** Lists the keys of `auiOptions` that `value` has a use for. */
const used = (
	value: unknown,
	auiOptions: AuiOptions,
	more: Partial<DocumentUsing> = {}
) =>
	[
		...usedKeys(Object.keys(auiOptions), {
			value,
			auiOptions: placedOptions(value, auiOptions),
			...more
		})
	].sort();

const L = { label: 'L' };

describe('usedKeys', () => {
	it('keeps a name and a place the document has, "$" and a column of ours, and no other', () => {
		expect(
			used([{ id: 1, at: { city: 'Brno' } }], {
				$: L,
				id: L,
				client: L,
				'$[].at.city': L,
				'$[].at.zip': L,
				'$.rows[].id': L,
				[NOTE_COLUMN]: L
			})
		).toEqual([NOTE_COLUMN, '$', '$[].at.city', 'id'].sort());
	});

	it('keeps a column options add, the file’s own too', () => {
		const compute = { $: { compute: { vat: 'net * 0.2' } }, vat: L, tax: L };
		expect(used([{ net: 1 }], compute)).toEqual(['$', 'vat']);
		expect(
			used(
				[{ net: 1 }],
				{ level: L },
				{ schemaOptions: { $: { compute: { level: '"info"' } } } }
			)
		).toEqual(['level']);
	});

	it('keeps what names a value inside a text of JSON', () => {
		expect(used([{ body: '{"user":1}' }], { user: L, gone: L })).toEqual([
			'user'
		]);
	});

	it('keeps a place in a document as the page unwraps it', () => {
		const graph = { data: { users: { edges: [{ node: { name: 'Ann' } }] } } };
		expect(
			used(graph, { '$.data.users[].name': L, '$.data.users[].age': L })
		).toEqual(['$.data.users[].name']);
	});

	it('goes by where a selected part sits', () => {
		const at = { path: ['data', 'items'] };
		expect(
			used([{ id: 1 }], { '$.data.items[].id': L, '$.data.total': L }, at)
		).toEqual(['$.data.items[].id']);
	});

	it('keeps a column of two lists compared as one table', () => {
		const pair = { a: [{ id: 1, n: 1 }], b: [{ id: 1, n: 2 }] };
		expect(used(pair, { $: { view: 'diff' }, '$[].n': L, gone: L })).toEqual([
			'$',
			'$[].n'
		]);
	});

	it('keeps what names a block or a file embedded that goes, or a column that file adds', () => {
		const doc = parseMarkdown(
			'[T](t.csv "embed")\n\n[Gone](gone.csv "embed")\n\n```csv #sales\na\n1\n```\n'
		);
		const options = {
			ms: L,
			total: L,
			other: L,
			a: L,
			'$.blocks.t[].ms': L,
			'$.blocks.sales[].a': L,
			'$.blocks.gone[].x': L
		};
		const embedded = new Map([
			[
				't.csv',
				{
					value: [{ ms: 1 }],
					auiOptions: { '$.blocks[0].value': { compute: { total: 'ms * 2' } } }
				}
			]
		]);
		expect(used(doc, options, { embedded })).toEqual(
			['ms', 'total', 'a', '$.blocks.t[].ms', '$.blocks.sales[].a'].sort()
		);
	});

	it('keeps a column of two lists compared that a file embedded shows', () => {
		const doc = parseMarkdown('[Two](two.json "embed")\n');
		const embedded = new Map([
			[
				'two.json',
				{
					value: { a: [{ sku: 1, n: 1 }], b: [{ sku: 1, n: 2 }] },
					auiOptions: { '$.blocks[0].value': { view: 'diff' as const } }
				}
			]
		]);
		expect(
			used(doc, { '$.blocks.two[].n': L, '$.blocks.two[].x': L }, { embedded })
		).toEqual(['$.blocks.two[].n']);
	});

	it('keeps a column of a table with a row per item of its lists, by the place the app gives it', () => {
		const orders = [
			{ id: 1, lines: [{ sku: 'a' }] },
			{ id: 2, lines: [{ sku: 'b' }] }
		];
		const options = { '$[].sku': L, '$[].lines': L, '$[].gone': L };
		expect(used(orders, { $: { unnest: ['lines'] }, ...options })).toEqual([
			'$',
			'$[].lines',
			'$[].sku'
		]);
		// As the file states it itself, and further down.
		const inside = {
			schemaOptions: { '$.orders': { unnest: ['lines'] } }
		};
		expect(
			used({ orders }, { '$.orders[].sku': L, '$.orders[].no': L }, inside)
		).toEqual(['$.orders[].sku']);
	});

	it('keeps a column of objects shown side by side, which is a field of theirs', () => {
		const texts = { en: { save: 'Save' }, sk: { save: 'Uložiť' } };
		expect(used(texts, { '$[].sk': L, '$[].de': L, '$[].save': L })).toEqual([
			'$[].save',
			'$[].sk'
		]);
		expect(used({ all: texts }, { '$.all[].sk': L, '$.all[].de': L })).toEqual([
			'$.all[].sk'
		]);
	});

	it('keeps the columns of a CSV with a header and no rows, or no value in one', () => {
		const read = (text: string) => {
			const { value, comments } = parseResponse(text, 't.csv');
			return used(
				value,
				{ id: L, '$[].note': L, gone: L },
				{ schemaOptions: comments }
			);
		};
		expect(read('id,note\n')).toEqual(['$[].note', 'id']);
		expect(read('id,note\n1,\n2,\n')).toEqual(['$[].note', 'id']);
	});

	it('keeps what names a block of an embedded markdown file', () => {
		const doc = parseMarkdown('[P](p.md "embed")\n');
		const embedded = new Map([
			[
				'p.md',
				{
					value: parseMarkdown('# P\n\n```csv #sales\ndeep\n1\n```\n'),
					auiOptions: {}
				}
			]
		]);
		expect(
			used(
				doc,
				{
					'$.blocks.p.blocks.sales[].deep': L,
					'$.blocks.p.blocks.sales[].no': L,
					'$.blocks.p.blocks.gone[].deep': L
				},
				{ embedded }
			)
		).toEqual(['$.blocks.p.blocks.sales[].deep']);
	});
});

describe('onlyUsed', () => {
	it('keeps what hides, whatever it names, and nothing else of an unused key', () => {
		expect(
			onlyUsed(
				{
					id: L,
					pay: { label: 'Salary', hidden: true, mask: 'redact' },
					gone: L
				},
				new Set(['id'])
			)
		).toEqual({ id: L, pay: { hidden: true, mask: 'redact' } });
	});
});
