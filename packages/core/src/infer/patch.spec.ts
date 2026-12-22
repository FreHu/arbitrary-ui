import { describe, expect, it } from 'vitest';
import { t } from '../i18n/language.svelte';
import { compareRules } from './compare';
import { pointerOf as pointer } from './guards';
import { parseAui, type AuiOptions } from './aui';
import { combineFiles } from '../input/combine';
import { parseResponse } from './wire';
import {
	comparisonOf,
	jsonPatch,
	markdownOf,
	valueChanges,
	type PatchOperation
} from './patch';

/** Applies RFC 6902's add, remove and replace to a copy, as a patch's reader would. */
function apply(doc: unknown, ops: PatchOperation[]): unknown {
	const root = { doc: structuredClone<unknown>(doc) };
	for (const op of ops) {
		const keys = op.path
			.split('/')
			.slice(1)
			.map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'));
		let parent = root as Record<string, unknown> | unknown[];
		let key: string = 'doc';
		for (const k of keys) {
			parent = (parent as Record<string, unknown>)[key] as typeof parent;
			key = k;
		}
		if (Array.isArray(parent)) {
			const i = key === '-' ? parent.length : Number(key);
			if (op.op === 'add') parent.splice(i, 0, op.value);
			else if (op.op === 'remove') parent.splice(i, 1);
			else parent[i] = op.value;
		} else if (op.op === 'remove') delete parent[key];
		else parent[key] = op.value;
	}
	return root.doc;
}

const auiOptions = (h: unknown): AuiOptions =>
	parseAui(JSON.stringify(h)).auiOptions;

describe('JSON Patch', () => {
	it('escapes ~ and / in a pointer', () => {
		expect(pointer(['a/b', 'c~d', 0])).toBe('/a~1b/c~0d/0');
	});

	it('without rules, applied to the first, gives the second', () => {
		const a = {
			name: 'x',
			gone: 1,
			tags: ['a', 'b', 'c'],
			nested: { deep: [1, 2], keep: true },
			'a/b': 1
		};
		const b = {
			name: 'y',
			tags: ['a', 'z'],
			nested: { deep: [1, 2, 3], keep: true },
			added: { n: 1 },
			'a/b': 2
		};
		const ops = jsonPatch(valueChanges(a, b));
		expect(apply(a, ops)).toEqual(b);
		expect(ops).toContainEqual({ op: 'remove', path: '/gone' });
		expect(ops).toContainEqual({
			op: 'replace',
			path: '/a~1b',
			value: 2
		});
	});

	it('matches a list of objects by id, as the comparison lines them up', () => {
		const a = {
			lines: [
				{ id: 1, qty: 1 },
				{ id: 2, qty: 1 },
				{ id: 3, qty: 1 }
			]
		};
		const b = {
			lines: [
				{ id: 3, qty: 1 },
				{ id: 1, qty: 5 },
				{ id: 4, qty: 1 }
			]
		};
		const changes = valueChanges(a, b);
		expect(jsonPatch(changes)).toEqual([
			{
				op: 'replace',
				path: '/lines/0/qty',
				value: 5
			},
			{ op: 'remove', path: '/lines/1' },
			{
				op: 'add',
				path: '/lines/-',
				value: { id: 4, qty: 1 }
			}
		]);
		expect(changes.map((c) => c.label.join('.'))).toEqual([
			'lines.1.qty',
			'lines.2',
			'lines.4'
		]);
	});

	it('leaves out what the rules say doesn’t count', () => {
		const h = auiOptions({
			$: { compare: { tolerance: 0.01 } },
			requestId: { compare: false },
			tags: { compare: { unordered: true } }
		});
		const rules = compareRules(h, [], h.$, 1);
		const changes = valueChanges(
			{
				requestId: 'a',
				price: 1,
				tags: ['x', 'y'],
				status: 'new'
			},
			{
				requestId: 'b',
				price: 1.001,
				tags: ['y', 'x', 'z'],
				status: 'old'
			},
			rules
		);
		expect(jsonPatch(changes)).toEqual([
			{
				op: 'add',
				path: '/tags/-',
				value: 'z'
			},
			{
				op: 'replace',
				path: '/status',
				value: 'old'
			}
		]);
	});
});

