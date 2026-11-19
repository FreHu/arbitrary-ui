// Decides where each node of a graph is drawn, how big, in which colour slot.
import {
	forceCenter,
	forceLink,
	forceManyBody,
	forceSimulation,
	type SimulationNodeDatum
} from 'd3-force';
import { stratify, tree } from 'd3-hierarchy';
import dagre from '@dagrejs/dagre';
import { MAX_SERIES } from '@arbitrary-ui/core/infer/bars';
import type { Graph, NodeId } from '@arbitrary-ui/core/infer/graph';
import { extent } from '@arbitrary-ui/core/infer/guards';
import { slotVar } from './palette';

/** Past this many nodes without positions, a layout takes longer than the page should freeze for. */
export const LAYOUT_MAX_NODES = 3000;
/**
 * Past this many, a layered layout takes too long to wait for on a click: dagre placed 200 nodes
 * with two links each in 230 ms unthrottled, 1,000 in 9.6 s.
 */
export const LAYERED_MAX_NODES = 200;

/**
 * Chooses where the dots go: where the data puts them, as a tree (children below their parent), spread
 * out by a force layout, or in layers, each link pointing down (dagre's layered layout).
 */
export type GraphLayout = 'data' | 'tree' | 'force' | 'layered';

/** Lists the layouts a graph can have, the one it opens with first. */
export function layoutsOf(graph: Graph): GraphLayout[] {
	const n = graph.nodes.length;
	const out: GraphLayout[] = [];
	if (graph.tree) out.push('tree');
	if (graph.placed) out.push('data');
	if (n <= LAYOUT_MAX_NODES) out.push('force');
	if (n <= LAYERED_MAX_NODES && graph.edges.length) out.push('layered');
	return out;
}
/** Groups beyond this many share the neutral "Other" colour. */
const COLOUR_SLOTS = MAX_SERIES - 1;

export interface Placed {
	x: Float64Array;
	y: Float64Array;
	/** Holds edges as node indices. */
	edges: Int32Array;
	degree: Int32Array;
	/** Holds the rows through each node, when edges were merged from a table; the degree otherwise. */
	weight: Float64Array;
	/** Holds the colour slot per node: 0 … COLOUR_SLOTS-1, COLOUR_SLOTS for "Other", -1 when ungrouped. */
	slot: Int8Array;
	/** Holds the group in each slot, most frequent first, and how many nodes it has. */
	legend: { group: string | number; count: number }[];
	/** Counts the nodes folded into "Other". */
	other: number;
	bounds: { x0: number; y0: number; w: number; h: number };
}

/**
 * Finds positions as the data gives them, or from a force layout run to rest: linked nodes pull
 * together, all push apart. Returns undefined for a graph too big to lay out.
 */
