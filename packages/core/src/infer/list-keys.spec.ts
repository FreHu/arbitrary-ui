import { describe, expect, it } from 'vitest';
import { parseAui } from './aui';
import { compareRules, differingCells, sameUnder } from './compare';
import { diffRows, keyCandidates } from './diff';
import { pairLists } from './list-keys';
import { itemKeyField } from './notes';
import { comparisonOf, markdownOf } from './patch';
import { pivotShape } from './shape';

type Rows = Record<string, unknown>[];

const optionsOf = (aui: object) => parseAui(JSON.stringify(aui)).auiOptions;

/** Lists what changed between two documents, as Copy differences writes it. */
function said(a: object, b: object, aui: object = {}): string[] {
	const c = comparisonOf({ a, b }, optionsOf(aui))!;
	return c.changes.map((x) => `${x.op} ${x.label.join('.')}`);
}

/** Lists the lines of the comparison's table that differ. */
function flagged(sides: Record<string, unknown>, aui: object = {}): string[] {
	const o = optionsOf(aui);
	const rules = compareRules(o, [], o.$, 1);
	const shape = pivotShape(sides, 'differs', rules);
	if (shape.kind !== 'table') throw new Error(shape.kind);
	return shape.rows
		.filter(
			(r) =>
				differingCells(r, Object.keys(sides), (x, y) =>
					sameUnder(x, y, rules, {
						path: shape.placed!.get(String(r.key)),
						named: shape.segments!.get(String(r.key)),
						loose: true
					})
				).size
		)
		.map((r) => String(r.key));
}

/** Tells the key guessed for two lists, as a diff of them matches by it. */
const keyOf = (a: Rows, b: Rows) => diffRows(a, b).key;

const lines = (...skus: string[]) =>
	skus.map((SKU, i) => ({ SKU, price: (i + 1) * 10 }));

describe('pairLists', () => {
	const a = [
		{ sku: 'A', n: 1 },
		{ sku: 'B', n: 2 }
	];
	const b = [
		{ sku: 'B', n: 1 },
		{ sku: 'C', n: 3 },
		{ sku: 'A', n: 2 }
	];
	const keys = { guess: () => 'sku', languages: false };
	const rules = compareRules(
		optionsOf({ $: { compare: { unordered: true, tolerance: 1 } } }),
		[],
		{ compare: { unordered: true, tolerance: 1 } },
		1
	);

	it.each([
		['the key guessed', undefined, 'name', ['A 0 2', 'B 1 0', 'C - 1']],
		['a field stated', { by: 'n' }, 'name', ['1 0 0', '2 1 2', '3 - 1']],
		['place', { match: 'position' }, 'place', ['0 0 0', '1 1 1', '2 - 2']],
		[
			'a key though in any order',
			{ unordered: true },
			'name',
			['A 0 2', 'B 1 0', 'C - 1']
		],
		[
			'what they are the same as',
			{ match: 'values', unordered: true },
			'sameness',
			['0 0 2', '1 1 0', '2 - 1']
		]
	] as const)('pairs items by %s', (_, rule, by, items) => {
		const same = rules!.same;
		const pairs = pairLists([a, b], rule, { keys, same });
		expect(pairs.by).toBe(by);
		expect(
			[...pairs.items].map(([name, at]) =>
				[name, ...at.map((i) => i ?? '-')].join(' ')
			)
		).toEqual(items);
	});

	it('pairs values that are no objects by their place, or in any order as the rules find them the same', () => {
		const pairs = (rule: object) =>
			[
				...pairLists(
					[
						[1, 5],
						[5.5, 1]
					],
					rule,
					{ same: rules!.same }
				).items
			].map(([, at]) => at);
		expect(pairs({})).toEqual([
			[0, 0],
			[1, 1]
		]);
		expect(pairs({ unordered: true })).toEqual([
			[0, 1],
			[1, 0]
		]);
	});
});

