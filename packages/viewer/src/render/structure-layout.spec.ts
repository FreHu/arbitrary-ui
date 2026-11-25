import { describe, expect, it } from 'vitest';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import { EACH, pathPattern, type Path } from '@arbitrary-ui/core/infer/hints';
import {
	BOX_WIDTH,
	firstPlace,
	matchAt,
	objectsUnder,
	rowPattern,
	firstShapes,
	layOut,
	refTargets,
	ROW_HEIGHT,
	ROWS_SHOWN,
	type Box,
	type MergedShape
} from './structure-layout';

const overlaps = (a: Box, b: Box) =>
	a.x < b.x + BOX_WIDTH
	&& b.x < a.x + BOX_WIDTH
	&& a.y < b.y + b.height
	&& b.y < a.y + a.height;

describe('structure layout', () => {
	const doc = {
		customer: { name: 'Ana', address: { city: 'Brno' } },
		orders: Array.from({ length: 50 }, (_, i) => ({
			id: i,
			lines: [{ sku: 'a', qty: 1 }]
		}))
	};

	it('draws a list of objects as one box of their fields, joined to the row that holds it', () => {
		const root = structureOf(doc);
		const boxes = layOut(root, firstShapes(root));
		expect(boxes.map((b) => b.key)).toEqual([
			undefined,
			'customer',
			'orders',
			'address',
			'lines'
		]);
		const orders = boxes[2];
		expect(orders.rows.map((r) => r.key)).toEqual(['id', 'lines']);
		expect(orders.over).toBe(50);
		expect(orders.from).toEqual({ box: 0, row: 1 });
		expect(boxes[4].from).toEqual({ box: 2, row: 1 });
		// Several children a column to the right; an only child below its parent, stepped right. No
		// two boxes on top of each other.
		expect(boxes.map((b) => b.x)).toEqual([0, 436, 436, 636, 636]);
		expect(boxes.map((b) => !!b.below)).toEqual([
			false,
			false,
			false,
			true,
			true
		]);
		for (const a of boxes)
			for (const b of boxes) if (a !== b) expect(overlaps(a, b)).toBe(false);
	});

	it('runs a chain of nested objects down a staircase, not along one line', () => {
		let deep: Record<string, unknown> = { leaf: 1 };
		for (let i = 9; i >= 1; i--) deep = { [`level${i}`]: deep, n: i };
		const root = structureOf(deep);
		const all = new Set<MergedShape>();
		for (const b of layOut(root, firstShapes(root))) all.add(b.shape);
		// Open every level, as Expand all does.
		let boxes = layOut(root, all);
		for (let more = true; more;) {
			more = false;
			for (const b of boxes)
				for (const r of b.rows)
					if (r.closed && !all.has(r.closed)) {
						all.add(r.closed);
						more = true;
					}
			boxes = layOut(root, all);
		}
		expect(boxes).toHaveLength(10);
		const width = Math.max(...boxes.map((b) => b.x + BOX_WIDTH));
		const height = Math.max(...boxes.map((b) => b.y + b.height));
		// Ten levels along one line would be ten boxes wide and one high.
		expect(width / height).toBeLessThan(2);
		for (const a of boxes)
			for (const b of boxes) if (a !== b) expect(overlaps(a, b)).toBe(false);
	});

	it('leaves a shape not drawn as a row that opens it', () => {
		const root = structureOf(doc);
		const drawn = firstShapes(root);
		const orders = layOut(root, drawn)[2].shape;
		drawn.delete(orders);
		const boxes = layOut(root, drawn);
		expect(boxes.map((b) => b.key)).toEqual([undefined, 'customer', 'address']);
		expect(boxes[0].rows[1].closed).toBe(orders);
	});

	it('points a key that leads to its own kind again back to the box it repeats, drawing nothing below it', () => {
		// A tree four levels deep: each level would be a box of its own. The top node isn't reached
		// by `children`: its children's box is drawn once, and theirs point back to it.
		const node = (depth: number): object => ({
			id: depth,
			name: `n${depth}`,
			children: depth ? [node(depth - 1)] : []
		});
		const root = structureOf({ tree: node(4) });
		const boxes = layOut(root, firstShapes(root));
		expect(boxes.map((b) => b.key)).toEqual([undefined, 'tree', 'children']);
		const children = boxes[2].rows.find((r) => r.key === 'children')!;
		expect(children.back).toBe(2);
		expect(children.child).toBeUndefined();
	});

	it('draws a kubernetes spec in a spec as its own box: the same key for another kind', () => {
		const root = structureOf({
			kind: 'Deployment',
			spec: {
				replicas: 2,
				template: { spec: { containers: [{ name: 'web', image: 'shop' }] } }
			}
		});
		const all = new Set(layOut(root, firstShapes(root)).map((b) => b.shape));
		const boxes = layOut(root, all);
		expect(boxes.map((b) => b.key)).toEqual([
			undefined,
			'spec',
			'template',
			'spec',
			'containers'
		]);
		expect(boxes.flatMap((b) => b.rows).some((r) => r.back !== undefined)).toBe(
			false
		);
	});

	it('draws a small object whose few fields a bigger one above it has, rather than calling it that one', () => {
		// Kubernetes manifests: a Service's selector names app and tier, a Deployment's selector
		// holds matchLabels with the same two; a Deployment's template holds metadata and spec, as
		// the manifest itself does. Neither repeats what it sits in.
		const root = structureOf([
			{
				kind: 'Service',
				metadata: { name: 'shop' },
				spec: { selector: { app: 'shop', tier: 'web' } }
			},
			{
				kind: 'Deployment',
				metadata: { name: 'cache' },
				spec: {
					selector: { matchLabels: { app: 'shop', tier: 'backend' } },
					template: {
						metadata: { labels: { app: 'shop' } },
						spec: { containers: [] }
					}
				}
			}
		]);
		const all = new Set<MergedShape>();
		let boxes = layOut(root, firstShapes(root));
		for (let round = 0; round < 6; round++) {
			for (const b of boxes) {
				all.add(b.shape);
				for (const r of b.rows) if (r.closed) all.add(r.closed);
			}
			boxes = layOut(root, all);
		}
		const row = (box: string, key: string) =>
			boxes.find((b) => b.key === box)!.rows.find((r) => r.key === key)!;
		expect(row('selector', 'matchLabels').back).toBeUndefined();
		expect(row('selector', 'matchLabels').child).toBeDefined();
		expect(row('spec', 'template').back).toBeUndefined();
	});

	it('draws an API response schema as its own box: fields alike to the named schemas are no reference', () => {
		// Enough schemas to read as a map of them, as an API's are. A response schema shares their
		// fields; the structure draws what it holds rather than guessing it is one of them.
		const schemas = Object.fromEntries(
			Array.from({ length: 40 }, (_, i) => [
				`Schema${i}`,
				{
					type: 'object',
					description: `S${i}`,
					properties: {},
					required: []
				}
			])
		);
		const root = structureOf({
			tags: [{ name: 'orders', description: 'Orders' }],
			components: { schemas },
			paths: {
				get: {
					parameters: [
						{
							name: 'id',
							description: 'Its id',
							in: 'path',
							required: true
						}
					],
					response: {
						schema: {
							type: 'object',
							description: 'Found',
							properties: {}
						}
					}
				}
			}
		});
		// Every box opened.
		const all = new Set(layOut(root, firstShapes(root)).map((b) => b.shape));
		let boxes: Box[] = [];
		for (let round = 0; round < 10; round++) {
			boxes = layOut(root, all);
			for (const b of boxes)
				for (const r of b.rows) if (r.closed) all.add(r.closed);
		}
		const row = (box: string, key: string) =>
			boxes.find((b) => b.key === box)!.rows.find((r) => r.key === key)!;
		expect(row('response', 'schema').back).toBeUndefined();
		expect(row('response', 'schema').child).toBeDefined();
		expect(row('get', 'parameters').back).toBeUndefined();
	});

	it('draws the first levels of a big structure, not all of it', () => {
		// 30 kinds of object (fewer than make a map), each with one nested object of its own.
		const wide = Object.fromEntries(
			Array.from({ length: 30 }, (_, i) => [
				`kind${i}`,
				{ inner: { deeper: i } }
			])
		);
		const root = structureOf(wide);
		const boxes = layOut(root, firstShapes(root));
		// The top and its first 24 rows' boxes; their own children wait to be opened.
		expect(boxes).toHaveLength(1 + ROWS_SHOWN);
		expect(boxes[1].rows[0].closed).toBeDefined();
		expect(boxes[0].hidden).toBe(30 - ROWS_SHOWN);
	});
});

