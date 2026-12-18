// Places a class diagram as a flowchart is placed (layout.ts, dagre): each class a box of three
// compartments (name, attributes, methods) sized to its text, notes beside the classes they're for,
// namespaces as frames, and each relation's cardinalities by its ends.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import type { ClassBox, ClassDiagram, Member, Relation } from './classes';
import type { FlowEdge, FlowNode, Flowchart } from './flowchart';
import {
	flowchartJob,
	runJob,
	thenJob,
	type LayoutChoices,
	type LayoutJob,
	type Placed as FlowPlaced,
	type PlacedCluster,
	type PlacedNode
} from './layout';

const PAD_X = 12;
const PAD_Y = 5;
/** Sets how much wider a class's name is drawn than measured: it's bold. */
const BOLD = 1.1;
/** Sets how far along its line, and how far beside it, a cardinality stands from the box. */
const ALONG = 16;
const BESIDE = 10;

/** Holds a line of a compartment: a member, or the name and its annotations. */
export interface Row {
	lines: string[];
	/** Says where its middle is, down from the box's top. */
	y: number;
	member?: Member;
}

export interface PlacedClass extends ClassBox {
	x: number;
	y: number;
	width: number;
	height: number;
	/** Holds the annotations (as `«interface»`) and the name, in the top compartment. */
	header: Row[];
	rows: Row[];
	/** Says where the lines between compartments are, down from the box's top. */
	dividers: [number, number];
}

export interface Placed {
	classes: PlacedClass[];
	relations: (Relation & {
		points: { x: number; y: number }[];
		text?: Measured & { x: number; y: number };
		/** Places the cardinalities, beside the line near each end. */
		counts: { text: string; x: number; y: number }[];
	})[];
	notes: (PlacedNode & { for?: string })[];
	/** Holds the dotted lines from each note to its class. */
	noteLines: { x: number; y: number }[][];
	namespaces: PlacedCluster[];
	width: number;
	height: number;
}

/** Returns the flowchart dagre places: the classes and notes its nodes, relations and note lines its edges. */
export function asFlowchart(d: ClassDiagram): Flowchart {
	const nodes: FlowNode[] = d.classes.map((c) => ({
		id: c.id,
		label: c.label,
		shape: 'rect',
		...(c.namespace ? { parent: c.namespace } : {})
	}));
	const edges: FlowEdge[] = d.relations.map((r) => ({
		from: r.from,
		to: r.to,
		line: r.line,
		start: 'none',
		end: 'none',
		length: 1,
		...(r.label ? { label: r.label } : {})
	}));
	d.notes.forEach((n, k) => {
		const id = `[note]${k}`;
		const parent = d.classes.find((c) => c.id === n.for)?.namespace;
		nodes.push({
			id,
			label: n.text,
			shape: 'note',
			...(parent ? { parent } : {})
		});
		if (n.for)
			edges.push({
				from: id,
				to: n.for,
				line: 'dotted',
				start: 'none',
				end: 'none',
				length: 1
			});
	});
	return {
		direction: d.direction,
		nodes,
		edges,
		clusters: d.namespaces.map((n) => ({
			id: n.id,
			title: n.id,
			...(n.parent ? { parent: n.parent } : {})
		}))
	};
}

/** Lays out a class's compartments, from the top of its box: their rows, dividers and the room they take. */
function compartments(c: ClassBox, measure: (text: string) => Measured) {
	let y = PAD_Y;
	let width = 0;
	const rowsOf = (items: { text: string; member?: Member }[]) =>
		items.map(({ text, member }): Row => {
			const m = measure(text);
			width = Math.max(width, m.width * (member ? 1 : BOLD));
			const row = { lines: m.lines, y: y + m.height / 2, member };
			y += m.height;
			return row;
		});
	const header = rowsOf([
		...c.annotations.map((a) => ({ text: `«${a}»` })),
		{ text: c.label }
	]);
	y += PAD_Y;
	const first = y;
	y += PAD_Y;
	const attributes = rowsOf(
		c.attributes.map((m) => ({ text: m.text, member: m }))
	);
	y += PAD_Y;
	const second = y;
	y += PAD_Y;
	const methods = rowsOf(c.methods.map((m) => ({ text: m.text, member: m })));
	y += PAD_Y;
	return {
		header,
		rows: [...attributes, ...methods],
		dividers: [first, second] as [number, number],
		width: width + 2 * PAD_X,
		height: y
	};
}

/** Returns where a cardinality goes: a little along the line from its end, and to one side of it. */
function countAt(points: { x: number; y: number }[], side: 'from' | 'to') {
	const [p, q] =
		side === 'from' ? [points[0], points[1]] : [points.at(-1)!, points.at(-2)!];
	const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
	const [dx, dy] = [(q.x - p.x) / length, (q.y - p.y) / length];
	return {
		x: p.x + dx * ALONG - dy * BESIDE,
		y: p.y + dy * ALONG + dx * BESIDE
	};
}

/** Finds where everything in `d` goes, `measure` giving a text's lines and size in the page's font. */
export function placeClasses(
	d: ClassDiagram,
	measure: (text: string) => Measured,
	choices: Omit<LayoutChoices, 'size'> = {}
): Placed {
	return runJob(classesJob(d, measure, choices));
}

/**
 * Measures `d` and builds what dagre needs to place it, as placeClasses does, without running dagre yet.
 * `choices` may be the menu's state: its fields are read one by one, as a spread misses getters.
 */
export function classesJob(
	d: ClassDiagram,
	measure: (text: string) => Measured,
	{ direction, spacing, labels }: Omit<LayoutChoices, 'size'> = {}
): LayoutJob<Placed> {
	const boxes = new Map(d.classes.map((c) => [c.id, compartments(c, measure)]));
	const job = flowchartJob(asFlowchart(d), measure, {
		direction,
		spacing,
		labels,
		size: (n) => {
			const b = boxes.get(n.id);
			return b && n.shape !== 'note' ? [b.width, b.height] : undefined;
		}
	});
	return thenJob(job, (placed) => classesOf(d, boxes, placed));
}

/** Puts each class's compartments, each relation's cardinalities and the notes where dagre placed them. */
function classesOf(
	d: ClassDiagram,
	boxes: Map<string, ReturnType<typeof compartments>>,
	placed: FlowPlaced
): Placed {
	const classes: PlacedClass[] = d.classes.map((c, i) => {
		const n = placed.nodes[i];
		const { header, rows, dividers } = boxes.get(c.id)!;
		return {
			...c,
			x: n.x,
			y: n.y,
			width: n.width,
			height: n.height,
			header,
			rows,
			dividers
		};
	});
	return {
		classes,
		relations: d.relations.map((r, i) => {
			const e = placed.edges[i];
			const counts = [
				...(r.fromCount
					? [{ text: r.fromCount, ...countAt(e.points, 'from') }]
					: []),
				...(r.toCount ? [{ text: r.toCount, ...countAt(e.points, 'to') }] : [])
			];
			return {
				...r,
				points: e.points,
				...(e.text ? { text: e.text } : {}),
				counts
			};
		}),
		notes: placed.nodes.slice(d.classes.length).map((n, k) => ({
			...n,
			...(d.notes[k].for ? { for: d.notes[k].for } : {})
		})),
		noteLines: placed.edges.slice(d.relations.length).map((e) => e.points),
		namespaces: placed.clusters,
		width: placed.width,
		height: placed.height
	};
}