describe('the comparison a document is', () => {
	it('two files of objects: from the first to the second, as Markdown', () => {
		const c = comparisonOf(
			{
				'first-call': { requestId: 'a', order: { status: 'new', note: 'a`b' } },
				'second-call': {
					requestId: 'b',
					order: { status: 'paid', note: 'a`b' }
				}
			},
			auiOptions({ $: { view: 'pivot' }, requestId: { compare: false } })
		)!;
		expect(markdownOf(c.changes, c)).toBe(
			`**${t('patch.heading', { before: 'first-call', after: 'second-call' })}**

- ${t('patch.changed', { path: '`order.status`', before: '`new`', after: '`paid`' })}

${t('compare.leftOutByRules', { count: 1, n: '1', names: 'requestId' })}
`
		);
	});

	it('says how many differences the rules leave out, and in which fields', () => {
		const line = (price: number, tags: string[]) => ({ id: 'A', price, tags });
		const rules = {
			at: { compare: false },
			price: { compare: { tolerance: 1 } },
			tags: { compare: { unordered: true } },
			'$.*.lines.B': { compare: false }
		} as const;
		const of = (after: unknown) => {
			const before = { at: 1, same: 1, lines: [line(1, ['x', 'y'])] };
			return comparisonOf({ before, after }, auiOptions(rules))!;
		};
		const c = of({
			at: 2,
			same: 1,
			lines: [line(1.5, ['y', 'x']), { ...line(9, []), id: 'B' }]
		});
		expect(c.changes).toEqual([]);
		expect(c.leftOut).toEqual([
			t('compare.leftOutByRules', {
				count: 4,
				n: '4',
				names: 'at, lines[].price, lines[].tags, and lines[]'
			})
		]);
		expect(markdownOf(c.changes, c)).toContain(t('patch.noneCompared'));
		expect(
			of({ at: 1, same: 1, lines: [line(1, ['x', 'y'])] }).leftOut
		).toEqual([]);
		const whole = { $: { compare: false } };
		expect(
			comparisonOf({ a: { x: 1 }, b: { x: 2 } }, auiOptions(whole))!.leftOut
		).toEqual([t('compare.leftOutAll')]);
	});

	it('a rule that leaves out a column only one list has says nothing of it but that', () => {
		const lists = { a: [{ id: 1, old: 1 }], b: [{ id: 1, now: 2 }] };
		const c = comparisonOf(
			lists,
			auiOptions({
				$: { view: 'diff' },
				old: { compare: false },
				now: { compare: false }
			})
		)!;
		const text = markdownOf(c.changes, c, c.columns);
		expect(text).toContain(t('patch.noneCompared'));
		expect(text).toContain('old and now');
	});

	it('writes the two sides of a change so that they look apart', () => {
		const long = (end: string) => `${'word '.repeat(20)}${end}`;
		const a = { type: 1, none: null, empty: 'x', long: long('one') };
		const b = { type: '1', none: '', empty: '', long: long('two') };
		const c = comparisonOf({ a, b }, {})!;
		const text = markdownOf(c.changes, c);
		for (const sides of [
			'`1` → `"1"`',
			'`null` → `""`',
			'`x` → `""`',
			'one` → `…',
			'two`'
		])
			expect(text).toContain(sides);
	});

	it('a diff of two lists: rows by their key, a new column said once', () => {
		const before = [
			{ sku: 'A', price: 1 },
			{ sku: 'B', price: 2 },
			{ sku: 'C', price: 3 }
		];
		const after = [
			{
				sku: 'A',
				price: 1,
				stock: 4
			},
			{
				sku: 'C',
				price: 30,
				stock: 0
			},
			{
				sku: 'D',
				price: 5,
				stock: 1
			}
		];
		const c = comparisonOf(
			{ old: before, new: after },
			auiOptions({ $: { view: 'diff' } })
		)!;
		const ops = jsonPatch(c.changes);
		const sorted = (rows: unknown) =>
			[...(rows as { sku: string }[])].sort((x, y) =>
				x.sku.localeCompare(y.sku)
			);
		expect(sorted(apply(before, ops))).toEqual(sorted(after));
		expect(markdownOf(c.changes, c, c.columns)).toBe(
			[
				`**${t('patch.heading', { before: 'old', after: 'new' })}**`,
				'',
				`- ${t('patch.columnAdded', { column: '`stock`' })}`,
				`- ${t('patch.changed', { path: '`sku C.price`', before: '`3`', after: '`30`' })}`,
				`- ${t('patch.removed', { path: '`sku B`', value: '`{"sku":"B","price":2}`' })}`,
				`- ${t('patch.added', { path: '`sku D`', value: '`{"sku":"D","price":5,"stock":1}`' })}`,
				''
			].join('\n')
		);
	});

	it('three files have no patch from one to another', () => {
		expect(
			comparisonOf(
				{
					a: {},
					b: {},
					c: {}
				},
				auiOptions({ $: { view: 'pivot' } })
			)
		).toBeUndefined();
	});
});

describe('two configs whose keys were reordered', () => {
	it('show only the value that changed, not the lines that moved', () => {
		const before =
			'dag:\n  owner: data\n  conn: postgres://db-a\n  retries: 3\n  tags: [daily]\n';
		const after =
			'dag:\n  tags: [daily]\n  retries: 3\n  conn: postgres://db-b\n  owner: data\n';
		const c = combineFiles([
			{ name: 'dag.before.yaml', text: before },
			{ name: 'dag.after.yaml', text: after }
		]);
		const compared = comparisonOf(
			parseResponse(c.text).value,
			parseAui(c.auiText ?? '{}').auiOptions
		);
		expect(compared?.changes).toEqual([
			expect.objectContaining({
				op: 'replace',
				path: ['dag', 'conn'],
				before: 'postgres://db-a',
				after: 'postgres://db-b'
			})
		]);
	});
});

describe('expected changes between two objects', () => {
	it('are kept by place and field, set apart from the differences with their reasons', () => {
		const compared = comparisonOf(
			{
				first: { order: { shipping: { eta: '2026-11-12', carrier: 'PPL' } } },
				second: { order: { shipping: { eta: '2026-11-14', carrier: 'DPD' } } }
			},
			parseAui(
				JSON.stringify({
					$: {
						expected: {
							'$.order.shipping': {
								eta: {
									from: '2026-11-12',
									to: '2026-11-14',
									note: 'Carrier delay.'
								}
							}
						}
					}
				})
			).auiOptions
		);
		expect(compared?.changes.map((c) => c.path)).toEqual([
			['order', 'shipping', 'carrier']
		]);
		expect(compared?.expected).toEqual([
			expect.objectContaining({
				before: '2026-11-12',
				after: '2026-11-14',
				note: 'Carrier delay.'
			})
		]);
	});
});
