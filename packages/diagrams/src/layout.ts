// Places a flowchart by dagre's layered layout (ranks along its direction, crossings kept few):
// where each node, subgraph, edge and edge label goes, in pixels. dagre itself runs in dagre-run.ts.
import { runLayout, type LayoutRequest, type LayoutResult } from './dagre-run';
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
}

/** Sizes a node of its own, over the box its shape puts around its text: a class with its members. */
export type NodeSize = (
	node: FlowNode
) => [width: number, height: number] | undefined;

/**
 * Holds a measured graph for dagre, and how to turn where dagre put it into what is drawn. The
 * request is plain data, so dagre may run in a worker (layouts.svelte.ts) while `finish` stays here.
 */
export interface LayoutJob<T> {
	request: LayoutRequest;
	finish: (result: LayoutResult) => T;
}

/** Runs `job` on the spot: dagre on this thread. */
export const runJob = <T>(job: LayoutJob<T>): T =>
	job.finish(runLayout(job.request));

/** Returns a job that runs `job` and then `then` on what it drew. */
export const thenJob = <T, U>(
	job: LayoutJob<T>,
	then: (placed: T) => U
): LayoutJob<U> => ({
	request: job.request,
	finish: (r) => then(job.finish(r))
});

/**
 * Finds where everything in `chart` goes. `measure` gives a text's lines (wrapped as it chooses) and size;
 * the page's font decides those, so the caller measures.
 */
export function placeFlowchart(
	chart: Flowchart,
	measure: (text: string) => Measured,
	choices: LayoutChoices = {}
): Placed {
	return runJob(flowchartJob(chart, measure, choices));
}

/**
 * Measures `chart`'s text and builds what dagre needs to place it, as placeFlowchart does, without
 * running dagre yet. `choices` may be the layout menu's state: only this function reads its fields,
 * one by one, as a spread misses its getters; every caller passes it whole.
 */
export function flowchartJob(
	chart: Flowchart,
	measure: (text: string) => Measured,
	{
		direction,
		spacing = 'normal',
		labels: withLabels = true
	}: LayoutChoices = {},
	size?: NodeSize
): LayoutJob<Placed> {
	const rankdir = direction ?? chart.direction;
	const texts = chart.nodes.map((n) => measure(n.label));
	const labels = chart.edges.map((e) =>
		e.label && withLabels ? measure(e.label) : undefined
	);
	const request: LayoutRequest = {
		graph: {
			rankdir,
			...SPACING[spacing],
			edgesep: 16,
			marginx: MARGIN,
			marginy: MARGIN
		},
		nodes: chart.nodes.map((n, i) => {
			const [width, height] =
				size?.(n) ?? box(n.shape, texts[i].width, texts[i].height, rankdir);
			return n.parent
				? { id: n.id, width, height, parent: n.parent }
				: { id: n.id, width, height };
		}),
		clusters: chart.clusters.map((c) =>
			c.parent ? { id: c.id, parent: c.parent } : { id: c.id }
		),
		edges: chart.edges.map((e, i) => {
			const label = labels[i];
			return {
				from: e.from,
				to: e.to,
				minlen: e.length,
				width: label ? label.width + 8 : 0,
				height: label ? label.height + 4 : 0
			};
		})
	};
	return {
		request,
		finish: (r) => placedOf(chart, texts, labels, r)
	};
}

/** Turns where dagre put `chart`'s parts into what is drawn: edges ending on their shapes, all moved to start at 0. */
function placedOf(
	chart: Flowchart,
	texts: Measured[],
	labels: (Measured | undefined)[],
	r: LayoutResult
): Placed {
	const nodes: PlacedNode[] = chart.nodes.map((n, i) => ({
		...n,
		...r.nodes[i],
		text: texts[i]
	}));
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const edges: PlacedEdge[] = chart.edges.map((e, i) => {
		const { points: at, label: center } = r.edges[i];
		const points = at.map(({ x, y }) => ({ x, y }));
		clip(points, byId.get(e.from)!, 'start');
		clip(points, byId.get(e.to)!, 'end');
		const label = labels[i];
		return {
			...e,
			points,
			...(label && center ? { text: { ...label, ...center } } : {})
		};
	});
	// Subgraphs grow upward to hold their titles.
	const clusters: PlacedCluster[] = chart.clusters.map((c, i) => {
		const p = r.clusters[i];
		return {
			id: c.id,
			title: c.title,
			x: p.x - p.width / 2,
			y: p.y - p.height / 2 - TITLE,
			width: p.width,
			height: p.height + TITLE
		};
	});
	let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
	const take = (x0: number, y0: number, x1: number, y1: number) => {
		minX = Math.min(minX, x0);
		minY = Math.min(minY, y0);
		maxX = Math.max(maxX, x1);
		maxY = Math.max(maxY, y1);
	};
	for (const n of nodes)
		take(
			n.x - n.width / 2,
			n.y - n.height / 2,
			n.x + n.width / 2,
			n.y + n.height / 2
		);
	for (const c of clusters) take(c.x, c.y, c.x + c.width, c.y + c.height);
	for (const e of edges) for (const p of e.points) take(p.x, p.y, p.x, p.y);
	minX -= MARGIN;
	minY -= MARGIN;
	maxX += MARGIN;
	maxY += MARGIN;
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
