// Runs dagre on a graph already measured: boxes' sizes in, positions out. Plain data both ways, so
// the same call runs on the page or in a worker (layout.worker.ts); layout.ts builds the request
// from a chart and turns the reply into what is drawn.
import dagre from '@dagrejs/dagre';

/** Holds a graph to lay out, every size measured: what layout.ts sends and the worker receives. */
export interface LayoutRequest {
	graph: {
		rankdir: string;
		nodesep: number;
		ranksep: number;
		edgesep: number;
		marginx: number;
		marginy: number;
	};
	nodes: { id: string; width: number; height: number; parent?: string }[];
	/** Lists the subgraphs: dagre sizes them around what they hold. */
	clusters: { id: string; parent?: string }[];
	/** Lists the edges, each label's box as the edge's width and height (0 for none). */
	edges: {
		from: string;
		to: string;
		minlen: number;
		width: number;
		height: number;
	}[];
}

export interface Point {
	x: number;
	y: number;
}

/** Holds where dagre put each of a request's nodes, subgraphs and edges, in the request's order. */
export interface LayoutResult {
	/** Holds each node's center and size. */
	nodes: (Point & { width: number; height: number })[];
	/** Holds each subgraph's center and size. */
	clusters: (Point & { width: number; height: number })[];
	/** Holds each edge's points and its label's center, if it has one. */
	edges: { points: Point[]; label?: Point }[];
}

/** Lays out `r` with dagre's layered layout: ranks along its direction, crossings kept few. */
export function runLayout(r: LayoutRequest): LayoutResult {
	const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
	g.setGraph({ ...r.graph });
	g.setDefaultEdgeLabel(() => ({}));
	for (const n of r.nodes)
		g.setNode(n.id, { width: n.width, height: n.height });
	for (const c of r.clusters) g.setNode(c.id, {});
	for (const c of r.clusters) if (c.parent) g.setParent(c.id, c.parent);
	for (const n of r.nodes) if (n.parent) g.setParent(n.id, n.parent);
	r.edges.forEach((e, i) =>
		g.setEdge(
			e.from,
			e.to,
			{ minlen: e.minlen, width: e.width, height: e.height, labelpos: 'c' },
			String(i)
		)
	);
	dagre.layout(g);
	const box = (id: string) => {
		const { x, y, width, height } = g.node(id);
		return { x, y, width, height };
	};
	return {
		nodes: r.nodes.map((n) => box(n.id)),
		clusters: r.clusters.map((c) => box(c.id)),
		edges: r.edges.map((e, i) => {
			const p = g.edge(e.from, e.to, String(i));
			const points = p.points.map(({ x, y }: Point) => ({ x, y }));
			return e.width && p.x !== undefined
				? { points, label: { x: p.x, y: p.y } }
				: { points };
		})
	};
}
