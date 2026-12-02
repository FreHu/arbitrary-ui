// Places a sequence diagram: a column per participant, wide enough for the messages and notes
// between them, and a row per step going down. No layout library: the order is the diagram's.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import type { BlockKind, Head, Participant, Sequence } from './sequence';

export interface PlacedParticipant extends Participant {
	x: number;
	width: number;
	height: number;
	text: Measured;
}

export interface PlacedMessage {
	from: number;
	to: number;
	/** Holds where it leaves and arrives: a lifeline, or the edge of an activation on it. */
	x1: number;
	x2: number;
	y: number;
	text: Measured;
	line: 'solid' | 'dotted';
	head: Head;
	both: boolean;
	/** Is true when it goes back to the one it left: a loop out to the right. */
	self: boolean;
	/** Holds its number, when the diagram numbers them. */
	n?: number;
}

export interface PlacedNote {
	x: number;
	y: number;
	width: number;
	height: number;
	text: Measured;
}

export interface PlacedFrame {
	kind: BlockKind;
	x: number;
	y: number;
	width: number;
	height: number;
	label: Measured;
	/** Holds its later parts (`else`), where each starts and what it says. */
	parts: { y: number; label: Measured }[];
}

export interface PlacedActivation {
	/** Holds whose lifeline it's on. */
	who: number;
	x: number;
	y: number;
	height: number;
}

export interface PlacedSequence {
	participants: PlacedParticipant[];
	/** Holds where the participants' boxes stand at the top and again at the bottom. */
	top: number;
	bottom: number;
	messages: PlacedMessage[];
	notes: PlacedNote[];
	frames: PlacedFrame[];
	activations: PlacedActivation[];
	width: number;
	height: number;
}

const PAD_X = 16;
const PAD_Y = 10;
const MARGIN = 10;
/** Sets the room between two participants' boxes, at the least. */
const GAP = 40;
/** Sets room for a message's label clear of the lifelines on each side. */
const LABEL_ROOM = 24;
/** Sets room for an actor's figure above its name. */
const FIGURE = 34;
/** Sets an activation's bar, and how far a nested one sits over. */
const BAR = 10;
/** Sets how far a self message's loop reaches right of its lifeline. */
const LOOP = 30;
const NOTE_PAD = 8;
/** Sets the room between a frame and what it holds, a nested one inside its outer one. */
const FRAME_PAD = 12;
const FRAME_TITLE = 22;

