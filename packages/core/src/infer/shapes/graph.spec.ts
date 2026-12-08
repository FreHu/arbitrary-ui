import { describe, expect, it } from 'vitest';
import { exampleText } from '../../examples-testing';
import { edgeTable, graphOf, idsIn, PAIR_ROWS, pairedColumns } from './graph';

const example = async (name: string) =>
	JSON.parse(await exampleText(`${name}.json`));
const flights = await example('charts-and-graphs/a-table-as-a-network');
/** Holds comments as a search API returns them: `objectID` as text, `parent_id` a number, the first ones answering the story. */
const thread = {
	hits: [4107, 4110, 4113, 4116, 4119].map((id, i) => ({
		author: ['ann', 'bo', 'cy', 'di', 'ed'][i],
		objectID: String(id),
		parent_id: i < 2 ? 4100 : [4107, 4110, 4113][i - 2],
		story_id: 4100
	}))
};

describe('graphs as graph tools write them', () => {
	it.each([
		// file, where the graph is in it, nodes, edges, placed, colored by
		['charts-and-graphs/a-network', '', 52, 99, false, 'group'],
		['fixtures/volunteer-network', '', 30, 63, false, 'club'],
		['charts-and-graphs/metro-map', 'elements', 46, 45, true, undefined],
		['charts-and-graphs/research-network', '', 360, 1400, true, undefined]
	])('%s', async (file, at, nodes, edges, placed, groupBy) => {
		const doc = await example(file);
		const g = graphOf(at ? doc[at] : doc);
		expect(g && [g.nodes.length, g.edges.length, g.placed, g.groupBy]).toEqual([
			nodes,
			edges,
			placed,
			groupBy
		]);
	});
	it('Cytoscape\'s flat element list, its `group: "nodes"` not taken for a color', () => {
		const element = {
			removed: false,
			selected: false,
			grabbable: true
		};
		const g = graphOf([
			{
				...element,
				group: 'nodes',
				data: {
					id: '1',
					name: 'PCNA',
					score: 0.4
				},
				position: { x: 10, y: 20 }
			},
			{
				...element,
				group: 'nodes',
				data: {
					id: '2',
					name: 'FEN1',
					score: 0.1
				},
				position: { x: 40, y: 5 }
			},
			{
				...element,
				group: 'nodes',
				data: {
					id: '3',
					name: 'RFC4',
					score: 0.2
				},
				position: { x: 25, y: 60 }
			},
			{
				...element,
				group: 'edges',
				data: {
					id: 'e0',
					source: '2',
					target: '1',
					weight: 0.5
				},
				position: {}
			},
			{
				...element,
				group: 'edges',
				data: {
					id: 'e1',
					source: '3',
					target: '1',
					weight: 0.2
				},
				position: {}
			}
		]);
		expect(g && [g.nodes.length, g.edges.length, g.placed, g.groupBy]).toEqual([
			3,
			2,
			true,
			undefined
		]);
	});
	it('JSON Graph Format: nodes keyed by id; the wrapper around it is not a second graph', () => {
		const jgf = {
			graph: {
				nodes: { a: { label: 'A' }, b: { label: 'B' } },
				edges: [{ source: 'a', target: 'b' }]
			}
		};
		expect(graphOf(jgf.graph)?.nodes.map((n) => n.id)).toEqual(['a', 'b']);
		expect(graphOf(jgf)).toBe(undefined);
	});
	it('nodes without ids are referred to by position, as in Vega', () => {
		const g = graphOf({
			nodes: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
			links: [
				{ source: 1, target: 0 },
				{ source: 2, target: 0 }
			]
		});
		expect(g?.nodes.map((n) => [n.id, n.label])).toEqual([
			[0, 'a'],
			[1, 'b'],
			[2, 'c']
		]);
	});
	it('edges must name nodes; a GraphQL connection is not a graph', () => {
		expect(
			graphOf({
				nodes: [{ id: 1 }, { id: 2 }],
				edges: [{ source: 1, target: 3 }]
			})
		).toBe(undefined);
		expect(
			graphOf({
				nodes: [{ id: 1 }, { id: 2 }],
				edges: [{ node: { id: 1 }, cursor: 'a' }]
			})
		).toBe(undefined);
	});
});

describe('graphs in ordinary tables', () => {
	const rows = (flights as Record<string, unknown>[]).map((cells) => ({
		cells
	}));
	it('origin pairs with destination: the two columns share their airports', () => {
		const columns = ['date', 'origin', 'destination'];
		expect(pairedColumns(rows, 'origin', columns)).toEqual({
			ends: ['origin', 'destination'],
			tree: false
		});
		expect(pairedColumns(rows, 'date', columns)).toBe(undefined);
	});
	it('a big table is paired from its first rows alone: what they show is offered, the rest never read', () => {
		const airports = ['PRG', 'VIE', 'BTS', 'BUD', 'WAW'];
		const read = Array.from({ length: PAIR_ROWS }, (_, i) => ({
			cells: {
				origin: airports[i % 5],
				destination: airports[(i + 1) % 5]
			}
		}));
		const unread = Array.from({ length: 100_000 }, () => ({
			get cells(): Record<string, unknown> {
				throw new Error('read past the first rows');
			}
		}));
		expect(
			pairedColumns([...read, ...unread], 'origin', ['origin', 'destination'])
		).toEqual({ ends: ['origin', 'destination'], tree: false });
	});
	it('a column’s ids say whether any repeats', () => {
		const ids = idsIn(
			[{ cells: { id: 'a' } }, { cells: { id: 'b' } }, { cells: { id: 'a' } }],
			'id'
		);
		expect([...ids.set]).toEqual(['a', 'b']);
		expect(ids.unique).toBe(false);
	});
	it('rows between the same two airports, either way, merge into one weighted link', () => {
		const g = edgeTable(rows, 'origin', 'destination')!;
		expect([g.nodes.length, g.edges.length]).toEqual([20, 170]);
		expect(g.weights!.reduce((a, b) => a + b, 0)).toBe(1500);
	});
	it('a link is one-way only when every row went the same way', () => {
		const g = edgeTable(
			[
				{ cells: { from: 'a', to: 'b' } },
				{ cells: { from: 'a', to: 'b' } },
				{ cells: { from: 'b', to: 'c' } },
				{ cells: { from: 'c', to: 'b' } }
			],
			'from',
			'to'
		)!;
		expect(g.oneWay).toEqual([true, false]);
	});
	describe('rows pointing at their parent', () => {
		// As search APIs return comments: `objectID` is text, `parent_id` a number.
		const comments = (thread.hits as Record<string, unknown>[]).map(
			(cells) => ({ cells })
		);
		const columns = ['author', 'objectID', 'parent_id', 'story_id'];
		it('pair as a tree from either column, ids first', () => {
			const tree = { ends: ['objectID', 'parent_id'], tree: true };
			expect(pairedColumns(comments, 'parent_id', columns)).toEqual(tree);
			expect(pairedColumns(comments, 'objectID', columns)).toEqual(tree);
		});
		it('make a tree whose top is the story they reply to', () => {
			const g = edgeTable(comments, 'objectID', 'parent_id', 'author')!;
			expect(g.tree).toBe(true);
			expect([g.nodes.length, g.edges.length]).toEqual([6, 5]);
			const top = g.nodes.find((n) => n.id === '4100');
			expect(top?.fields).toEqual({});
			expect(g.nodes[0].label).toBe(comments[0].cells.author);
		});
	});
});
