// Places a git graph: a lane per branch, a step along it per commit in the order written, as Mermaid
// does. No layout library: the order is the graph's. Left to right, each commit's id sits under its
// dot and its tags above; top to bottom (and bottom to top), its id and then its tags left of the
// dot. Branches leave down or right, so the text sits on the side they don't cross.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import type { CommitType, GitGraph } from './gitgraph';

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface PlacedLane {
	name: Measured;
	/** Holds the box its name is drawn in, at the lane's start. */
	box: Box;
	/** Holds the lane's line, from its name to the graph's end. */
	line: { x1: number; y1: number; x2: number; y2: number };
}

export interface PlacedCommit {
	x: number;
	y: number;
	lane: number;
	type: CommitType;
	merge: boolean;
	cherryPick: boolean;
	/** Holds its written id, centered on `x`, `y`. */
	id?: Measured & { x: number; y: number };
	tags: (Box & { text: Measured })[];
}

export interface PlacedGitGraph {
	lanes: PlacedLane[];
	commits: PlacedCommit[];
	/** Lists the lines from each commit to those after it, each in its lane's color. */
	edges: { d: string; lane: number }[];
	width: number;
	height: number;
}

/** Sets a commit dot's radius. */
export const DOT = 9;
const MARGIN = 10;
/** Sets the room between two commits, at the least. */
const STEP = 44;
/** Sets the room between two lanes, at the least. */
const LANE = 44;
const GAP = 8;
const PAD_X = 10;
const PAD_Y = 5;
/** Sets the radius of a line's bend between two lanes. */
const BEND = 12;

