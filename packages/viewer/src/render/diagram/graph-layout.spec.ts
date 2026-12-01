import { describe, expect, it } from 'vitest';
import type { Graph } from '@arbitrary-ui/core/infer/shapes/graph';
import { LAYERED_MAX_NODES, layoutsOf, place } from './graph-layout';

const graph = (edges: [string, string][], more: Partial<Graph> = {}): Graph => {
	const ids = [...new Set(edges.flat())];
	return {
		nodes: ids.map((id) => ({ id, fields: {} })),
		edges,
		placed: false,
		...more
	};
};

describe('graph layouts', () => {
	it('offer the ones a graph can have, the one it opens with first', () => {
		const pipeline = graph([
			['build', 'test'],
			['test', 'deploy']
		]);
		expect(layoutsOf(pipeline)).toEqual(['force', 'layered']);
		expect(layoutsOf(graph([['child', 'parent']], { tree: true }))).toEqual([
			'tree',
			'force',
			'layered'
		]);
		const big = graph(
			Array.from({ length: LAYERED_MAX_NODES }, (_, i) => [
				`n${i}`,
				`n${i + 1}`
			])
		);
		expect(layoutsOf(big)).toEqual(['force']);
	});

	it('in layers, put each link pointing down, a tree’s parents above', () => {
		const edges: [string, string][] = [
			['build', 'test'],
			['build', 'lint'],
			['test', 'deploy'],
			['lint', 'deploy']
		];
		const p = place(graph(edges), 'layered')!;
		for (let i = 0; i < p.edges.length; i += 2)
			expect(p.y[p.edges[i + 1]]).toBeGreaterThan(p.y[p.edges[i]]);
		// A tree's links point from child to parent: the parent is the one above.
		const tree = place(
			graph(
				[
					['a', 'root'],
					['b', 'root']
				],
				{ tree: true }
			),
			'layered'
		)!;
		// Nodes in order met: a, root, b.
		expect(tree.y[1]).toBeLessThan(tree.y[0]);
		expect(tree.y[2]).toBe(tree.y[0]);
	});
});
