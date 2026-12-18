// Places a flowchart by dagre's layered layout (ranks along its direction, crossings kept few):
// where each node, subgraph, edge and edge label goes, in pixels.
import dagre from '@dagrejs/dagre';
import type {
	Direction,
	FlowEdge,
	FlowNode,
	Flowchart,
	Shape
} from './flowchart';
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';

export interface PlacedNode extends FlowNode {
	x: number;
	y: number;
	width: number;
	height: number;
	text: Measured;
}

export interface PlacedEdge extends FlowEdge {
	points: { x: number; y: number }[];
	text?: Measured & { x: number; y: number };
}

export interface PlacedCluster {
	id: string;
	title: string;
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Placed {
	nodes: PlacedNode[];
	edges: PlacedEdge[];
	clusters: PlacedCluster[];
	width: number;
	height: number;
}

const PAD_X = 16;
const PAD_Y = 10;
/** Sets the room above a subgraph's nodes for its title. */
const TITLE = 24;
const MARGIN = 8;

/**
 * Returns a node's box around its text, by its shape: a diamond and a circle need more than a rectangle.
 * A state diagram's dots and bars have no text, and a bar lies across the way it runs.
 */
function box(
	shape: Shape,
	w: number,
	h: number,
	direction: Direction
): [number, number] {
	const width = w + 2 * PAD_X;
	const height = h + 2 * PAD_Y;
	const across = direction === 'TB' || direction === 'BT';
	switch (shape) {
		case 'start':
			return [14, 14];
		case 'end':
			return [18, 18];
		case 'fork':
			return across ? [70, 8] : [8, 70];
		case 'rhombus':
			// A choice with no text is a small diamond.
			if (!w) return [26, 26];
			return [width + height, height + width / 2.5];
		case 'circle':
		case 'double-circle': {
			const d = Math.max(width, height) + (shape === 'double-circle' ? 10 : 0);
			return [d, d];
		}
		case 'hexagon':
		case 'parallelogram':
		case 'parallelogram-alt':
		case 'trapezoid':
		case 'trapezoid-alt':
		case 'asymmetric':
			return [width + height, height];
		case 'stadium':
			return [width + height / 2, height];
		case 'cylinder':
			return [width, height + 16];
		default:
			return [width, height];
	}
}

export type Spacing = 'compact' | 'normal' | 'roomy';

/** Sets the room between boxes side by side, and between ranks. */
const SPACING: Record<Spacing, { nodesep: number; ranksep: number }> = {
	compact: { nodesep: 20, ranksep: 28 },
	normal: { nodesep: 36, ranksep: 48 },
	roomy: { nodesep: 60, ranksep: 84 }
};

/** Holds how the reader asked for it laid out, over what the chart says. */
export interface LayoutChoices {
	direction?: Direction;
	spacing?: Spacing;
	/** Shows the edges' labels: without them, ranks close up. */
	labels?: boolean;
	/** Sizes a node of its own, over the box its shape puts around its text: a class with its members. */
	size?: (node: FlowNode) => [width: number, height: number] | undefined;
}

/**
 * Finds where everything in `chart` goes. `measure` gives a text's lines (wrapped as it chooses) and size;
 * the page's font decides those, so the caller measures.
 */
export function placeFlowchart(
	chart: Flowchart,
	measure: (text: string) => Measured,
	{
		direction,
		spacing = 'normal',
		labels: withLabels = true,
		size
	}: LayoutChoices = {}
): Placed {
	const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
	g.setGraph({
		rankdir: direction ?? chart.direction,
		...SPACING[spacing],
		edgesep: 16,
		marginx: MARGIN,
		marginy: MARGIN
	});
	g.setDefaultEdgeLabel(() => ({}));
	const texts = new Map<string, Measured>();
	for (const node of chart.nodes) {
		const text = measure(node.label);
		texts.set(node.id, text);
		const [width, height] =
			size?.(node)
			?? box(node.shape, text.width, text.height, direction ?? chart.direction);
		g.setNode(node.id, { width, height });
	}
	for (const c of chart.clusters) g.setNode(c.id, {});
	for (const c of chart.clusters) if (c.parent) g.setParent(c.id, c.parent);
	for (const node of chart.nodes)
		if (node.parent) g.setParent(node.id, node.parent);
	const labels = chart.edges.map((e) =>
		e.label && withLabels ? measure(e.label) : undefined
	);
	chart.edges.forEach((e, i) => {
		const label = labels[i];
		g.setEdge(
			e.from,
			e.to,
			{
				minlen: e.length,
				width: label ? label.width + 8 : 0,
				height: label ? label.height + 4 : 0,
				labelpos: 'c'
			},
			String(i)
		);
	});
	dagre.layout(g);

	const nodes: PlacedNode[] = chart.nodes.map((n) => {
		const p = g.node(n.id);
		return {
			...n,
			x: p.x,
			y: p.y,
			width: p.width,
			height: p.height,
			text: texts.get(n.id)!
		};
	});
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const edges: PlacedEdge[] = chart.edges.map((e, i) => {
		const p = g.edge(e.from, e.to, String(i));
		const points = p.points.map(({ x, y }: { x: number; y: number }) => ({
			x,
			y
		}));
		clip(points, byId.get(e.from)!, 'start');
		clip(points, byId.get(e.to)!, 'end');
		const label = labels[i];
		return {
			...e,
			points,
			...(label && p.x !== undefined
				? {
						text: {
							...label,
							x: p.x,
							y: p.y
						}
					}
				: {})
		};
	});
	// Subgraphs grow upward to hold their titles.
	const clusters: PlacedCluster[] = chart.clusters.map((c) => {
		const p = g.node(c.id);
		return {
			id: c.id,
			title: c.title,
			x: p.x - p.width / 2,
			y: p.y - p.height / 2 - TITLE,
			width: p.width,
			height: p.height + TITLE
		};
	});
	const all = [
		...nodes.map((n) => [
			n.x - n.width / 2,
			n.y - n.height / 2,
			n.x + n.width / 2,
			n.y + n.height / 2
		]),
		...clusters.map((c) => [c.x, c.y, c.x + c.width, c.y + c.height]),
		...edges.flatMap((e) => e.points.map((p) => [p.x, p.y, p.x, p.y]))
	];
	const minX = Math.min(...all.map((b) => b[0])) - MARGIN;
	const minY = Math.min(...all.map((b) => b[1])) - MARGIN;
	const maxX = Math.max(...all.map((b) => b[2])) + MARGIN;
	const maxY = Math.max(...all.map((b) => b[3])) + MARGIN;
	// Shifted so everything starts at 0: a title above a top subgraph would sit above the frame.
	for (const n of nodes) [n.x, n.y] = [n.x - minX, n.y - minY];
	for (const c of clusters) [c.x, c.y] = [c.x - minX, c.y - minY];
	for (const e of edges) {
		for (const p of e.points) [p.x, p.y] = [p.x - minX, p.y - minY];
		if (e.text) [e.text.x, e.text.y] = [e.text.x - minX, e.text.y - minY];
	}
	return {
		nodes,
		edges,
		clusters,
		width: maxX - minX,
		height: maxY - minY
	};
}

/**
 * Moves the edge's end onto the node's outline rather than its bounding box: dagre ends edges on the box,
 * which leaves a gap before a diamond's or a circle's edge.
 */
function clip(
	points: { x: number; y: number }[],
	node: PlacedNode,
	end: 'start' | 'end'
) {
	if (points.length < 2) return;
	const [i, j] =
		end === 'start' ? [0, 1] : [points.length - 1, points.length - 2];
	const from = points[j];
	const dx = from.x - node.x;
	const dy = from.y - node.y;
	if (!dx && !dy) return;
	const hw = node.width / 2;
	const hh = node.height / 2;
	let t: number;
	if (node.shape === 'rhombus') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
	else if (['circle', 'double-circle', 'start', 'end'].includes(node.shape))
		t = hw / Math.hypot(dx, dy);
	else return;
	points[i] = { x: node.x + dx * t, y: node.y + dy * t };
}
