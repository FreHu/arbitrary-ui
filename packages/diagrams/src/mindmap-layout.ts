// Places a mind map: the root in the middle, its branches split between its right and left so the two
// sides hold about as many topics, each side a tidy tree (d3-hierarchy) growing outward, a column per depth.
import { hierarchy, tree, type HierarchyPointNode } from 'd3-hierarchy';
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import type { Mindmap, MindmapNode, MindmapShape } from './mindmap';

export interface PlacedTopic {
	/** Holds its center. */
	x: number;
	y: number;
	width: number;
	height: number;
	shape: MindmapShape;
	text: Measured;
	depth: number;
	/** Holds which of the root's branches it's on, from 0; -1 for the root. */
	branch: number;
	/** Says which way it grows from the root. */
	side: 1 | -1;
}

export interface PlacedLink {
	/** Holds the line's path. */
	d: string;
	/** Holds the depth of the topic it leads to: 1 for a line from the root. */
	depth: number;
	branch: number;
}

export interface PlacedMindmap {
	topics: PlacedTopic[];
	links: PlacedLink[];
	width: number;
	height: number;
}

const MARGIN = 8;
/** Sets the room between the root and its branches, and between two columns further out. */
const GAP_ROOT = 48;
const GAP = 28;
/** Sets the room between two topics above each other: siblings, then cousins. */
const SIBLINGS = 8;
const COUSINS = 18;

/** Returns the room a shape leaves around its text, on each side: across, then down. */
function padding(shape: MindmapShape): [number, number] {
	switch (shape) {
		case 'default':
			return [4, 5];
		case 'cloud':
		case 'bang':
			return [20, 14];
		case 'hexagon':
			return [20, 8];
		default:
			return [12, 8];
	}
}

/** Returns a topic's size around its measured text: a circle as wide as it is high. */
function sizeOf(shape: MindmapShape, text: Measured): [number, number] {
	const [px, py] = padding(shape);
	const w = text.width + 2 * px;
	const h = text.height + 2 * py;
	if (shape === 'circle') {
		const d = Math.hypot(text.width, text.height) + 12;
		return [d, d];
	}
	return [w, h];
}

/** Counts the topics at the ends of a branch: how much room it takes up and down. */
const leaves = (n: MindmapNode): number =>
	n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1;

/**
 * Splits the root's branches in two, in order: the first ones to the right, the rest to the left,
 * where the two sides' topics at the ends come closest to even.
 */
export function splitBranches(branches: MindmapNode[]): number {
	const weights = branches.map(leaves);
	const total = weights.reduce((s, w) => s + w, 0);
	let best = branches.length;
	let bestDiff = Infinity;
	let right = 0;
	for (let i = 0; i <= branches.length; i++) {
		const diff = Math.abs(total - 2 * right);
		// Ties go to the right: a single branch, or an even pair, reads from the root to the right.
		if (diff < bestDiff) {
			bestDiff = diff;
			best = i;
		}
		right += weights[i] ?? 0;
	}
	return Math.max(best, Math.min(1, branches.length));
}

interface Sized {
	node: MindmapNode;
	text: Measured;
	width: number;
	height: number;
	branch: number;
	children: Sized[];
}

/** Places `map`, its text measured with `measure`. */
export function placeMindmap(
	map: Mindmap,
	measure: (text: string) => Measured
): PlacedMindmap {
	const size = (node: MindmapNode, branch: number): Sized => {
		const text = measure(node.text);
		const [width, height] = sizeOf(node.shape, text);
		return {
			node,
			text,
			width,
			height,
			branch,
			children: node.children.map((c) => size(c, branch))
		};
	};
	// A root written plain is boxed: the lines to its branches leave from its middle, under it.
	const root = size(
		{
			...map.root,
			shape: map.root.shape === 'default' ? 'rounded' : map.root.shape
		},
		-1
	);
	root.children = map.root.children.map((c, i) => size(c, i));
	const cut = splitBranches(map.root.children);
	const sides: [1 | -1, Sized[]][] = [
		[1, root.children.slice(0, cut)],
		[-1, root.children.slice(cut)]
	];

	const topics: PlacedTopic[] = [
		{
			x: 0,
			y: 0,
			width: root.width,
			height: root.height,
			shape: root.node.shape,
			text: root.text,
			depth: 0,
			branch: -1,
			side: 1
		}
	];
	/** Holds each line's ends and branch, drawn once the topics have moved into place. */
	const pairs: [PlacedTopic, PlacedTopic, number][] = [];

	for (const [side, branches] of sides) {
		if (!branches.length) continue;
		const laid = tree<Sized>()
			.nodeSize([1, 1])
			.separation(
				(a, b) =>
					(a.data.height + b.data.height) / 2
					+ (a.parent === b.parent ? SIBLINGS : COUSINS)
			)(hierarchy<Sized>({ ...root, children: branches }));
		// Columns: each as wide as its widest topic, the first clear of the root.
		const widest: number[] = [];
		laid.each((d) => {
			widest[d.depth] = Math.max(widest[d.depth] ?? 0, d.data.width);
		});
		const start = [0, root.width / 2 + GAP_ROOT];
		for (let k = 2; k < widest.length; k++)
			start[k] = start[k - 1] + widest[k - 1] + GAP;
		const at = new Map<HierarchyPointNode<Sized>, PlacedTopic>();
		at.set(laid, topics[0]);
		laid.each((d) => {
			if (!d.depth) return;
			const t: PlacedTopic = {
				x: side * (start[d.depth] + d.data.width / 2),
				y: d.x - laid.x,
				width: d.data.width,
				height: d.data.height,
				shape: d.data.node.shape,
				text: d.data.text,
				depth: d.depth,
				branch: d.data.branch,
				side
			};
			at.set(d, t);
			topics.push(t);
		});
		laid.each((d) => {
			if (!d.parent) return;
			pairs.push([at.get(d.parent)!, at.get(d)!, d.data.branch]);
		});
	}

	const x0 = Math.min(...topics.map((t) => t.x - t.width / 2));
	const x1 = Math.max(...topics.map((t) => t.x + t.width / 2));
	const y0 = Math.min(...topics.map((t) => t.y - t.height / 2));
	const y1 = Math.max(...topics.map((t) => t.y + t.height / 2));
	const dx = MARGIN - x0;
	const dy = MARGIN - y0;
	for (const t of topics) {
		t.x += dx;
		t.y += dy;
	}
	return {
		topics,
		links: pairs.map(([from, to, branch]) => ({
			d: linkPath(from, to),
			depth: to.depth,
			branch
		})),
		width: x1 - x0 + 2 * MARGIN,
		height: y1 - y0 + 2 * MARGIN
	};
}

/**
 * Returns where a line leaves or meets a topic: its outer or inner edge, level with its middle, or
 * with its underline when it has no outline. A line from the root leaves from its middle, under it.
 */
function anchor(t: PlacedTopic, edge: 1 | -1) {
	if (!t.depth) return { x: t.x, y: t.y };
	return {
		x: t.x + (edge * t.width) / 2,
		y: t.shape === 'default' ? t.y + t.height / 2 : t.y
	};
}

/** Returns a line from a topic out to one of its own, leaving and arriving level. */
function linkPath(from: PlacedTopic, to: PlacedTopic): string {
	const a = anchor(from, to.side);
	const b = anchor(to, -to.side as 1 | -1);
	const m = (a.x + b.x) / 2;
	return `M${a.x},${a.y} C${m},${a.y} ${m},${b.y} ${b.x},${b.y}`;
}
