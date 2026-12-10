import { afterAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '../plugins';
import type { FieldOptions } from './aui';
import { HEATMAP_MAX_CELLS, shapeView, viewsOf } from './views';
import { columnKey, REST } from './shape';
import { parseResponse } from './wire';

const views = (
	value: unknown,
	fieldOptions?: FieldOptions,
	key?: string,
	parent?: unknown
) => viewsOf(value, { key, parent, fieldOptions });
const kinds = (...args: Parameters<typeof views>) =>
	views(...args).map((v) => v.kind);

const network = {
	nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
	links: [
		{ source: 'a', target: 'b' },
		{ source: 'b', target: 'c' }
	]
};

/** Builds a grid of `rows` by `columns` numbers, beside the scales that label it. */
const labeledGrid = (rows: number, columns: number) => ({
	hours: Array.from({ length: rows }, (_, i) => i),
	days: Array.from({ length: columns }, (_, i) => i + 1),
	counts: Array.from({ length: rows }, (_, r) =>
		Array.from({ length: columns }, (_, c) => r * c)
	)
});

describe('viewsOf', () => {
	it('ends every list with the shape, the only view a plain value has', () => {
		expect(kinds(42)).toEqual(['shape']);
		const rows = views([
			{ a: 1, b: 'x' },
			{ a: 2, b: 'y' }
		]);
		expect(rows.map((v) => v.kind)).toEqual(['shape']);
		expect(shapeView(rows).shape.kind).toBe('table');
	});

	it('gives a CSV’s table the column its header names and no row fills, at its place', () => {
		const rows = parseResponse('sku,stock,price\nA-1,,10\nB-2,,20\n').value;
		const { shape } = shapeView(views(rows));
		expect(shape.kind === 'table' && shape.columns).toEqual([
			'sku',
			'stock',
			'price'
		]);
		const filled = parseResponse('sku,stock\nA-1,\nB-2,4\n').value;
		const shown = shapeView(views(filled)).shape;
		expect(shown.kind === 'table' && shown.columns).toEqual(['sku', 'stock']);
	});

	it('shows a list of one object as a table where options only a table uses are set on it', () => {
		const one = [{ price: 4, qty: 2 }];
		const shape = (o?: FieldOptions) => shapeView(views(one, o)).shape.kind;
		expect(shape()).not.toBe('table');
		expect(shape({ columns: [columnKey('qty'), REST] })).toBe('table');
		expect(shape({ cards: true })).toBe('table');
		expect(shape({ compute: { total: 'price * qty' } })).toBe('table');
		// A view asked for wins, and values that aren't objects aren't a table.
		expect(shape({ cards: true, view: 'object' })).toBe('object');
		expect(shapeView(views([1], { cards: true })).shape.kind).not.toBe('table');
	});

	it('draws a network with its rows folded below, unless a view option asks for another view', () => {
		expect(views(network)[0]).toMatchObject({ kind: 'graph', data: 'folded' });
		expect(kinds(network, { view: 'table' })).toEqual(['shape']);
	});

	it('compares two lists of rows only when the options ask for it', () => {
		const pair = { before: [{ id: 1 }], after: [{ id: 2 }] };
		expect(kinds(pair, { view: 'diff' })).toEqual(['diff', 'shape']);
		expect(kinds(pair)).toEqual(['shape']);
	});

	it('draws a labeled grid as a heatmap, its numbers below, and keeps the axes for its table', () => {
		const doc = labeledGrid(3, 5);
		const found = views(doc.counts, undefined, 'counts', doc);
		expect(found.map((v) => v.kind)).toEqual(['heatmap', 'shape']);
		expect(found[0]).toMatchObject({ data: 'below' });
		expect(shapeView(found).axes).toBeDefined();
	});

	it('leaves out the heatmap of a grid too big to draw, but not its axes', () => {
		const side = Math.ceil(Math.sqrt(HEATMAP_MAX_CELLS)) + 1;
		const doc = labeledGrid(side, side + 1);
		const found = views(doc.counts, undefined, 'counts', doc);
		expect(found.map((v) => v.kind)).toEqual(['shape']);
		expect(shapeView(found).axes).toBeDefined();
	});

	describe('with a plugin', () => {
		install({
			name: 'views-spec',
			views: [
				{
					name: 'tally',
					detect: (v) =>
						Array.isArray(v) && v.includes('tally') ? 'marks' : undefined,
					fromOptions: (v) => (Array.isArray(v) ? 'asked' : undefined),
					placement: 'instead'
				}
			]
		});
		afterAll(() => uninstall('views-spec'));

		it('puts the plugin first, saying the data shows only through it', () => {
			expect(views(['tally', 'b'])[0]).toMatchObject({
				kind: 'plugin',
				model: 'marks',
				data: 'none'
			});
		});

		it('asks the plugin by name under its view option, and not at all for code', () => {
			expect(views(['a'], { view: 'tally' })[0]).toMatchObject({
				kind: 'plugin',
				model: 'asked'
			});
			expect(kinds(['tally'], { view: 'code' })).toEqual(['shape']);
		});
	});
});