describe('matchAt', () => {
	const root = structureOf({
		orders: [
			{
				id: 1,
				customer: { name: 'Žofie', address: { city: 'Brno' } },
				lines: [{ sku: 'A' }]
			}
		],
		// Enough keys to read as a map, not as an object with a field per locale.
		locales: Object.fromEntries(
			Array.from({ length: 60 }, (_, i) => [`l-${i}`, { decimal: ',' }])
		)
	});
	const at = (path: (string | number)[]) => {
		const m = matchAt(root, path);
		return m && { boxes: m.path.length, row: m.row };
	};

	it('finds the box that lists a value and its row, a list’s index staying in its box', () => {
		expect(at(['orders'])).toEqual({ boxes: 1, row: 'orders' });
		expect(at(['orders', 48, 'id'])).toEqual({ boxes: 2, row: 'id' });
		expect(at(['orders', 0, 'customer', 'address', 'city'])).toEqual({
			boxes: 4,
			row: 'city'
		});
		expect(at(['orders', 0, 'lines', 3, 'sku'])).toEqual({
			boxes: 3,
			row: 'sku'
		});
	});

	it('keeps a map’s key in its box, and stops at a field the structure doesn’t have', () => {
		expect(at(['locales', 'l-7', 'decimal'])).toEqual({
			boxes: 2,
			row: 'decimal'
		});
		expect(at(['orders', 0, 'nowhere'])).toEqual({ boxes: 2, row: undefined });
	});
});

