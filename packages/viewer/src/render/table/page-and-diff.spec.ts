// Holds the page and `diff` to one answer: what the page marks as different in a comparison, against what
// `arbitrary-ui diff` and Copy differences list of it, on inputs that once told them apart and on random pairs.
// `it.fails` marks an input they still disagree on: a fix makes it fail, and it becomes `it`.
import { describe, expect, it } from 'vitest';
import {
	readAui,
	inLanguage,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { compareRules } from '@arbitrary-ui/core/infer/compare';
import { diffRows } from '@arbitrary-ui/core/infer/diff';
import { ExpectedPlaces } from '@arbitrary-ui/core/infer/expected-places';
import { parseJson, stringify } from '@arbitrary-ui/core/infer/json';
import { listKeys } from '@arbitrary-ui/core/infer/list-keys';
import { comparisonOf, type Change } from '@arbitrary-ui/core/infer/patch';
import {
	comparesLanguages,
	isComparedColumn,
	pivotShape,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { pivotComparison, pivotDiffs, segmentsOf } from './comparison';

/** Reads options as an aui file holds them. */
const options = (aui: Record<string, unknown>): AuiOptions => {
	const read = readAui(JSON.stringify(aui));
	expect(read.errors).toEqual([]);
	return inLanguage(read.file, 'en');
};

/** Holds the files compared by name: two, or more for the page alone. */
type Files = Record<string, unknown>;

/** Lists the lines the page marks as different between objects, each by the names on the way to it. */
function onPage(
	value: Files,
	auiOptions: AuiOptions
): { at: string[]; row: Row }[] {
	const rules = compareRules(auiOptions, [], auiOptions.$, 1);
	const shape = pivotShape(value, 'differs', rules);
	if (shape.kind !== 'table') throw new Error('expected a table');
	const sides = shape.columns.filter(isComparedColumn);
	const all = Object.values(value);
	const keys = listKeys(() => [all], rules, comparesLanguages(value));
	const comparison = pivotComparison({
		keys,
		rows: shape.rows,
		sides,
		kind: 'differs',
		segments: shape.segments,
		placed: shape.placed,
		rules,
		expected:
			auiOptions.$?.expected
			&& new ExpectedPlaces(
				auiOptions.$.expected,
				[all[0], all[1]],
				rules,
				keys
			)
	});
	const differ = pivotDiffs(shape.rows, sides, 'differs', comparison);
	return shape.rows
		.filter(
			(r) => differ.get(r.key)?.size && !comparison.expected(r.key, sides[0])
		)
		.map((row) => ({ at: segmentsOf(shape.segments, row.key), row }));
}

const inDiff = (value: Files, auiOptions: AuiOptions): Change[] =>
	comparisonOf(value, auiOptions)!.changes;

/** Tells whether one of two places holds the other, or they are the same. */
const holds = (a: readonly string[], b: readonly string[]) =>
	(a.length < b.length ? a : b).every(
		(step, i) => step === a[i] && step === b[i]
	);

/** Names the place of a change: for an item added with nothing to name it, its list. */
const placeOf = (c: Change) =>
	c.path.at(-1) === '-' ? c.label.slice(0, -1) : c.label;

/** Says where the two disagree: a line marked that no change says, or a change that no line marks. */
function disagreements(value: Files, auiOptions: AuiOptions): string[] {
	const lines = onPage(value, auiOptions).map((l) => l.at);
	const changes = inDiff(value, auiOptions).map(placeOf);
	return [
		...lines
			.filter((l) => !changes.some((c) => holds(c, l)))
			.map((l) => `only the page: ${l.join(' › ')}`),
		...changes
			.filter((c) => !lines.some((l) => holds(c, l)))
			.map((c) => `only diff: ${c.join(' › ')}`)
	];
}

const pair = (before: string, after: string) => ({
	before: parseJson(before),
	after: parseJson(after)
});

describe('inputs that told the page and diff apart', () => {
	it('lists in any order, one item added: one difference, the item', () => {
		const value = pair(
			'{"r":[{"p":1,"q":1},{"p":1,"q":2},{"p":2,"q":1}]}',
			'{"r":[{"p":0,"q":0},{"p":1,"q":1},{"p":1,"q":2},{"p":2,"q":1}]}'
		);
		const aui = options({ r: { compare: { unordered: true } } });
		expect(onPage(value, aui).map((l) => [l.at[0], l.at[2]])).toEqual([
			['r', 'p'],
			['r', 'q']
		]);
		expect(new Set(onPage(value, aui).map((l) => l.at[1])).size).toBe(1);
		expect(inDiff(value, aui).map((c) => c.op)).toEqual(['add']);
	});

	it('a key with a dot beside a nested one that reads the same: a line each', () => {
		const value = pair('{"a.b":1,"a":{"b":2}}', '{"a.b":9,"a":{"b":2}}');
		expect(onPage(value, {}).map((l) => l.at)).toEqual([['a.b']]);
		expect(inDiff(value, {}).map((c) => c.label)).toEqual([['a.b']]);
	});

	it.each<[string, string, string]>([
		[
			'items in another order in a list inside a list',
			'{"m":[[{"id":1,"v":1},{"id":2,"v":2}]]}',
			'{"m":[[{"id":2,"v":2},{"id":1,"v":1}]]}'
		],
		[
			'the keys of an object in a mixed list in another order',
			'{"m":[1,{"a":1,"b":2}]}',
			'{"m":[1,{"b":2,"a":1}]}'
		],
		[
			'a zero at the end of a number past a double’s digits',
			'{"x":12345678901234567.890}',
			'{"x":12345678901234567.89}'
		]
	])('%s is no difference', (_, before, after) => {
		const value = pair(before, after);
		expect(onPage(value, {})).toEqual([]);
		expect(inDiff(value, {})).toEqual([]);
	});

	it('items without a key whose contents are in another order inside are no difference', () => {
		const value = pair(
			'{"m":[{"c":0},{"o":{"a":1,"b":2},"p":[{"x":1},{"y":2}]}]}',
			'{"m":[{"c":0},{"p":[{"y":2},{"x":1}],"o":{"b":2,"a":1}}]}'
		);
		expect(onPage(value, {})).toEqual([]);
		expect(inDiff(value, {})).toEqual([]);
	});

	it('the only item changed got another key, which isn’t compared: one removed, one added', () => {
		const lines = (id: number) => [
			{ id: 1, x: 1 },
			{ id, x: 2 }
		];
		const [before, after] = [2, 3].map((id) => [{ n: 'a', lines: lines(id) }]);
		const aui = options({ $: { view: 'diff' }, id: { compare: false } });
		const rules = compareRules(aui, [], aui.$, 2);
		expect(diffRows(before, after, undefined, rules).counts.changed).toBe(1);
		expect(
			comparisonOf({ before, after }, aui)!.changes.map((c) => c.op)
		).toEqual(['remove', 'add']);
	});

	it.fails(
		'an empty list that became an object whose fields are all left out',
		() => {
			const value = pair('{"b":[]}', '{"b":{"a":1}}');
			expect(disagreements(value, options(RULES['a field left out']))).toEqual(
				[]
			);
		}
	);

	it('a field named as every object has one, taken away, is removed', () => {
		const value = pair('{"a":{"constructor":1,"b":2}}', '{"a":{"b":2}}');
		expect(onPage(value, {}).map((l) => l.at)).toEqual([['a', 'constructor']]);
		expect(inDiff(value, {}).map((c) => c.op)).toEqual(['remove']);
	});

	it('an expected change on one item of a plain list is no difference', () => {
		const value = pair('{"tags":["a","b"]}', '{"tags":["a","c"]}');
		const aui = options({
			$: { expected: { '$.tags': { '1': { from: 'b', to: 'c' } } } }
		});
		expect(inDiff(value, aui)).toEqual([]);
		expect(onPage(value, aui)).toEqual([]);
	});

	it('the keys of an object in a table’s cell in another order are no difference', () => {
		const before = [{ id: 1, o: { a: 1, b: 2 } }];
		const after = [{ id: 1, o: { b: 2, a: 1 } }];
		expect(diffRows(before, after).counts.changed).toBe(0);
		expect(
			comparisonOf({ before, after }, { $: { view: 'diff' } })!.changes
		).toEqual([]);
	});
});

/** Makes the same random numbers from the same seed (mulberry32). */
function random(seed: number) {
	let a = seed;
	const next = () => {
		a = (a + 0x6d2b79f5) | 0;
		let x = Math.imul(a ^ (a >>> 15), 1 | a);
		x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
	const below = (n: number) => Math.floor(next() * n);
	return { below, pick: <T>(from: readonly T[]) => from[below(from.length)] };
}
type Random = ReturnType<typeof random>;

// Texts and numbers never read alike: on the page `1` and `"1"` agree and in a patch they don't, on purpose.
const VALUES = [0, 1, 2, 3.5, -7, 'x', 'y', 'red', true, false, null];
const KEYS = ['a', 'b', 'c', 'a.b', 'b.c', 'name', 'lines', 'tags', '1', '20'];

function anyValue(r: Random, depth: number): unknown {
	const kind = depth > 2 ? 0 : r.below(12);
	if (kind < 4) return r.pick(VALUES);
	if (kind < 6) return anyObject(r, depth + 1);
	const of = (make: (i: number) => unknown) =>
		Array.from({ length: r.below(4) }, (_, i) => make(i));
	if (kind === 6) return of((i) => ({ id: i + 1, ...anyObject(r, depth + 1) }));
	if (kind === 7) return of(() => anyObject(r, depth + 1));
	if (kind === 8)
		return of(() => of((i) => ({ id: i + 1, a: r.pick(VALUES) })));
	if (kind === 9)
		return of((i) => ({ code: `${i + 100}`, a: r.pick(VALUES), b: i }));
	if (kind === 10) return of(() => r.pick(VALUES));
	return of(() => anyValue(r, depth + 1));
}

const anyObject = (r: Random, depth: number): Record<string, unknown> =>
	Object.fromEntries(
		Array.from({ length: 1 + r.below(3) }, () => [
			r.pick(KEYS),
			anyValue(r, depth)
		])
	);

const shuffled = <T>(r: Random, list: readonly T[]): T[] =>
	list
		.map((v) => [r.below(1000), v] as const)
		.sort(([a], [b]) => a - b)
		.map(([, v]) => v);

/** Changes a value here and there, as a later version of it: a value, a key or an item more or less, another order. */
function changed(r: Random, v: unknown, depth: number): unknown {
	if (Array.isArray(v)) {
		let out = v.map((x: unknown) => changed(r, x, depth + 1));
		const what = r.below(8);
		if (what === 0) out = shuffled(r, out);
		if (what === 1) out.splice(r.below(out.length + 1), 1);
		if (what === 2) {
			const like = out.length && typeof out[0] === 'object' ? 7 : 0;
			out.splice(
				r.below(out.length + 1),
				0,
				like ? { id: 90 + r.below(9), ...anyObject(r, 3) } : r.pick(VALUES)
			);
		}
		return out;
	}
	if (v !== null && typeof v === 'object') {
		let entries = Object.entries(v).map(
			([k, x]) =>
				[
					k,
					['id', 'code'].includes(k) && r.below(20)
						? x
						: changed(r, x, depth + 1)
				] as const
		);
		const what = r.below(10);
		if (what === 0) entries = shuffled(r, entries);
		if (what === 1 && entries.length > 1)
			entries = entries.filter(([k], i) => k === 'id' || i > 0);
		if (what === 2) entries.push([r.pick(KEYS), anyValue(r, depth + 1)]);
		return Object.fromEntries(entries);
	}
	return r.below(6) ? v : r.pick(VALUES);
}

const RULES: Record<string, Record<string, unknown>> = {
	'no rule': {},
	'any order': { $: { compare: { unordered: true } } },
	'a tolerance': { $: { compare: { tolerance: 1 } } },
	'a field left out': { a: { compare: false } },
	'the key left out': { id: { compare: false } },
	'a key stated': { lines: { compare: { by: 'b' } } },
	'one item left out': { '$[].lines[0]': { compare: false } },
	'any order within a tolerance': {
		$: { compare: { unordered: true, tolerance: 1 } }
	}
};

describe('random pairs', () => {
	it.each(Object.keys(RULES))(
		'of objects under %s: the page marks what diff lists',
		(name) => {
			const auiOptions = options(RULES[name]);
			for (let seed = 1; seed <= 1000; seed++) {
				const r = random(seed);
				const before = anyObject(r, 0);
				const after = changed(r, before, 0);
				// Named as languages, the same two are matched as one thing translated.
				for (const value of [
					{ before, after },
					{ en: before, cs: after }
				])
					expect(
						disagreements(value, auiOptions),
						`seed ${seed}: ${stringify(value)}`
					).toEqual([]);
			}
		}
	);

	it('of three files: the page marks a field where diff lists one between any two of them', () => {
		for (let seed = 1; seed <= 1000; seed++) {
			const r = random(seed);
			const a = anyObject(r, 0);
			const value: Files = { a, b: changed(r, a, 0), c: changed(r, a, 0) };
			// A third file can give an item another name or place, so only the fields at the top are the same.
			const fields = (places: string[][]) => new Set(places.map(([at]) => at));
			expect(
				fields(onPage(value, {}).map((l) => l.at)),
				`seed ${seed}: ${stringify(value)}`
			).toEqual(
				fields(
					['ab', 'ac', 'bc'].flatMap(([x, y]) =>
						inDiff({ [x]: value[x], [y]: value[y] }, {}).map(placeOf)
					)
				)
			);
		}
	});

	it.each(Object.keys(RULES))(
		'of lists under %s: the page marks the items diff lists',
		(name) => {
			const auiOptions = options(RULES[name]);
			auiOptions.$ = { ...auiOptions.$, view: 'diff' };
			const rules = compareRules(auiOptions, [], auiOptions.$, 2);
			for (let seed = 1; seed <= 500; seed++) {
				const r = random(seed);
				const before = Array.from({ length: 1 + r.below(4) }, (_, i) => ({
					id: i + 1,
					...anyObject(r, 1)
				}));
				const after = changed(r, before, 0) as typeof before;
				if (!after.length) continue;
				const diff = diffRows(before, after, undefined, rules);
				const onlyOnce = new Set(
					diff.columns.filter((c) => c.side !== 'both').map((c) => c.name)
				);
				const marked = diff.rows
					.filter((x) => x.status !== 'same')
					.map((x) => x.label);
				const listed = comparisonOf({ before, after }, auiOptions)!
					.changes // A column only one side has is said of the column, not of each item.
					.filter((c) => c.label.length === 1 || !onlyOnce.has(c.label[1]))
					.map((c) => c.label[0]);
				expect(
					[...new Set(listed)].sort(),
					`seed ${seed}: ${stringify({ before, after })}`
				).toEqual([...new Set(marked)].sort());
			}
		}
	);
});