export function place(
	graph: Graph,
	layout: GraphLayout | undefined = layoutsOf(graph)[0]
): Placed | undefined {
	const n = graph.nodes.length;
	if (!layout) return undefined;
	const index = new Map<NodeId, number>(
		graph.nodes.map((node, i) => [node.id, i])
	);
	const edges = new Int32Array(graph.edges.length * 2);
	const degree = new Int32Array(n);
	const weight = new Float64Array(n);
	graph.edges.forEach(([a, b], i) => {
		const ia = index.get(a)!;
		const ib = index.get(b)!;
		edges[2 * i] = ia;
		edges[2 * i + 1] = ib;
		degree[ia]++;
		degree[ib]++;
		const w = graph.weights?.[i] ?? 1;
		weight[ia] += w;
		weight[ib] += w;
	});

	const x = new Float64Array(n);
	const y = new Float64Array(n);
	if (layout === 'layered') layLayers(graph, x, y);
	else if (layout === 'tree' && layTree(graph, x, y)) {
		// The tree layout has written the positions.
	} else if (layout === 'data') {
		graph.nodes.forEach((node, i) => {
			x[i] = node.x!;
			y[i] = node.y!;
		});
	} else {
		const sim: SimulationNodeDatum[] = graph.nodes.map(() => ({}));
		const links = graph.edges.map((_, i) => ({
			source: edges[2 * i],
			target: edges[2 * i + 1]
		}));
		const run = forceSimulation(sim)
			.force('link', forceLink(links))
			.force('charge', forceManyBody())
			.force('center', forceCenter())
			.stop();
		run.tick(
			Math.ceil(Math.log(run.alphaMin()) / Math.log(1 - run.alphaDecay()))
		);
		sim.forEach((d, i) => {
			x[i] = d.x!;
			y[i] = d.y!;
		});
	}

	const counts = new Map<string | number, number>();
	for (const node of graph.nodes)
		if (node.group !== undefined)
			counts.set(node.group, (counts.get(node.group) ?? 0) + 1);
	const ranked = [...counts].sort((a, b) => b[1] - a[1]);
	const slotOf = new Map(ranked.slice(0, COLOUR_SLOTS).map(([g], i) => [g, i]));
	const slot = new Int8Array(n);
	graph.nodes.forEach((node, i) => {
		slot[i] =
			node.group === undefined ? -1 : (slotOf.get(node.group) ?? COLOUR_SLOTS);
	});

	const xs = extent(x) ?? { min: 0, max: 0 };
	const ys = extent(y) ?? { min: 0, max: 0 };
	return {
		x,
		y,
		edges,
		degree,
		weight,
		slot,
		legend: ranked
			.slice(0, COLOUR_SLOTS)
			.map(([group, count]) => ({ group, count })),
		other: ranked.slice(COLOUR_SLOTS).reduce((sum, [, c]) => sum + c, 0),
		bounds: {
			x0: xs.min,
			y0: ys.min,
			w: xs.max - xs.min || 1,
			h: ys.max - ys.min || 1
		}
	};
}

/**
 * Lays out each link pointing down a layer, crossings kept few: dagre's layered layout. A tree's links go
 * from child to parent, so they're turned round to put parents above.
 */
function layLayers(graph: Graph, x: Float64Array, y: Float64Array) {
	const g = new dagre.graphlib.Graph({ multigraph: true });
	g.setGraph({
		rankdir: 'TB',
		nodesep: 14,
		ranksep: 36
	});
	g.setDefaultEdgeLabel(() => ({}));
	graph.nodes.forEach((_, i) =>
		g.setNode(String(i), { width: 10, height: 10 })
	);
	const index = new Map(graph.nodes.map((node, i) => [node.id, String(i)]));
	graph.edges.forEach(([a, b], i) => {
		const [from, to] = graph.tree ? [b, a] : [a, b];
		g.setEdge(index.get(from)!, index.get(to)!, {}, String(i));
	});
	dagre.layout(g);
	graph.nodes.forEach((_, i) => {
		const p = g.node(String(i));
		x[i] = p.x;
		y[i] = p.y;
	});
}

/** Stands above several roots, so they lay out side by side as one tree; never drawn. */
const ABOVE_ROOTS = '\u0000';

/**
 * Lays out children below their parent, one row per depth, siblings side by side. Returns false when the links
 * don't form a tree after all (a cycle), and the caller falls back to a force layout.
 */
function layTree(graph: Graph, x: Float64Array, y: Float64Array): boolean {
	const parent = new Map(
		graph.edges.map(([child, p]) => [String(child), String(p)])
	);
	const ids = graph.nodes.map((node) => String(node.id));
	const rows = ids.map((id) => ({
		id,
		parentId: parent.get(id) ?? ABOVE_ROOTS
	}));
	rows.push({ id: ABOVE_ROOTS, parentId: '' });
	let root;
	try {
		root = stratify<{ id: string; parentId: string }>()
			.id((d) => d.id)
			.parentId((d) => d.parentId || null)(rows);
	} catch {
		return false;
	}
	// Depths three sibling gaps apart: rows read as levels, not a smear.
	const laid = tree<{ id: string; parentId: string }>().nodeSize([1, 3])(root);
	const at = new Map(ids.map((id, i) => [id, i]));
	for (const d of laid.descendants()) {
		const i = at.get(d.data.id);
		if (i === undefined) continue;
		x[i] = d.x;
		y[i] = d.y;
	}
	return true;
}

export function slotColour(slot: number) {
	return slotVar(slot >= COLOUR_SLOTS ? 'other' : Math.max(slot, 0));
}