describe('with fields the data lacks, named by a schema laid over it', () => {
	it('adds a row for each, after the data’s own, and grows the box by them', () => {
		const root = structureOf({ orders: [{ id: 1 }, { id: 2 }] });
		const plain = layOut(root, firstShapes(root));
		const named = layOut(root, firstShapes(root), new Set(), new Map(), {
			absent: (p) =>
				pathPattern(p) === '$.orders[]' ? ['id', 'coupon', 'note'] : []
		});
		const orders = named.find((b) => b.key === 'orders')!;
		expect(orders.rows.map((r) => [r.key, !!r.absent])).toEqual([
			['id', false],
			['coupon', true],
			['note', true]
		]);
		expect(orders.height).toBe(
			plain.find((b) => b.key === 'orders')!.height + 2 * ROW_HEIGHT
		);
	});
});

describe("with forms of a schema's oneOf no value takes", () => {
	// Payments are cards; the schema offers PayPal too. Deeper down, a refund went by PayPal: its
	// fields are PayPal's.
	const root = structureOf({
		payment: { method: 'card', last4: '4242', holder: 'Ann' },
		later: { refund: { method: 'paypal', email: 'a@b.test', holder: 'Ann' } }
	});
	const payment = root.object!.fields.get('payment')!.object!;
	const later = root.object!.fields.get('later')!.object!;
	const refund = later.fields.get('refund')!.object!;
	const boxes = layOut(
		root,
		new Set([root.object!, payment, later, refund]),
		new Set(),
		new Map(),
		{
			forms: (shape) =>
				shape === payment
					? [{ name: 'PayPal', fields: ['method', 'email', 'holder'] }]
					: []
		}
	);

	it('draws each beside the box of those taken, from the same row, its fields as rows none has', () => {
		const paypal = boxes.find((b) => b.form === 'PayPal')!;
		const card = boxes.find((b) => b.key === 'payment' && !b.form)!;
		expect(paypal.key).toBe('payment');
		expect(paypal.from).toEqual(card.from);
		expect(paypal.y).toBeGreaterThan(card.y);
		expect(paypal.rows.map((r) => [r.key, r.absent])).toEqual([
			['method', true],
			['email', true],
			['holder', true]
		]);
	});

	it('never has a row point to it: nothing of the data is drawn there', () => {
		const laterBox = boxes.find((b) => b.key === 'later')!;
		const row = laterBox.rows.find((r) => r.key === 'refund')!;
		expect(row.back).toBeUndefined();
		expect(boxes[row.child!].key).toBe('refund');
	});
});