describe('a list inside a compared file', () => {
	const before = { sheet: 'May', lines: lines('A-1', 'B-2', 'C-3') };
	const after = structuredClone(before);
	after.lines.unshift({ SKU: 'N-0', price: 5 });

	it('matches by its key: a line added at the top is one difference', () => {
		expect(said(before, after)).toEqual(['add lines.N-0']);
		expect(flagged({ before, after })).toEqual([
			'lines.N-0.SKU',
			'lines.N-0.price'
		]);
	});

	it('is the same in any order, as at the top', () => {
		const turned = { ...before, lines: [...before.lines].reverse() };
		expect(said(before, turned)).toEqual([]);
		expect(flagged({ before, turned })).toEqual([]);
		expect(
			diffRows([{ id: 1, ...before }], [{ id: 1, ...turned }]).counts.same
		).toBe(1);
	});

	it('of plain values keeps its order', () => {
		expect(said({ tags: ['a', 'b'] }, { tags: ['b', 'a'] })).toEqual([
			'replace tags.0',
			'replace tags.1'
		]);
	});

	it('matches in three files', () => {
		const third = structuredClone(after);
		third.lines[2].price = 21;
		expect(flagged({ before, after, third })).toEqual([
			'lines.B-2.price',
			'lines.N-0.SKU',
			'lines.N-0.price'
		]);
	});

	it('matches inside the rows of a diff', () => {
		const rows = (doc: object) => [{ id: 7, ...doc }];
		const c = comparisonOf(
			{ a: rows(before), b: rows(after) },
			optionsOf({ $: { view: 'diff' } })
		)!;
		expect(c.changes.map((x) => x.label)).toEqual([['id 7', 'lines', 'N-0']]);
	});

	it('goes by one key at one path, that tells the items of each list apart', () => {
		const order = (id: number, ...rows: Rows) => ({ id, lines: rows });
		const a = {
			orders: [
				order(1, { sku: 'A', name: 'x' }, { sku: 'B', name: 'y' }),
				order(2, { sku: 'A', name: 'x' }, { sku: 'A', name: 'y' })
			]
		};
		const b = structuredClone(a);
		// By sku, which order 2 repeats, the first line would be one renamed; by name it is another line.
		b.orders[0].lines[0].name = 'z';
		expect(said(a, b)).toEqual([
			'remove orders.1.lines.x',
			'add orders.1.lines.z'
		]);
	});

	it('matches by the aui file’s `by` before any key guessed', () => {
		const a = {
			l: [
				{ id: 1, code: 'A' },
				{ id: 2, code: 'B' }
			]
		};
		const b = {
			l: [
				{ id: 2, code: 'A' },
				{ id: 1, code: 'B' }
			]
		};
		expect(said(a, b)).toEqual(['replace l.1.code', 'replace l.2.code']);
		expect(said(a, b, { l: { compare: { by: 'code' } } })).toEqual([
			'replace l.A.id',
			'replace l.B.id'
		]);
	});
});

