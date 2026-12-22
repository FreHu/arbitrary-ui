import { describe, expect, it } from 'vitest';
import {
	DataModel,
	dataMatchAt,
	firstDataShapes,
	groupPlaces,
	layOutData,
	placeLabel,
	placeName,
	valueAtPlace
} from './data-layout';
import {
	layOut,
	matchAt,
	showRowsTo,
	type Box,
	type MergedShape,
	type StructureMatch
} from './structure-layout';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import { EACH } from '@arbitrary-ui/core/infer/aui';

// An API description: schemas named once, operations that refer to them.
const api = {
	info: { title: 'Shop', version: '1' },
	paths: {
		'/orders': {
			get: {
				responses: {
					200: { schema: { $ref: '#/components/schemas/Order' } }
				}
			}
		},
		'/orders/{id}': {
			get: {
				responses: {
					200: { schema: { $ref: '#/components/schemas/Order' } },
					404: { schema: { $ref: 'errors.yaml#/NotFound' } }
				}
			}
		}
	},
	components: {
		schemas: {
			Order: {
				type: 'object',
				properties: {
					customer: { $ref: '#/components/schemas/Customer' },
					lines: { type: 'array' }
				}
			},
			Customer: { type: 'object', properties: { name: { type: 'string' } } }
		}
	}
};

/** Lays the data out with every box opened that `open` names by its place. */
function drawn(model: DataModel, ...open: (string | number)[][]) {
	const shapes = new Set<MergedShape>(firstDataShapes(model));
	for (const place of open) {
		let at: (string | number)[] = [];
		for (const s of place) {
			at = [...at, s];
			const shape = model.shapeOf(valueAtPlace(model.value, at));
			if (shape) shapes.add(shape);
		}
	}
	return { shapes, boxes: layOutData(model, { drawn: shapes }) };
}
const rowOf = (boxes: Box[], box: string | undefined, key: string) =>
	boxes.find((b) => b.key === box)!.rows.find((r) => r.key === key)!;