describe('where a row stands in the document', () => {
	const doc = {
		customer: { name: 'Ana' },
		orders: [
			{ id: 1, lines: [] },
			{ id: 2, coupon: 'C2', lines: [{ sku: 'a' }] }
		],
		tags: ['x', 'y'],
		users: Object.fromEntries(
			Array.from({ length: 40 }, (_, i) => [`u${i}`, { age: i }])
		)
	};
	const root = structureOf(doc);
	const boxes = layOut(root, firstShapes(root));
	const box = (key: string | undefined) => boxes.find((b) => b.key === key)!;
	/** Gives a row's pattern as a hint writes it, and the first place it matches. */
	const row = (key: string | undefined, field?: string) => {
		const pattern = rowPattern(boxes, box(key), field);
		return [pathPattern(pattern), firstPlace(doc, pattern)];
	};

	it('writes the pattern a hint would, a list or map stepping through every item', () => {
		expect(row(undefined, 'customer')).toEqual(['$.customer', ['customer']]);
		expect(row('customer', 'name')).toEqual([
			'$.customer.name',
			['customer', 'name']
		]);
		expect(row('orders', 'id')).toEqual(['$.orders[].id', ['orders', 0, 'id']]);
		expect(row('users', 'age')).toEqual([
			'$.users[].age',
			['users', 'u0', 'age']
		]);
		// A list of plain values: its one row stands for the items.
		expect(row('tags', '')).toEqual(['$.tags[]', ['tags', 0]]);
		// The box's own place.
		expect(row('orders')).toEqual(['$.orders[]', ['orders', 0]]);
	});

	it('finds the first place that holds the field, past items that lack it', () => {
		expect(row('orders', 'coupon')).toEqual([
			'$.orders[].coupon',
			['orders', 1, 'coupon']
		]);
		// The first order's lines are empty: the first line is in the second.
		expect(row('lines', 'sku')).toEqual([
			'$.orders[].lines[].sku',
			['orders', 1, 'lines', 0, 'sku']
		]);
		expect(firstPlace(doc, ['orders', 0, 'nowhere'])).toBeUndefined();
	});

	it('collects every object a box stands for, across the lists and maps it merges', () => {
		const objects = (key: string) =>
			objectsUnder(doc, rowPattern(boxes, box(key)), 'Top level');
		expect(objects('orders')).toEqual(doc.orders);
		// Every line sits in the second order: no column says so.
		expect(objects('lines')).toEqual([{ sku: 'a' }]);
		expect(objects('users')).toHaveLength(40);
		expect(objects('customer')).toEqual([doc.customer]);
		// With no parent to name, each is the document's own object, not a copy.
		expect(objects('orders')[1]).toBe(doc.orders[1]);
	});

	describe('objects merged from many lists', () => {
		const companies = [
			{
				name: 'Acme',
				departments: [
					{
						name: 'Platform',
						projects: [{ name: 'Core', tasks: [{ key: 'T1' }, { key: 'T2' }] }]
					},
					{
						name: 'Sales',
						projects: [{ name: 'Leads', tasks: [{ key: 'T3' }] }]
					}
				]
			},
			{
				name: 'Beta',
				departments: [{ name: 'Ops', projects: [{ tasks: [{ key: 'T4' }] }] }]
			}
		];
		const tasks = [EACH, 'departments', EACH, 'projects', EACH, 'tasks'];

		it('start with a column per list they hang from, naming the parent there', () => {
			expect(objectsUnder(companies, tasks, 'Top level')).toEqual([
				{
					'Top level': 'Acme',
					departments: 'Platform',
					projects: 'Core',
					key: 'T1'
				},
				{
					'Top level': 'Acme',
					departments: 'Platform',
					projects: 'Core',
					key: 'T2'
				},
				{
					'Top level': 'Acme',
					departments: 'Sales',
					projects: 'Leads',
					key: 'T3'
				},
				// A project without a name is named by its place in its list.
				{ 'Top level': 'Beta', departments: 'Ops', projects: '#1', key: 'T4' }
			]);
		});

		it('leave out a list every row shares a parent in, or whose name a field has', () => {
			const rows = objectsUnder([companies[0]], tasks, 'Top level');
			expect(Object.keys(rows[0])).toEqual(['departments', 'projects', 'key']);
			const clash = structuredClone(companies);
			clash[1].departments[0].projects[0].tasks[0] = {
				key: 'T4',
				projects: 'its own'
			} as never;
			expect(Object.keys(objectsUnder(clash, tasks, 'Top level')[0])).toEqual([
				'Top level',
				'departments',
				'key'
			]);
		});

		it('name a parent without a title by its first short text, or the field its title hint names', () => {
			const commits = [
				{
					sha: '5326299',
					at: '2026-11-20T10:00:00Z',
					message: 'Fix the total when a cart holds a free item and a discount',
					files: [{ path: 'a.ts' }]
				},
				{
					sha: '32b7beb',
					at: '2026-11-21T10:00:00Z',
					message: 'Export invoices',
					files: [{ path: 'b.ts' }]
				}
			];
			const pattern = ['commits', EACH, 'files'];
			expect(
				objectsUnder({ commits }, pattern, 'Top level').map((r) => r.commits)
			).toEqual(['5326299', '32b7beb']);
			const titles = objectsUnder({ commits }, pattern, 'Top level', (list) =>
				list.join() === 'commits' ? 'message' : undefined
			);
			// A title too long to name a row by isn't one: the next way to name it is taken.
			expect(titles.map((r) => r.commits)).toEqual([
				'5326299',
				'Export invoices'
			]);
		});

		it("name a map's parents by their keys, and number lists of one name", () => {
			const users = {
				u1: { orders: [{ id: 1 }] },
				u2: { orders: [{ id: 2 }] }
			};
			expect(
				objectsUnder({ users }, ['users', EACH, 'orders'], 'Top level')
			).toEqual([
				{ users: 'u1', id: 1 },
				{ users: 'u2', id: 2 }
			]);
			const tree = {
				children: [
					{
						name: 'a',
						children: [
							{ name: 'b', children: [{ id: 1 }] },
							{ name: 'c', children: [{ id: 2 }] }
						]
					}
				]
			};
			expect(
				objectsUnder(
					tree,
					['children', EACH, 'children', EACH, 'children'],
					'Top level'
				)
			).toEqual([
				{ 'children 2': 'b', id: 1 },
				{ 'children 2': 'c', id: 2 }
			]);
		});
	});

	describe('references in the data', () => {
		// An API description: schemas named once, responses that refer to them.
		const api = {
			components: {
				schemas: {
					Order: { type: 'object', properties: {} },
					Customer: { type: 'object', properties: {} }
				},
				parameters: { Page: { name: 'page', in: 'query' } }
			},
			// A list of operations, so their fields merge as an API's many do.
			paths: [
				{
					path: '/orders',
					parameters: [{ $ref: '#/components/parameters/Page' }],
					schema: {
						type: 'array',
						items: { $ref: '#/components/schemas/Order' }
					}
				},
				{
					path: '/customer',
					schema: { $ref: '#/components/schemas/Customer' },
					more: { $ref: 'shared.yaml#/Customer' }
				}
			]
		};
		const root = structureOf(api);
		const all = () => {
			const drawn = new Set(
				layOut(root, firstShapes(root)).map((b) => b.shape)
			);
			for (let round = 0; round < 5; round++)
				for (const b of layOut(root, drawn))
					for (const r of b.rows) if (r.closed) drawn.add(r.closed);
			return layOut(root, drawn);
		};

		it('points a row of objects that are only references where they point, drawing no box for them', () => {
			const boxes = all();
			const row = (box: string, key: string) =>
				boxes.find((b) => b.key === box)!.rows.find((r) => r.key === key)!;
			// `items` holds nothing but a reference: no box of one `$ref` row.
			expect(row('schema', 'items').refs).toEqual([
				'paths',
				EACH,
				'schema',
				'items',
				'$ref'
			]);
			expect(row('schema', 'items').child).toBeUndefined();
			// A schema that is sometimes a reference keeps its box, its `$ref` row pointing.
			expect(row('schema', '$ref').refs).toEqual([
				'paths',
				EACH,
				'schema',
				'$ref'
			]);
			expect(boxes.some((b) => b.key === 'items')).toBe(false);
		});

		it('names the boxes the references point to, most pointed at first, and counts those that go elsewhere', () => {
			const at = (pattern: Path) => {
				const r = refTargets(api, root, pattern)!;
				return {
					to: r.to.map((t) => [t.name, t.count, t.match.row]),
					outside: r.outside
				};
			};
			// Two schemas are fields of an object, each a box of its own.
			expect(at(['paths', EACH, 'schema', 'items', '$ref'])).toEqual({
				to: [['Order', 1, undefined]],
				outside: 0
			});
			expect(at(['paths', EACH, 'parameters', EACH, '$ref'])).toEqual({
				to: [['Page', 1, undefined]],
				outside: 0
			});
			// Another file's, and one this file doesn't have.
			expect(at(['paths', EACH, 'more', '$ref'])).toEqual({
				to: [],
				outside: 1
			});
			const missing = { a: { $ref: '#/nowhere' } };
			expect(refTargets(missing, structureOf(missing), ['a', '$ref'])).toEqual({
				to: [],
				outside: 1
			});
		});

		it('points into the box that stands for every schema, where they are many', () => {
			const schemas = Object.fromEntries(
				Array.from({ length: 40 }, (_, i) => [
					`Schema${i}`,
					{ type: 'object', properties: {} }
				])
			);
			const big = {
				components: { schemas },
				responses: Array.from({ length: 10 }, (_, i) => ({
					schema: { $ref: `#/components/schemas/Schema${i % 3}` }
				}))
			};
			const bigRoot = structureOf(big);
			const r = refTargets(big, bigRoot, [
				'responses',
				EACH,
				'schema',
				'$ref'
			])!;
			expect(r.to.map((t) => [t.name, t.count, t.match.row])).toEqual([
				['schemas', 10, undefined]
			]);
			expect(r.to[0].match.path.at(-1)).toBe(
				matchAt(bigRoot, ['components', 'schemas', 'Schema0'])!.path.at(-1)
			);
		});
	});
});