export function placeSequence(
	diagram: Sequence,
	measure: (text: string) => Measured
): PlacedSequence {
	const index = new Map(diagram.participants.map((p, i) => [p.id, i]));
	const at = (id: string) => index.get(id)!;
	const n = diagram.participants.length;

	// Boxes, then the gaps between their centers, widened for what goes between them.
	const texts = diagram.participants.map((p) => measure(p.label));
	const widths = texts.map((t) => Math.max(t.width + 2 * PAD_X, 80));
	const boxHeight =
		Math.max(...texts.map((t) => t.height))
		+ 2 * PAD_Y
		+ (diagram.participants.some((p) => p.kind === 'actor') ? FIGURE : 0);
	const gaps = widths.slice(1).map((w, i) => widths[i] / 2 + w / 2 + GAP);
	let left = 0;
	let right = 0;
	/** Widens the gaps from `a` to `b` together to at least `need`, spreading any shortfall over them. */
	const widen = (a: number, b: number, need: number) => {
		if (a === b) return;
		const have = gaps.slice(a, b).reduce((s, g) => s + g, 0);
		if (have >= need) return;
		for (let i = a; i < b; i++) gaps[i] += (need - have) / (b - a);
	};
	/** Returns the room right of participant `i`: in the gap after it, or past the last. */
	const roomRight = (i: number, need: number) => {
		if (i < n - 1) widen(i, i + 1, need + widths[i + 1] / 2);
		else right = Math.max(right, need);
	};
	const roomLeft = (i: number, need: number) => {
		if (i > 0) widen(i - 1, i, need + widths[i - 1] / 2);
		else left = Math.max(left, need);
	};

	const measured = diagram.steps.map((s) => {
		if ('text' in s) return measure(s.text);
		return 'label' in s ? measure(s.label) : undefined;
	});
	diagram.steps.forEach((s, k) => {
		const t = measured[k]!;
		if (s.type === 'message') {
			const [a, b] = [at(s.from), at(s.to)].sort((x, y) => x - y);
			if (a === b) roomRight(a, LOOP + t.width + 12);
			else widen(a, b, t.width + 2 * LABEL_ROOM);
		} else if (s.type === 'note') {
			const width = t.width + 2 * NOTE_PAD;
			const [a, b] = s.of.map(at).sort((x, y) => x - y);
			if (s.side === 'right') roomRight(a, width + 12);
			else if (s.side === 'left') roomLeft(a, width + 12);
			else if (b !== undefined) widen(a, b, width - 40);
		}
	});

	const xs: number[] = [];
	diagram.participants.forEach((_, i) => {
		xs.push(
			i === 0
				? MARGIN + Math.max(widths[0] / 2, left) + FRAME_PAD
				: xs[i - 1] + gaps[i - 1]
		);
	});

	// The rows, going down.
	const top = MARGIN;
	let y = top + boxHeight + 24;
	const messages: PlacedMessage[] = [];
	const notes: PlacedNote[] = [];
	const frames: PlacedFrame[] = [];
	const activations: PlacedActivation[] = [];
	/** Holds each participant's open activations: where each starts. */
	const active: number[][] = diagram.participants.map(() => []);
	const open: { frame: PlacedFrame; used: Set<number> }[] = [];
	const use = (...who: number[]) => {
		for (const o of open) for (const w of who) o.used.add(w);
	};
	let number = 0;
	/** Holds the row of the message just placed: an activation it starts or ends meets it there. */
	let messageY: number | undefined;
	const bar = (who: number, start: number, end: number, depth: number) =>
		activations.push({
			who,
			x: xs[who] - BAR / 2 + depth * (BAR / 2),
			y: start,
			height: end - start
		});

	diagram.steps.forEach((s, k) => {
		const t = measured[k];
		const after = messageY;
		messageY = undefined;
		switch (s.type) {
			case 'message': {
				const [from, to] = [at(s.from), at(s.to)];
				use(from, to);
				const self = from === to;
				y += t!.height + 6;
				messageY = y;
				messages.push({
					from,
					to,
					x1: xs[from],
					x2: xs[to],
					y,
					text: t!,
					line: s.line,
					head: s.head,
					both: s.both,
					self,
					n: diagram.numbered ? ++number : undefined
				});
				y += self ? 34 : 14;
				break;
			}
			case 'note': {
				const who = s.of.map(at).sort((a, b) => a - b);
				use(...who);
				const width = Math.max(
					t!.width + 2 * NOTE_PAD,
					who.length > 1 ? xs[who[1]] - xs[who[0]] + 40 : 0
				);
				const height = t!.height + 2 * NOTE_PAD;
				const x = {
					right: xs[who[0]] + 12,
					left: xs[who[0]] - 12 - width,
					over: (xs[who[0]] + xs[who.at(-1)!]) / 2 - width / 2
				}[s.side];
				y += 6;
				notes.push({
					x,
					y,
					width,
					height,
					text: t!
				});
				y += height + 10;
				break;
			}
			case 'activate':
				active[at(s.who)].push(after ?? y - 4);
				messageY = after;
				break;
			case 'deactivate': {
				const i = at(s.who);
				const start = active[i].pop();
				if (start !== undefined)
					bar(i, start, after ?? y + 4, active[i].length);
				messageY = after;
				break;
			}
			case 'start': {
				const frame: PlacedFrame = {
					kind: s.kind,
					x: 0,
					y: y + 4,
					width: 0,
					height: 0,
					label: t!,
					parts: []
				};
				open.push({ frame, used: new Set() });
				y += 4 + Math.max(FRAME_TITLE, t!.height + 8);
				break;
			}
			case 'part':
				y += 8;
				open.at(-1)?.frame.parts.push({ y, label: t! });
				y += t!.height + 8;
				break;
			case 'end': {
				const closed = open.pop();
				if (!closed) break;
				y += 8;
				const used = [...closed.used];
				const [a, b] = used.length
					? [Math.min(...used), Math.max(...used)]
					: [0, n - 1];
				// Inset by how deep it sits, so a frame inside another stays inside it.
				const inset = open.length * 6;
				const reach = (i: number) => Math.max(widths[i] / 2, 30);
				Object.assign(closed.frame, {
					x: xs[a] - reach(a) - FRAME_PAD + inset,
					width:
						xs[b] + reach(b) - xs[a] + reach(a) + 2 * FRAME_PAD - 2 * inset,
					height: y - closed.frame.y
				});
				frames.push(closed.frame);
				y += 8;
				break;
			}
		}
	});
	// An activation never ended runs to the bottom.
	active.forEach((starts, i) =>
		starts.forEach((start, depth) => bar(i, start, y, depth))
	);
	// A message leaves and arrives at the edge of the activations open on its lifelines then.
	const edge = (who: number, y: number, side: number) => {
		const depth = activations.filter(
			(a) => a.who === who && a.y <= y + 0.5 && a.y + a.height >= y - 0.5
		).length;
		return depth ? side * (BAR / 2 + (depth - 1) * (BAR / 2)) : 0;
	};
	for (const m of messages) {
		const side = m.self || m.to > m.from ? 1 : -1;
		m.x1 += edge(m.from, m.y, side);
		m.x2 += edge(m.to, m.y, m.self ? side : -side);
	}

	const bottom = y + 16;
	const participants = diagram.participants.map((p, i) => ({
		...p,
		x: xs[i],
		width: widths[i],
		height: boxHeight,
		text: texts[i]
	}));
	const extent = Math.max(
		...participants.map((p) => p.x + p.width / 2),
		...notes.map((m) => m.x + m.width),
		...frames.map((f) => f.x + f.width),
		xs[n - 1] + right
	);
	return {
		participants,
		top,
		bottom,
		messages,
		notes,
		frames,
		activations,
		width: extent + MARGIN + FRAME_PAD,
		height: bottom + boxHeight + MARGIN
	};
}
