// Reads Mermaid's sequence diagrams (```mermaid with `sequenceDiagram`) into participants and the
// messages, notes and blocks between them, in order: the syntax by Mermaid's documentation
// (https://mermaid.js.org/syntax/sequenceDiagram.html). A line it can't read makes the whole
// diagram unread, and the block shows as its code.

import { mermaidText, sourceLines } from './source-lines';

export interface Participant {
	id: string;
	label: string;
	kind: 'participant' | 'actor';
}

/** Says how a message's arrow ends: `->>` an arrowhead, `-x` a cross, `-)` an open head, `->` none. */
export type Head = 'none' | 'arrow' | 'cross' | 'open';

export type BlockKind =
	| 'loop'
	| 'alt'
	| 'opt'
	| 'par'
	| 'critical'
	| 'break'
	| 'rect';

export type Step =
	| {
			type: 'message';
			from: string;
			to: string;
			text: string;
			line: 'solid' | 'dotted';
			head: Head;
			/** Marks `<<->>`: heads at both ends. */
			both: boolean;
	  }
	| {
			type: 'note';
			side: 'left' | 'right' | 'over';
			/** Holds one participant, or two for a note over both. */
			of: string[];
			text: string;
	  }
	| { type: 'activate' | 'deactivate'; who: string }
	| { type: 'start'; kind: BlockKind; label: string }
	/** Starts the next part of the block: `else`, `and`, `option`. */
	| { type: 'part'; label: string }
	| { type: 'end' };

export interface Sequence {
	participants: Participant[];
	steps: Step[];
	/** Marks `autonumber`: each message numbered. */
	numbered: boolean;
}

/** Matches its title and lines that link its participants elsewhere: read and left out. */
const IGNORED = /^(?:title|links?|properties|details)\b/;

/** Lists arrows, longest first: `-->>` before `->>` before `-->` before `->`. */
const ARROWS: [
	arrow: string,
	line: 'solid' | 'dotted',
	head: Head,
	both: boolean
][] = [
	['<<-->>', 'dotted', 'arrow', true],
	['<<->>', 'solid', 'arrow', true],
	['-->>', 'dotted', 'arrow', false],
	['->>', 'solid', 'arrow', false],
	['--x', 'dotted', 'cross', false],
	['-x', 'solid', 'cross', false],
	['--)', 'dotted', 'open', false],
	['-)', 'solid', 'open', false],
	['-->', 'dotted', 'none', false],
	['->', 'solid', 'none', false]
];

/** Matches a word of a participant's id; a hyphen inside it stays, as long as it doesn't start an arrow. */
const PART = '[^\\s:;,+\\-<>()]+(?:-(?![-<>x)])[^\\s:;,+\\-<>()]+)*';
/** Matches a participant's id: anything up to the arrow or the colon, as Mermaid reads it. */
const NAME = `${PART}(?:[ \\t]+${PART})*?`;

const BLOCKS: Record<string, BlockKind> = {
	loop: 'loop',
	alt: 'alt',
	opt: 'opt',
	par: 'par',
	critical: 'critical',
	break: 'break',
	rect: 'rect'
};
/** Maps what opens each block's next part. */
const PARTS: Record<string, BlockKind[]> = {
	else: ['alt'],
	and: ['par'],
	option: ['critical']
};

/** Reads text as Mermaid writes it: `<br>` a line break, `#59;` a code for what its syntax would read. */
const text = (raw: string) => mermaidText(raw, { quotes: false });