/** Holds lists as real files have them, each with one edit, and how many differences it is. */
const EDITS: [what: string, before: Rows, after: Rows, differences: number][] =
	[
		[
			'the addresses of two servers',
			[
				{ url: 'https://api.x/v1', description: 'Production' },
				{ url: 'https://s.x/v1', description: 'Staging' }
			],
			[
				{ url: 'https://api.x/v2', description: 'Production' },
				{ url: 'https://s.x/v2', description: 'Staging' }
			],
			2
		],
		['the address of one', [{ url: '/v1' }], [{ url: '/v2' }], 1],
		[
			'the amount of a payment',
			[{ amount: 10, currency: 'EUR', paidAt: '2026-01-02' }],
			[{ amount: 12, currency: 'EUR', paidAt: '2026-01-02' }],
			1
		],
		[
			'a street',
			[{ street: 'Dlouha 1', city: 'Praha', zip: '11000' }],
			[{ street: 'Kratka 5', city: 'Praha', zip: '11000' }],
			1
		],
		[
			'one point of a path',
			[
				{ x: 1, y: 2 },
				{ x: 3, y: 4 }
			],
			[
				{ x: 1, y: 2 },
				{ x: 3.5, y: 4 }
			],
			1
		],
		[
			'the prices of tiers, written before what tells them apart',
			[
				{ price: 10, min: 1 },
				{ price: 9, min: 10 },
				{ price: 8, min: 100 }
			],
			[
				{ price: 11, min: 1 },
				{ price: 9.5, min: 10 },
				{ price: 8, min: 100 }
			],
			2
		],
		[
			'the stock of two sizes, swapped',
			[
				{ stock: 3, size: 'S', bin: 1 },
				{ stock: 5, size: 'M', bin: 2 }
			],
			[
				{ stock: 5, size: 'S', bin: 1 },
				{ stock: 3, size: 'M', bin: 2 }
			],
			2
		],
		[
			'a tax rate and its amount',
			[{ rate: 0.21, amount: 21 }],
			[{ rate: 0.2, amount: 20 }],
			2
		],
		[
			'a menu’s titles, translated',
			[
				{ title: 'Home', href: '/' },
				{ title: 'Prices', href: '/prices' }
			],
			[
				{ title: 'Domů', href: '/' },
				{ title: 'Ceny', href: '/prices' }
			],
			2
		],
		[
			'all of a FAQ, translated',
			[
				{ question: 'How much?', answer: 'A lot' },
				{ question: 'When?', answer: 'Soon' }
			],
			[
				{ question: 'Kolik?', answer: 'Hodně' },
				{ question: 'Kdy?', answer: 'Brzy' }
			],
			4
		],
		[
			'ids given anew on every call, and one quantity',
			[
				{ id: 'u1', sku: 'A', q: 1 },
				{ id: 'u2', sku: 'B', q: 2 }
			],
			[
				{ id: 'u8', sku: 'A', q: 1 },
				{ id: 'u9', sku: 'B', q: 3 }
			],
			3
		],
		[
			'numbered lines, one added at the top',
			[
				{ lineNumber: 1, sku: 'A', qty: 1 },
				{ lineNumber: 2, sku: 'B', qty: 2 }
			],
			[
				{ lineNumber: 1, sku: 'N', qty: 9 },
				{ lineNumber: 2, sku: 'A', qty: 1 },
				{ lineNumber: 3, sku: 'B', qty: 2 }
			],
			3
		]
	];

describe('what changed in a list', () => {
	for (const [what, before, after, differences] of EDITS)
		it(`is counted: ${what}`, () => {
			expect(said({ list: before }, { list: after })).toHaveLength(differences);
			const top = comparisonOf(
				{ before, after },
				optionsOf({ $: { view: 'diff' } })
			)!;
			expect(top.changes).toHaveLength(differences);
		});
});

describe('the key guessed', () => {
	it('is a field whose name says nothing where its values prove it', () => {
		const a = [
			{ note: 'x', Objednávka: 'O-1' },
			{ note: 'x', Objednávka: 'O-2' }
		];
		expect(keyOf(a, [{ note: 'n', Objednávka: 'O-9' }, ...a])).toBe(
			'Objednávka'
		);
		expect(keyOf(a, a.slice(1))).toBe('Objednávka');
		const other = [{ note: 'x', Objednávka: 'O-3' }, a[1]];
		expect(keyOf(a, other)).toBeUndefined();
	});

	it('is a text before a number, where neither name says anything', () => {
		const before = [
			{ qty: 1, ean: '859001', product: 'Lamp' },
			{ qty: 2, ean: '859002', product: 'Desk' },
			{ qty: 5, ean: '859003', product: 'Sofa' }
		];
		// The desk is gone, and the lamp's quantity is now the desk's.
		const after = [{ ...before[0], qty: 2 }, before[2]];
		const ofNumbers = (rows: typeof before) =>
			rows.map(({ qty, ean }) => ({ qty, ean }));
		expect(keyOf(before, after)).toBe('product');
		expect(keyOf(ofNumbers(before), ofNumbers(after))).toBe('ean');
		expect(said({ list: before }, { list: after })).toEqual([
			'replace list.Lamp.qty',
			'remove list.Desk'
		]);
	});

	it('is a named field before one proved by its values', () => {
		const a = [
			{ ean: 1, name: 'A' },
			{ ean: 2, name: 'B' }
		];
		expect(keyCandidates(a, [...a])).toEqual(['name', 'ean']);
	});

	it('is a place only where no other field is named', () => {
		const a = [
			{ lineNumber: 1, sku: 'A' },
			{ lineNumber: 2, sku: 'B' }
		];
		expect(keyCandidates(a, [...a])).toEqual(['sku', 'lineNumber']);
		const unnamed = a.map(({ lineNumber, sku }) => ({ lineNumber, text: sku }));
		expect(keyOf(unnamed, [...unnamed])).toBe('lineNumber');
		const numbered = a.map(({ sku }, i) => ({ id: i + 1, sku }));
		expect(keyOf(numbered, [...numbered])).toBe('id');
	});

	it('for notes on one list stays the one they were saved by', () => {
		expect(
			itemKeyField([
				{ lineNumber: 1, sku: 'A' },
				{ lineNumber: 2, sku: 'B' }
			])
		).toBe('lineNumber');
	});
});

