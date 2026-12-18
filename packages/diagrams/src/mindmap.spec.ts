import { describe, expect, it } from 'vitest';
import { parseMindmap, readNode, type MindmapNode } from './mindmap';
import { placeMindmap, splitBranches } from './mindmap-layout';
import { fakeMeasure as measure } from './diagram-testing';

/** Writes a tree as nested texts, to compare at a glance. */
const outline = (n: MindmapNode): unknown =>
	n.children.length ? { [n.text]: n.children.map(outline) } : n.text;

describe('mind maps', () => {
	it('read the tree by indentation, each line’s parent the nearest earlier line indented less', () => {
		const map = parseMindmap(
			'mindmap\n  root((Warehouse))\n    Receiving\n      Count\n      Book in\n    Storage\n      Zones\n    Shipping'
		);
		expect(map?.count).toBe(7);
		expect(outline(map!.root)).toEqual({
			Warehouse: [
				{ Receiving: ['Count', 'Book in'] },
				{ Storage: ['Zones'] },
				'Shipping'
			]
		});
		expect(map?.root.shape).toBe('circle');
		// Mermaid's own example of unclear indentation: C is indented less than B, more than A.
		expect(
			outline(
				parseMindmap(
					'mindmap\n    Root\n        A\n            B\n          C'
				)!.root
			)
		).toEqual({ Root: [{ A: ['B', 'C'] }] });
		// A root at the left edge, tabs counted as one character each, as Mermaid counts them.
		expect(
			outline(parseMindmap('mindmap\nroot\n\tA\n\t\tB\n\tC')!.root)
		).toEqual({ root: [{ A: ['B'] }, 'C'] });
	});

	it('read each shape, with or without an id', () => {
		const cases: [string, string, string][] = [
			['id[I am a square]', 'square', 'I am a square'],
			['id(I am a rounded square)', 'rounded', 'I am a rounded square'],
			['id((I am a circle))', 'circle', 'I am a circle'],
			['id))I am a bang((', 'bang', 'I am a bang'],
			['id)I am a cloud(', 'cloud', 'I am a cloud'],
			['id{{I am a hexagon}}', 'hexagon', 'I am a hexagon'],
			['I am the default shape', 'default', 'I am the default shape'],
			['(No id)', 'rounded', 'No id'],
			[
				'history[Long history (since 1950)]',
				'square',
				'Long history (since 1950)'
			],
			['id["Quoted [with] brackets"]', 'square', 'Quoted [with] brackets'],
			['a[One<br/>Two]', 'square', 'One\nTwo']
		];
		for (const [line, shape, text] of cases)
			expect(readNode(line), line).toEqual({ shape, text });
	});

	it('read icons and classes, on their own line or the node’s, and leave them out', () => {
		const map = parseMindmap(
			'mindmap\n    Root\n        A\n        ::icon(fa fa-book)\n        B(B)\n        ::icon(fa fa-skull)\n        C[C]\n        :::urgent large\n        D[D] :::urgent'
		);
		expect(outline(map!.root)).toEqual({ Root: ['A', 'B', 'C', 'D'] });
	});

	it('read a markdown string over several lines, its formatting shown plain and its lines kept', () => {
		const map = parseMindmap(
			'mindmap\n    id1["`**Root** with\na second line\nUnicode works too: 🤓`"]\n      id2["`The dog in **the** hog... a *very long text* that wraps to a new line`"]\n      id3[Regular labels still works]'
		);
		expect(map?.root.text).toBe(
			'Root with\na second line\nUnicode works too: 🤓'
		);
		expect(map?.root.children.map((c) => c.text)).toEqual([
			'The dog in the hog... a very long text that wraps to a new line',
			'Regular labels still works'
		]);
	});

	it('leave a map it can’t read whole unread', () => {
		// A second root.
		expect(parseMindmap('mindmap\n  A\n    B\n  C')).toBeUndefined();
		// Brackets that don't close as they open.
		expect(parseMindmap('mindmap\n  A[open\n    B')).toBeUndefined();
		expect(parseMindmap('mindmap\n  A(one) two')).toBeUndefined();
		expect(parseMindmap('mindmap\n  A((circle)')).toBeUndefined();
		expect(parseMindmap('mindmap\n  A[]')).toBeUndefined();
		// Nothing in it, or not a mind map.
		expect(parseMindmap('mindmap')).toBeUndefined();
		expect(parseMindmap('mindmaps\n  A')).toBeUndefined();
		expect(parseMindmap('mindmap\n  ::icon(fa fa-book)\n  A')).toBeUndefined();
	});
});

describe('mind map layout', () => {
	it('split the branches in order, the two sides’ ends as even as they come', () => {
		const leaf = (text: string): MindmapNode => ({
			text,
			shape: 'default',
			children: []
		});
		const branch = (n: number) => ({
			...leaf('b'),
			children: Array.from({ length: n }, () => leaf('x'))
		});
		expect(splitBranches([branch(1)])).toBe(1);
		expect(splitBranches([branch(1), branch(1)])).toBe(1);
		expect(splitBranches([branch(3), branch(1), branch(2)])).toBe(1);
		expect(splitBranches([branch(1), branch(1), branch(3)])).toBe(2);
		expect(splitBranches([])).toBe(0);
	});

	it('put the root in the middle, branches either side, no two topics overlapping', () => {
		const map = parseMindmap(
			'mindmap\n  root((Warehouse))\n    Receiving\n      Count\n      Book in\n    Storage\n      Zones\n      Racks\n    Shipping\n      Carriers\n      Labels'
		)!;
		const placed = placeMindmap(map, measure);
		const [root, ...rest] = placed.topics;
		expect(placed.topics).toHaveLength(map.count);
		const right = rest.filter((t) => t.depth === 1 && t.x > root.x);
		const left = rest.filter((t) => t.depth === 1 && t.x < root.x);
		expect(right.length).toBeGreaterThan(0);
		expect(left.length).toBeGreaterThan(0);
		// Each branch keeps its own color slot, its topics with it.
		expect(new Set(rest.map((t) => t.branch))).toEqual(new Set([0, 1, 2]));
		for (const [i, a] of placed.topics.entries())
			for (const b of placed.topics.slice(i + 1))
				expect(
					Math.abs(a.x - b.x) >= (a.width + b.width) / 2
						|| Math.abs(a.y - b.y) >= (a.height + b.height) / 2
				).toBe(true);
		for (const t of placed.topics) {
			expect(t.x - t.width / 2).toBeGreaterThanOrEqual(0);
			expect(t.y - t.height / 2).toBeGreaterThanOrEqual(0);
			expect(t.x + t.width / 2).toBeLessThanOrEqual(placed.width);
			expect(t.y + t.height / 2).toBeLessThanOrEqual(placed.height);
		}
		expect(placed.links).toHaveLength(map.count - 1);
	});

	it('place a lone root', () => {
		const placed = placeMindmap(parseMindmap('mindmap\n  Alone')!, measure);
		expect(placed.topics).toHaveLength(1);
		expect(placed.links).toHaveLength(0);
		expect(placed.width).toBeGreaterThan(0);
	});
});