/** Returns the diagram `source` holds, or undefined when it isn't a sequence diagram this reads whole. */
export function parseSequence(source: string): Sequence | undefined {
	const lines = sourceLines(source, /^sequenceDiagram\b\s*;?\s*$/)?.lines;
	if (!lines) return undefined;
	const participants = new Map<string, Participant>();
	const steps: Step[] = [];
	/** Holds the open blocks, a `box` among them (drawn as nothing of its own). */
	const open: (BlockKind | 'box')[] = [];
	let numbered = false;
	const meet = (id: string) => {
		if (!participants.has(id))
			participants.set(id, {
				id,
				label: id,
				kind: 'participant'
			});
	};

	for (const line of lines) {
		let m: RegExpExecArray | null;
		if (IGNORED.test(line)) continue;
		if (line === 'autonumber' || line.startsWith('autonumber ')) {
			numbered = true;
			continue;
		}
		if (
			(m = /^(participant|actor)[ \t]+(.+?)(?:[ \t]+as[ \t]+(.+))?$/i.exec(
				line
			))
		) {
			const id = m[2].replace(/@\{.*\}$/, '').trim();
			const known = participants.get(id);
			const p: Participant = {
				id,
				label: text(m[3] ?? known?.label ?? id),
				kind: m[1].toLowerCase() as Participant['kind']
			};
			participants.set(id, p);
			continue;
		}
		if (/^box\b/.test(line)) {
			open.push('box');
			continue;
		}
		if ((m = /^(activate|deactivate)[ \t]+(.+)$/.exec(line))) {
			meet(m[2]);
			steps.push({ type: m[1] as 'activate' | 'deactivate', who: m[2] });
			continue;
		}
		if (
			(m =
				/^note[ \t]+(left of|right of|over)[ \t]+([^:,]+?)(?:[ \t]*,[ \t]*([^:]+?))?[ \t]*:(.*)$/i.exec(
					line
				))
		) {
			const of = [m[2], m[3]].filter((x): x is string => !!x);
			const side = m[1].toLowerCase().split(' ')[0] as
				| 'left'
				| 'right'
				| 'over';
			if (side !== 'over' && of.length > 1) return undefined;
			of.forEach(meet);
			steps.push({
				type: 'note',
				side,
				of,
				text: text(m[4])
			});
			continue;
		}
		if ((m = /^(\w+)\b[ \t]*(.*)$/.exec(line)) && Object.hasOwn(BLOCKS, m[1])) {
			open.push(BLOCKS[m[1]]);
			steps.push({
				type: 'start',
				kind: BLOCKS[m[1]],
				label: text(m[2])
			});
			continue;
		}
		if (m && Object.hasOwn(PARTS, m[1])) {
			if (!PARTS[m[1]].includes(open.at(-1) as BlockKind)) return undefined;
			steps.push({ type: 'part', label: text(m[2]) });
			continue;
		}
		if (line === 'end') {
			const closed = open.pop();
			if (!closed) return undefined;
			if (closed !== 'box') steps.push({ type: 'end' });
			continue;
		}
		const message = readMessage(line);
		if (!message) return undefined;
		meet(message.from);
		meet(message.to);
		steps.push(message.step);
		if (message.activate) steps.push({ type: 'activate', who: message.to });
		if (message.deactivate)
			steps.push({ type: 'deactivate', who: message.from });
	}
	if (open.length || !participants.size) return undefined;
	return {
		participants: [...participants.values()],
		steps,
		numbered
	};
}

/**
 * Matches a message's line. The arrows are tried longest first, so `-->>-` is `-->>` then a `-` ending
 * an activation, and `-x` a cross rather than a dash before a name.
 */
const MESSAGE = new RegExp(
	`^(${NAME})[ \\t]*(${ARROWS.map(([a]) => a.replace(/[)]/g, '\\)')).join('|')})[ \\t]*([+-]?)[ \\t]*(${NAME})[ \\t]*:(.*)$`
);

/** Reads `A->>+B: text`: who, to whom, the arrow, and whether it starts or ends an activation. */
function readMessage(line: string) {
	const m = MESSAGE.exec(line);
	if (!m) return undefined;
	const arrow = ARROWS.find(([a]) => a === m[2]);
	if (!arrow) return undefined;
	const [, line_, head, both] = arrow;
	return {
		from: m[1],
		to: m[4],
		activate: m[3] === '+',
		deactivate: m[3] === '-',
		step: {
			type: 'message' as const,
			from: m[1],
			to: m[4],
			text: text(m[5]),
			line: line_,
			head,
			both
		}
	};
}
