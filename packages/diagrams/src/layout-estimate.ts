// Guesses, before dagre runs, what laying out a graph costs and how big the drawing will be: the
// first decides whether it runs on the page or in a worker, the second sizes the frame shown
// meanwhile, so the page doesn't jump when the drawing arrives.
import type { LayoutRequest } from './dagre-run';

/**
 * Sets the cost up to which dagre runs on the page, in units of layoutCost: about 8 ms on a fast
 * laptop, 30 ms on a CPU four times slower. A plain flowchart of about 50 steps, one with subgraphs
 * of about 20. A worker's drawing comes a frame later at the least, a placeholder shown first: below
 * this, that costs more than it saves.
 */
export const SYNC_UP_TO = 110;

/**
 * Returns what laying out `r` costs, about 0.075 ms each on a fast laptop: a node or edge counts 1,
 * 2.5 in a graph with subgraphs, which dagre lays out in more passes (layout.bench.ts).
 */
export function layoutCost(r: LayoutRequest): number {
	return (r.nodes.length + r.edges.length) * (r.clusters.length ? 2.5 : 1);
}

/**
 * Returns about how big dagre will draw `r`: each node ranked by its longest way from a start,
 * lines back left out, the ranks stacked along the direction, each rank's nodes side by side.
 */
export function estimateSize(r: LayoutRequest): {
	width: number;
	height: number;
} {
	const across = r.graph.rankdir === 'LR' || r.graph.rankdir === 'RL';
	const rank = ranks(r);
	/** Holds, per rank, the room its nodes take side by side and the most one takes along. */
	const levels = new Map<number, { side: number; along: number }>();
	const place = (at: number, side: number, along: number, gap: number) => {
		const l = levels.get(at) ?? { side: -gap, along: 0 };
		l.side += side + gap;
		l.along = Math.max(l.along, along);
		levels.set(at, l);
	};
	r.nodes.forEach((n, i) => {
		const [side, along] = across ? [n.height, n.width] : [n.width, n.height];
		place(rank[i], side, along, r.graph.nodesep);
	});
	// A line across ranks takes room in each rank it passes, its label in the middle one.
	const index = new Map(r.nodes.map((n, i) => [n.id, i]));
	for (const e of r.edges) {
		const [a, b] = [rank[index.get(e.from)!], rank[index.get(e.to)!]].sort(
			(x, y) => x - y
		);
		const middle = Math.floor((a + b) / 2);
		const label = across ? e.height : e.width;
		for (let k = a + 1; k < b; k++)
			place(k, k === middle ? label : 0, 0, r.graph.edgesep);
	}
	let side = Math.max(0, clustersSide(r, rank, across));
	let along = 0;
	for (const l of levels.values()) {
		side = Math.max(side, l.side);
		along += l.along;
	}
	along += Math.max(0, levels.size - 1) * r.graph.ranksep;
	side += 2 * r.graph.marginx;
	along += 2 * r.graph.marginy;
	return across
		? { width: along, height: side }
		: { width: side, height: along };
}

/** Sets the room a subgraph's border takes on each side of what it holds. */
const CLUSTER_PAD = 20;

/** Returns the room the outermost subgraphs take side by side. */
function clustersSide(r: LayoutRequest, rank: number[], across: boolean) {
	if (!r.clusters.length) return 0;
	const parent = new Map(r.clusters.map((c) => [c.id, c.parent]));
	const outermost = (id: string) => {
		let at = id;
		for (let up = parent.get(at); up !== undefined; up = parent.get(at))
			at = up;
		return at;
	};
	/** Holds, per outermost subgraph and rank, the room its nodes take side by side. */
	const rooms = new Map<string, Map<number, number>>();
	r.nodes.forEach((n, i) => {
		if (n.parent === undefined) return;
		const top = outermost(n.parent);
		const byRank = rooms.get(top) ?? new Map<number, number>();
		const room = byRank.get(rank[i]);
		byRank.set(
			rank[i],
			(room === undefined ? 0 : room + r.graph.nodesep)
				+ (across ? n.height : n.width)
		);
		rooms.set(top, byRank);
	});
	const roomOf = (byRank: Map<number, number>) =>
		Math.max(...byRank.values()) + 2 * CLUSTER_PAD;
	// A line back from one subgraph into an earlier one: in the big diagrams measured, dagre set
	// them all side by side, each a step further across (diagonally). Not always: a guess.
	const index = new Map(r.nodes.map((n, i) => [n.id, i]));
	const topOf = (i: number) => {
		const p = r.nodes[i].parent;
		return p === undefined ? undefined : outermost(p);
	};
	const diagonal = r.edges.some((e) => {
		const [from, to] = [index.get(e.from), index.get(e.to)];
		return (
			from !== undefined
			&& to !== undefined
			&& rank[to] <= rank[from]
			&& topOf(from) !== topOf(to)
		);
	});
	if (diagonal)
		return [...rooms.values()].reduce(
			(side, byRank, k) => side + roomOf(byRank) + (k ? r.graph.nodesep : 0),
			0
		);
	// Otherwise each takes its widest rank's room in every rank from its first to its last.
	const at = new Map<number, number>();
	for (const byRank of rooms.values()) {
		const ranksIn = [...byRank.keys()];
		for (let k = Math.min(...ranksIn); k <= Math.max(...ranksIn); k++)
			at.set(
				k,
				(at.has(k) ? at.get(k)! + r.graph.nodesep : 0) + roomOf(byRank)
			);
	}
	return Math.max(0, ...at.values());
}

/** Ranks each node by the longest way to it from a node nothing leads to, a line back left out. */
function ranks(r: LayoutRequest): number[] {
	const index = new Map(r.nodes.map((n, i) => [n.id, i]));
	const out: { to: number; minlen: number }[][] = r.nodes.map(() => []);
	for (const e of r.edges) {
		const from = index.get(e.from);
		const to = index.get(e.to);
		if (from !== undefined && to !== undefined && from !== to)
			out[from].push({ to, minlen: e.minlen || 1 });
	}
	// Depth first, without recursion: a long chain would run out of stack. A line to a node still
	// on the way is a line back.
	const state = new Uint8Array(r.nodes.length); // 0 unseen, 1 on the way, 2 done
	const order: number[] = [];
	const back = new Set<string>();
	for (let start = 0; start < r.nodes.length; start++) {
		if (state[start]) continue;
		const stack: [node: number, next: number][] = [[start, 0]];
		state[start] = 1;
		while (stack.length) {
			const top = stack[stack.length - 1];
			const [v, k] = top;
			if (k < out[v].length) {
				top[1]++;
				const w = out[v][k].to;
				if (state[w] === 1) back.add(`${v} ${k}`);
				else if (!state[w]) {
					state[w] = 1;
					stack.push([w, 0]);
				}
			} else {
				state[v] = 2;
				order.push(v);
				stack.pop();
			}
		}
	}
	const rank = new Array<number>(r.nodes.length).fill(0);
	for (let i = order.length - 1; i >= 0; i--) {
		const v = order[i];
		out[v].forEach(({ to, minlen }, k) => {
			if (!back.has(`${v} ${k}`))
				rank[to] = Math.max(rank[to], rank[v] + minlen);
		});
	}
	return rank;
}