describe('a name as the key', () => {
	const people = (...names: string[]) =>
		names.map((name, i) => ({ name, desk: `D${i}`, floor: i }));

	it('takes more than one value in common by chance', () => {
		const before = people('Jana Novak', 'Petr', 'Eva', 'Ivan');
		const after = people('Jana Nová', 'Petr', 'Ema', 'Ivo');
		expect(keyOf(before, after)).not.toBe('name');
		expect(said({ list: before }, { list: after })).toHaveLength(3);
	});

	it('is one where most of the shorter list has it', () => {
		const before = people('web', 'db', 'cache');
		const after = people('proxy', 'web', 'db', 'cache', 'mail');
		expect(keyOf(before, after)).toBe('name');
		expect(keyOf(people('web'), people('proxy', 'web'))).toBe('name');
	});
});

describe('a list in two languages', () => {
	const lists = (field: string) => [
		[
			{ [field]: 'Email', text: 'Send to {address}' },
			{ [field]: 'Done', text: 'Sent {count} mails' },
			{ [field]: 'Info', text: 'More' }
		],
		[
			{ [field]: 'Email', text: 'Poslat na {address}' },
			{ [field]: 'Hotovo', text: 'Odesláno {count} mailů' },
			{ [field]: 'Info', text: 'Více' }
		]
	];
	const changes = (en: object, cs: object, aui: object = {}) =>
		comparisonOf({ en, cs }, optionsOf(aui))!.changes.map((c) => c.op);

	for (const field of ['title', 'name', 'slug'])
		it(`isn’t matched by a ${field} a translator changes`, () => {
			const [en, cs] = lists(field);
			const four = ['replace', 'replace', 'replace', 'replace'];
			expect(changes({ steps: en }, { steps: cs })).toEqual(four);
			expect(changes(en, cs, { $: { view: 'diff' } })).toEqual(four);
			// One that names its items the same in both still does.
			const same = en.map((x) => ({ ...x, text: 'cs' }));
			expect(changes({ steps: en }, { steps: same.slice(1) })).toEqual([
				'replace',
				'replace',
				'remove'
			]);
		});

	it('is matched by an ID, whatever its order', () => {
		const [en, cs] = lists('title').map((l) =>
			l.map((x, i) => ({ id: `step${i}`, ...x }))
		);
		expect(changes({ steps: en }, { steps: cs.toReversed() })).toHaveLength(4);
	});
});

describe('options that name an item inside a list', () => {
	const before = { lines: lines('A-1', 'B-2') };
	const after = { lines: [{ SKU: 'N-0', price: 5 }, ...lines('A-1', 'B-2')] };
	after.lines[1].price = 11;
	after.lines[2].price = 22;

	for (const path of ['$.*.lines[0].price', '$.*.lines["A-1"].price'])
		it(`apply to it by ${path}, wherever it is in the second file`, () => {
			const aui = { [path]: { compare: false } };
			const left = ['replace lines.B-2.price', 'add lines.N-0'];
			expect(said(before, after, aui)).toEqual(left);
			expect(flagged({ before, after }, aui)).toEqual([
				'lines.B-2.price',
				'lines.N-0.SKU',
				'lines.N-0.price'
			]);
			expect(
				comparisonOf({ before, after }, optionsOf(aui))!.unmatched
			).toEqual([]);
		});

	for (const place of ['$.lines[0]', '$.lines.A-1', '$.lines["A-1"]'])
		it(`expect its change by ${place}`, () => {
			const c = comparisonOf(
				{ before, after },
				optionsOf({
					$: {
						expected: {
							[place]: { price: { from: 10, to: 11, note: 'Raise.' } }
						}
					}
				})
			)!;
			expect(c.expected).toMatchObject([
				{ label: ['lines', 'A-1', 'price'], note: 'Raise.' }
			]);
			expect(markdownOf(c.changes, c)).not.toContain('lines.A-1');
		});
});
