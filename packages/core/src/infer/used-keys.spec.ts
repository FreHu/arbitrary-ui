import { describe, expect, it } from 'vitest';
import { placedOptions } from './as-shown';
import type { AuiOptions } from './aui';
import { parseMarkdown } from './markdown';
import { usedKeys, type DocumentUsing } from './used-keys';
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
});