/** Places `graph`, measuring its text with `measure`. */
export function placeGitGraph(
	graph: GitGraph,
	measure: (text: string) => Measured
): PlacedGitGraph {
	const names = graph.branches.map(measure);
	const nameBoxes = names.map((n) => ({
		width: n.width + 2 * PAD_X,
		height: n.height + 2 * PAD_Y
	}));
	const ids = graph.commits.map((c) =>
		c.id === undefined ? undefined : measure(c.id)
	);
	const tags = graph.commits.map((c) =>
		c.tags.map((t) => {
			const text = measure(t);
			return {
				text,
				width: text.width + 2 * PAD_X,
				height: text.height + 2 * PAD_Y
			};
		})
	);
	/** Returns how far a commit's tags reach stacked, and their widest. */
	const stack = (i: number) => ({
		height: tags[i].reduce((h, t) => h + t.height + 2, 0),
		width: Math.max(0, ...tags[i].map((t) => t.width))
	});
	/** Returns the room a commit's id takes beside its dot, top to bottom: none without one. */
	const idRoom = (i: number) => (ids[i] ? GAP + ids[i].width : 0);
	const onLane = (lane: number) =>
		graph.commits.flatMap((c, i) => (c.lane === lane ? [i] : []));

	const across: number[] = [];
	const along: number[] = [];
	let width: number;
	let height: number;
	const lanes: PlacedLane[] = [];
	const vertical = graph.direction !== 'LR';

	if (!vertical) {
		// Lanes are rows: each tall enough for its tags above the dots and its ids under them.
		const nameWidth = Math.max(0, ...nameBoxes.map((b) => b.width));
		let y = MARGIN;
		graph.branches.forEach((_, lane) => {
			const commits = onLane(lane);
			const above = Math.max(
				DOT,
				nameBoxes[lane].height / 2,
				...commits.map((i) =>
					tags[i].length ? DOT + GAP + stack(i).height : 0
				)
			);
			const below = Math.max(
				DOT,
				nameBoxes[lane].height / 2,
				...commits.map((i) => DOT + GAP / 2 + (ids[i]?.height ?? 0))
			);
			across[lane] = y + above;
			y += above + below + (LANE - 2 * DOT);
		});
		height = y - (LANE - 2 * DOT) + MARGIN;
		// Each commit a step to the right, wide enough for its id and tags.
		const room = graph.commits.map((_, i) =>
			Math.max(STEP, (ids[i]?.width ?? 0) + GAP, stack(i).width + GAP)
		);
		let x = MARGIN + nameWidth + 2 * GAP;
		room.forEach((r, i) => {
			along[i] = x + r / 2;
			x += r;
		});
		width = x + MARGIN;
		graph.branches.forEach((_, lane) => {
			const b = nameBoxes[lane];
			const y = across[lane];
			lanes.push({
				name: names[lane],
				box: { x: MARGIN + nameWidth - b.width, y: y - b.height / 2, ...b },
				line: { x1: MARGIN + nameWidth, y1: y, x2: width - MARGIN, y2: y }
			});
		});
	} else {
		// Lanes are columns: each wide enough for its ids and tags left of the dots, where no branch
		// leaves (branches lie to the right).
		const nameHeight = Math.max(0, ...nameBoxes.map((b) => b.height));
		let x = MARGIN;
		graph.branches.forEach((_, lane) => {
			const commits = onLane(lane);
			const left = Math.max(
				DOT,
				nameBoxes[lane].width / 2,
				...commits.map(
					(i) => DOT + idRoom(i) + (tags[i].length ? GAP + stack(i).width : 0)
				)
			);
			const right = Math.max(DOT, nameBoxes[lane].width / 2);
			across[lane] = x + left;
			x += left + right + (LANE - 2 * DOT);
		});
		width = x - (LANE - 2 * DOT) + MARGIN;
		const room = graph.commits.map((_, i) =>
			Math.max(STEP, (ids[i]?.height ?? 0) + GAP, stack(i).height + GAP)
		);
		let y = MARGIN + nameHeight + 2 * GAP;
		room.forEach((r, i) => {
			along[i] = y + r / 2;
			y += r;
		});
		height = y + MARGIN;
		graph.branches.forEach((_, lane) => {
			const b = nameBoxes[lane];
			const x = across[lane];
			lanes.push({
				name: names[lane],
				box: { x: x - b.width / 2, y: MARGIN + nameHeight - b.height, ...b },
				line: { x1: x, y1: MARGIN + nameHeight, x2: x, y2: height - MARGIN }
			});
		});
	}

	/** Flips a height for a graph read bottom to top: its names at the bottom, time running up. */
	const flip = (y: number) => (graph.direction === 'BT' ? height - y : y);
	if (graph.direction === 'BT')
		for (const l of lanes) {
			l.box.y = flip(l.box.y + l.box.height);
			l.line.y1 = flip(l.line.y1);
			l.line.y2 = flip(l.line.y2);
		}

	const commits: PlacedCommit[] = graph.commits.map((c, i) => {
		const x = vertical ? across[c.lane] : along[i];
		const y = vertical ? flip(along[i]) : across[c.lane];
		const id = ids[i];
		let reach = DOT + GAP;
		const s = stack(i);
		return {
			x,
			y,
			lane: c.lane,
			type: c.type,
			merge: c.merge,
			cherryPick: c.cherryPick !== undefined,
			id: id && {
				...id,
				...(vertical
					? { x: x - DOT - GAP - id.width / 2, y }
					: { x, y: y + DOT + GAP / 2 + id.height / 2 })
			},
			tags: tags[i].map((t) => {
				let box: Box;
				if (vertical) {
					// Stacked, the stack centered on the dot.
					const top = y - s.height / 2 + (reach - DOT - GAP);
					box = {
						x: x - DOT - idRoom(i) - GAP - t.width,
						y: top,
						width: t.width,
						height: t.height
					};
				} else
					box = {
						x: x - t.width / 2,
						y: y - reach - t.height,
						width: t.width,
						height: t.height
					};
				reach += t.height + 2;
				return { ...box, text: t.text };
			})
		};
	});

	const edges = graph.commits.flatMap((c, i) =>
		c.parents.map((p, k) => {
			const from = commits[p];
			const to = commits[i];
			// A merge's line from the branch it takes in bends at the merge, in that branch's color;
			// a branch's first commit's line bends where it leaves, in the new branch's color.
			const atEnd = k > 0;
			return {
				d: edgePath(from, to, atEnd, vertical),
				lane: atEnd ? from.lane : to.lane
			};
		})
	);

	return { lanes, commits, edges, width, height };
}

/** Returns a line between two commits: straight on one lane, or bending once between two. */
function edgePath(
	from: { x: number; y: number },
	to: { x: number; y: number },
	atEnd: boolean,
	vertical: boolean
): string {
	// Works in steps along time (`a`) and across lanes (`c`), then turns them into x and y.
	const a1 = vertical ? from.y : from.x;
	const c1 = vertical ? from.x : from.y;
	const a2 = vertical ? to.y : to.x;
	const c2 = vertical ? to.x : to.y;
	const pt = (a: number, c: number) => (vertical ? `${c},${a}` : `${a},${c}`);
	if (c1 === c2) return `M${pt(a1, c1)} L${pt(a2, c2)}`;
	const sa = Math.sign(a2 - a1);
	const sc = Math.sign(c2 - c1);
	const r = Math.min(BEND, Math.abs(a2 - a1), Math.abs(c2 - c1));
	if (atEnd)
		return `M${pt(a1, c1)} L${pt(a2 - sa * r, c1)} Q${pt(a2, c1)} ${pt(a2, c1 + sc * r)} L${pt(a2, c2)}`;
	return `M${pt(a1, c1)} L${pt(a1, c2 - sc * r)} Q${pt(a1, c2)} ${pt(a1 + sa * r, c2)} L${pt(a2, c2)}`;
}