describe('the data drawn as boxes', () => {
	it("draws a box of an object's own keys, each value said by itself, opening its first few", () => {
		const model = new DataModel(api);
		const { boxes } = drawn(model);
		expect(boxes.map((b) => b.key)).toEqual([
			undefined,
			'info',
			'paths',
			'components'
		]);
		// A single value, not a range or a count of kinds.
		const title = rowOf(boxes, 'info', 'title').field.values;
		expect(title.top).toEqual(new Map([['Shop', 1]]));
		// An object's row counts its own keys and opens its box on demand.
		const paths = rowOf(boxes, 'paths', '/orders');
		expect(paths.field.object?.fields.size).toBe(1);
		expect(paths.closed).toBeDefined();
		expect(boxes[1].place).toEqual(['info']);
	});

	it("leads a reference's row to the object it points to, drawn once, and says where references outside go", () => {
		const model = new DataModel(api);
		const { boxes } = drawn(
			model,
			['paths', '/orders', 'get', 'responses', 200],
			['paths', '/orders/{id}', 'get', 'responses', 200],
			['paths', '/orders/{id}', 'get', 'responses', 404],
			['components', 'schemas', 'Order']
		);
		const first = rowOf(boxes, '200', 'schema');
		expect(first.target).toEqual({
			name: 'Order',
			place: ['components', 'schemas', 'Order']
		});
		// Order is open where it lives, reached first: both references point back there.
		const order = boxes.findIndex((b) => b.key === 'Order');
		expect(boxes[order].place).toEqual(['components', 'schemas', 'Order']);
		const schemaRows = (bs: Box[]) =>
			bs
				.filter((b) => b.key === '200')
				.map((b) => b.rows.find((r) => r.key === 'schema')!);
		expect(schemaRows(boxes).map((r) => r.back)).toEqual([order, order]);
		// Opened from a reference alone, it is drawn beside the first row; the second points there.
		const fromRefs = drawn(
			model,
			['paths', '/orders', 'get', 'responses', 200],
			['paths', '/orders/{id}', 'get', 'responses', 200]
		);
		fromRefs.shapes.add(model.shapeOf(api.components.schemas.Order)!);
		const again = layOutData(model, { drawn: fromRefs.shapes });
		const beside = again.findIndex((b) => b.key === 'Order');
		expect(schemaRows(again).map((r) => [r.child, r.back])).toEqual([
			[beside, undefined],
			[undefined, beside]
		]);
		// Another file's reference names it, and leads nowhere.
		const notFound = rowOf(boxes, '404', 'schema');
		expect(notFound.target).toEqual({ name: 'errors.yaml#/NotFound' });
		expect(notFound.closed ?? notFound.child ?? notFound.back).toBeUndefined();
	});

	it('lists what refers to an object, and draws those places beside it from its header', () => {
		const model = new DataModel(api);
		const order = api.components.schemas.Order;
		expect(model.referrers(order)).toEqual([
			['paths', '/orders', 'get', 'responses', '200', 'schema'],
			['paths', '/orders/{id}', 'get', 'responses', '200', 'schema']
		]);
		expect(model.referrers(api.components.schemas.Customer)).toEqual([
			['components', 'schemas', 'Order', 'properties', 'customer']
		]);
		const shapes = new Set(firstDataShapes(model));
		for (const p of [['components'], ['components', 'schemas']])
			shapes.add(model.shapeOf(valueAtPlace(api, p))!);
		const orderShape = model.shapeOf(order)!;
		shapes.add(orderShape);
		const parent = ['paths', '/orders', 'get', 'responses', '200'];
		const boxes = layOutData(model, {
			drawn: shapes,
			usedBy: new Map([[orderShape, [parent]]])
		});
		const beside = boxes.find((b) => b.usedBy)!;
		expect(beside.place).toEqual(parent);
		expect(boxes[beside.from!.box].key).toBe('Order');
		expect(beside.from!.row).toBe(-1);
	});

	it('finds the boxes down to a place and its row, as the structure does', () => {
		const model = new DataModel(api);
		const m = dataMatchAt(model, ['components', 'schemas', 'Order', 'type'])!;
		expect(m.row).toBe('type');
		expect(m.path.at(-1)).toBe(model.shapeOf(api.components.schemas.Order));
		expect(m.path).toHaveLength(4);
		// A place that isn't there: as far as it goes.
		const partway = dataMatchAt(model, ['components', 'nothing'])!;
		expect(partway.row).toBeUndefined();
		expect(partway.path.at(-1)).toBe(model.shapeOf(api.components));
	});

	it('shows the way to a match far down a long list, or past a box’s first fields', () => {
		const wide = Object.fromEntries(
			Array.from({ length: 30 }, (_, i) => [`f${i}`, i])
		);
		const value = {
			orders: Array.from({ length: 40 }, (_, i) => ({ id: i, name: `n${i}` })),
			...wide,
			last: { x: 1 }
		};
		const model = new DataModel(value);
		const structure = structureOf(value);
		const keysOf = (boxes: Box[], m: StructureMatch) =>
			boxes.find((b) => b.shape === m.path.at(-1))?.rows.map((r) => r.key);
		const drawnFor = (m: StructureMatch) => {
			const alsoRows = new Map<MergedShape, ReadonlySet<string>>();
			showRowsTo(m, alsoRows);
			return { drawn: new Set(m.path), alsoRows };
		};
		for (const path of [
			['orders', 3, 'name'],
			['orders', 27, 'name'],
			['orders', 27],
			['f27'],
			['last', 'x']
		]) {
			const m = dataMatchAt(model, path)!;
			const row = String(path.at(-1));
			expect(keysOf(layOutData(model, drawnFor(m)), m), row).toContain(row);
		}
		for (const path of [['orders', 27, 'name'], ['f27'], ['last', 'x']]) {
			const m = matchAt(structure, path)!;
			const { drawn, alsoRows } = drawnFor(m);
			expect(
				keysOf(layOut(structure, drawn, new Set(), alsoRows), m)
			).toContain(path.at(-1));
		}
	});

	it('lists what references point to, the most referred to first, and starts the boxes from one of them', () => {
		const model = new DataModel(api);
		expect(model.targets()).toEqual([
			{ place: ['components', 'schemas', 'Order'], name: 'Order', count: 2 },
			{
				place: ['components', 'schemas', 'Customer'],
				name: 'Customer',
				count: 1
			}
		]);
		const start = ['components', 'schemas', 'Order'];
		const boxes = layOutData(model, {
			drawn: firstDataShapes(model, start),
			start
		});
		// Order first, its properties opened with it: few enough.
		expect(boxes.map((b) => b.key)).toEqual(['Order', 'properties']);
		expect(boxes[0].place).toEqual(start);
		// A place inside it is found from there; one outside isn't drawn.
		expect(dataMatchAt(model, [...start, 'type'], start)).toEqual({
			path: [model.shapeOf(api.components.schemas.Order)],
			through: [],
			row: 'type'
		});
		expect(dataMatchAt(model, ['info', 'title'], start)).toBeUndefined();
	});

	it('groups places by the pattern they share, each named by what tells it apart, written for a reader', () => {
		// Enough operations to read as a map of paths, as an API's are.
		const paths = Object.fromEntries(
			Array.from({ length: 40 }, (_, i) => [
				`/enums/kind${i}`,
				{ get: { responses: { 200: { schema: { $ref: '#/x' } } } } }
			])
		);
		const doc = { paths, x: {}, extra: { schema: { $ref: '#/x' } } };
		const at = (key: string) => [
			'paths',
			key,
			'get',
			'responses',
			'200',
			'schema'
		];
		const groups = groupPlaces(structureOf(doc), [
			at('/enums/kind0'),
			['extra', 'schema'],
			at('/enums/kind1')
		]);
		expect(groups.map((g) => [g.label, g.places.map((p) => p.label)])).toEqual([
			[
				'paths › … › get › responses › 200 › schema',
				['/enums/kind0', '/enums/kind1']
			],
			// Alone in its pattern: no heading, said in full.
			['', ['extra › schema']]
		]);
		expect(placeLabel(['paths', EACH, 'get'])).toBe('paths › … › get');
	});

	it("names a list's item by its list and index", () => {
		expect(placeName(['orders', 3])).toBe('orders[3]');
		expect(placeName([3])).toBe('[3]');
		expect(placeName(['info'])).toBe('info');
	});
});
