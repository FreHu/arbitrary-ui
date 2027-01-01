// Reads Mermaid's flowcharts (```mermaid with `flowchart` or `graph`) into nodes, edges and
// subgraphs: the syntax people and LLMs write, by Mermaid's documentation
// (https://mermaid.js.org/syntax/flowchart.html). A line it can't read makes the whole chart
// unread: the block then shows as its code, which is better than a drawing that's wrong.
import { mermaidText, statementsOf } from './source-lines';
import { own } from '@arbitrary-ui/core/infer/record';

export type Direction = 'TB' | 'BT' | 'LR' | 'RL';

export type Shape =
	| 'rect'
	| 'round'
	| 'stadium'
	| 'subroutine'
	| 'cylinder'
	| 'circle'
	| 'double-circle'
	| 'asymmetric'
	| 'rhombus'
	| 'hexagon'
	| 'parallelogram'
	| 'parallelogram-alt'
	| 'trapezoid'
	| 'trapezoid-alt'
	// Marks a state diagram's (states.ts) shapes: its start dot, end bullseye, fork or join bar, and a note.
	| 'start'
	| 'end'
	| 'fork'
	| 'note';

export interface FlowNode {
	id: string;
	/** Holds its text, lines split where the source breaks them (`<br>`). */
	label: string;
	shape: Shape;
	/** Names the subgraph it's in. */
	parent?: string;
}

/** Says how an edge ends: `-->` an arrow, `--o` a circle, `--x` a cross, `---` nothing. */
export type EdgeEnd = 'none' | 'arrow' | 'circle' | 'cross';

export interface FlowEdge {
	from: string;
	to: string;
	label?: string;
	line: 'solid' | 'dotted' | 'thick' | 'invisible';
	start: EdgeEnd;
	end: EdgeEnd;
	/** Holds the ranks it spans at least: `-->` 1, `--->` 2. */
	length: number;
}

export interface FlowCluster {
	id: string;
	title: string;
	parent?: string;
}

export interface Flowchart {
	direction: Direction;
	nodes: FlowNode[];
	edges: FlowEdge[];
	clusters: FlowCluster[];
}

const HEADER =
	/^(?:flowchart|graph)(?:[ \t]+(TB|TD|BT|RL|LR))?[ \t]*;?[ \t]*$/i;

/** Matches lines that style or link what's drawn: read and left out. */
const IGNORED = /^(?:classDef|class|style|linkStyle|click|direction)\b/;

/** Returns the chart `text` holds, or undefined when it isn't a flowchart this reads whole. */
export function parseFlowchart(text: string): Flowchart | undefined {
	const lines = statements(text);
	const header = HEADER.exec(lines.shift() ?? '');
	if (!header) return undefined;
	const chart = new Builder(
		(header[1]?.toUpperCase().replace('TD', 'TB') ?? 'TB') as Direction
	);
	for (const line of lines) if (!chart.statement(line)) return undefined;
	return chart.done();
}

/** Splits the text into statements: one a line, or several split by `;`, comments and blank lines left out. */
function statements(text: string): string[] {
	return joinOpenLabels(
		text
			.replace(/\r\n?/g, '\n')
			.split('\n')
			.map((l) => l.trim())
			.filter((l) => l && !l.startsWith('%%'))
	)
		.flatMap(statementsOf)
		.filter((s) => !s.startsWith('%%'));
}

/**
 * Joins a line whose label is still open (a quote, or a `[`, `(` or `{` not yet closed) with the
 * lines after it, each break kept in the label, as Mermaid reads a label written over lines.
 */
function joinOpenLabels(lines: string[]): string[] {
	const out: string[] = [];
	let open: string | undefined;
	for (const line of lines) {
		open = open === undefined ? line : `${open}\n${line}`;
		if (!opensLabel(open)) {
			out.push(open);
			open = undefined;
		}
	}
	// A label never closed stays as written, line by line: the reader then shows the code.
	if (open !== undefined) out.push(...open.split('\n'));
	return out;
}

/** Tells whether a statement leaves a quote or a bracket open at its end. */
function opensLabel(s: string): boolean {
	let quoted = false;
	let depth = 0;
	for (const c of s) {
		if (c === '"') quoted = !quoted;
		else if (quoted) continue;
		else if (c === '[' || c === '(' || c === '{') depth++;
		else if (c === ']' || c === ')' || c === '}') depth--;
	}
	return quoted || depth > 0;
}

/**
 * Matches an id: letters and digits in any script, `_`, `/`, `::` between names (`JE::WorldMap`, as
 * generated dependency graphs write), and `-` or `.` that don't start an edge.
 */
const ID =
	/^[\p{L}\p{N}_](?:[\p{L}\p{N}_/]|-(?![-.>])|\.(?![-.])|::(?=[\p{L}\p{N}_]))*/u;

/** Lists a shape's brackets, longest first so `((` isn't read as `(`. */
const SHAPES: [open: string, close: string, shape: Shape][] = [
	['(((', ')))', 'double-circle'],
	['([', '])', 'stadium'],
	['((', '))', 'circle'],
	['[[', ']]', 'subroutine'],
	['[(', ')]', 'cylinder'],
	['{{', '}}', 'hexagon'],
	['[/', '/]', 'parallelogram'],
	['[/', '\\]', 'trapezoid'],
	['[\\', '\\]', 'parallelogram-alt'],
	['[\\', '/]', 'trapezoid-alt'],
	['(', ')', 'round'],
	['[', ']', 'rect'],
	['{', '}', 'rhombus'],
	['>', ']', 'asymmetric']
];

/**
 * Returns the shape `s` opens with `open`, closed by whichever of that opening's closings comes first:
 * `[/Trap\]` is a trapezoid, though a `/]` comes later in the line.
 */
function closedShape(
	s: string,
	open: string
): { shape: Shape; text: string; size: number } | undefined {
	const inner = s.slice(open.length);
	const quoted = inner.startsWith('"')
		? /^"[^"]*"/.exec(inner)?.[0]
		: undefined;
	let best: { shape: Shape; text: string; size: number } | undefined;
	for (const [o, close, shape] of SHAPES) {
		if (o !== open) continue;
		const at = quoted !== undefined ? quoted.length : inner.indexOf(close);
		if (at < 0 || !inner.startsWith(close, at)) continue;
		if (best && best.text.length <= at) continue;
		best = {
			shape,
			text: inner.slice(0, at),
			size: open.length + at + close.length
		};
	}
	return best;
}

/** Maps the `@{ shape: … }` names to the shape they're drawn as; any other is a rectangle. */
const NAMED_SHAPES: Record<string, Shape> = {
	rect: 'rect',
	rounded: 'round',
	stadium: 'stadium',
	pill: 'stadium',
	terminal: 'stadium',
	subproc: 'subroutine',
	subroutine: 'subroutine',
	'fr-rect': 'subroutine',
	cyl: 'cylinder',
	cylinder: 'cylinder',
	database: 'cylinder',
	db: 'cylinder',
	circle: 'circle',
	circ: 'circle',
	'dbl-circ': 'double-circle',
	'double-circle': 'double-circle',
	diam: 'rhombus',
	diamond: 'rhombus',
	decision: 'rhombus',
	question: 'rhombus',
	hex: 'hexagon',
	hexagon: 'hexagon',
	prepare: 'hexagon',
	'lean-r': 'parallelogram',
	'in-out': 'parallelogram',
	'lean-l': 'parallelogram-alt',
	'out-in': 'parallelogram-alt',
	'trap-b': 'trapezoid',
	priority: 'trapezoid',
	'trap-t': 'trapezoid-alt',
	'manual-op': 'trapezoid-alt',
	odd: 'asymmetric'
};

const MARKER: Record<string, EdgeEnd> = {
	'>': 'arrow',
	'<': 'arrow',
	o: 'circle',
	x: 'cross'
};

interface Edge {
	line: FlowEdge['line'];
	start: EdgeEnd;
	end: EdgeEnd;
	length: number;
	label?: string;
	/** Counts the characters it took. */
	size: number;
}

/** Reads an edge at the start of `s`: `-->`, `-.->`, `==>`, `~~~`, with markers, labels inside or after. */
function readEdge(s: string): Edge | undefined {
	const edge = plainEdge(s) ?? labeledEdge(s);
	// A start marker is one only where an end marker matches it (`<-->`, `o--o`): else `o` is a node.
	if (!edge || (edge.start !== 'none' && edge.end === 'none')) return undefined;
	// `-->|text|`
	const piped = /^[ \t]*\|([^|]*)\|/.exec(s.slice(edge.size));
	if (piped) {
		edge.label = piped[1];
		edge.size += piped[0].length;
	}
	return { ...edge, length: Math.max(1, edge.length) };
}

const marker = (m: string | undefined): EdgeEnd => (m ? MARKER[m] : 'none');

/** Reads `-->`, `---`, `-.->`, `==>`, `~~~`; `--` and `==` alone open a label instead. */
function plainEdge(s: string): Edge | undefined {
	let m: RegExpExecArray | null;
	if ((m = /^~{3,}/.exec(s)))
		return {
			line: 'invisible',
			start: 'none',
			end: 'none',
			length: m[0].length - 2,
			size: m[0].length
		};
	if ((m = /^([<ox])?-(\.+)-([>ox])?/.exec(s)))
		return {
			line: 'dotted',
			start: marker(m[1]),
			end: marker(m[3]),
			length: m[2].length,
			size: m[0].length
		};
	if (
		(m = /^([<ox])?(-{2,}|={2,})([>ox])?/.exec(s))
		&& (m[3] || m[2].length >= 3)
	)
		return {
			line: m[2][0] === '=' ? 'thick' : 'solid',
			start: marker(m[1]),
			end: marker(m[3]),
			length: m[2].length - (m[3] ? 1 : 2),
			size: m[0].length
		};
	return undefined;
}

/** Reads an edge with its label inside: `-- text -->`, `-. text .->`, `== text ==>`. */
function labeledEdge(s: string): Edge | undefined {
	const m =
		/^([<ox])?(--|-\.|==)[ \t]*([^\s\-=.>][^]*?)[ \t]*(?:(-{2,})|\.(-+)|(={2,}))([>ox])?(?=[\s\p{L}\p{N}_"&]|$)/u.exec(
			s
		);
	if (!m) return undefined;
	const [, start, open, label, dashes, dots, equals, end] = m;
	// Each opening closes in kind: `--` with dashes, `-.` with `.-`, `==` with equals.
	const { line, closing } = {
		'--': { line: 'solid' as const, closing: dashes },
		'-.': { line: 'dotted' as const, closing: dots },
		'==': { line: 'thick' as const, closing: equals }
	}[open as '--' | '-.' | '=='];
	if (!closing) return undefined;
	if (line !== 'dotted' && !end && closing.length < 3) return undefined;
	return {
		line,
		start: marker(start),
		end: marker(end),
		length: line === 'dotted' ? closing.length : closing.length - 1,
		label,
		size: m[0].length
	};
}

/** Reads a label as written, HTML tags and icons left out. */
const labelText = (raw: string) =>
	mermaidText(raw, { tags: true, icons: true });

class Builder {
	private nodes = new Map<string, FlowNode>();
	private edges: FlowEdge[] = [];
	private clusters: FlowCluster[] = [];
	private open: string[] = [];
	private direction: Direction;

	constructor(direction: Direction) {
		this.direction = direction;
	}

	statement(line: string): boolean {
		if (IGNORED.test(line)) return true;
		if (line === 'end') return this.open.pop() !== undefined;
		const sub = /^subgraph(?:[ \t]+(.*))?$/.exec(line);
		if (sub) return this.subgraph(sub[1]?.trim() ?? '');
		return this.chain(line);
	}

	private subgraph(rest: string): boolean {
		let id: string;
		let title: string;
		const titled = /^([^\s[]+)[ \t]*\[(.*)\]$/.exec(rest);
		if (titled) [id, title] = [titled[1], labelText(titled[2])];
		else {
			title = labelText(rest);
			id = title || `subgraph-${this.clusters.length + 1}`;
		}
		if (this.clusters.some((c) => c.id === id)) return false;
		// An id an edge named first, as a bare node, becomes this subgraph, as in Mermaid. One with a
		// shape or text of its own is a node, and a subgraph can't take its id.
		const known = this.nodes.get(id);
		if (known && (known.label !== id || known.shape !== 'rect')) return false;
		this.nodes.delete(id);
		this.clusters.push({
			id,
			title,
			parent: this.open.at(-1)
		});
		this.open.push(id);
		return true;
	}

	/** Reads `A & B --> C -.-> D`: groups of nodes joined by edges, each group to the next. */
	private chain(line: string): boolean {
		let rest = line;
		let previous: string[] | undefined;
		let edge: Edge | undefined;
		for (;;) {
			const group: string[] = [];
			for (;;) {
				const node = this.node(rest);
				if (!node) return false;
				group.push(node.id);
				rest = rest.slice(node.size).trimStart();
				if (!rest.startsWith('&')) break;
				rest = rest.slice(1).trimStart();
			}
			if (previous && edge)
				for (const from of previous)
					for (const to of group) this.edge(from, to, edge);
			if (!rest) return true;
			// An edge's own id: `e1@-->`.
			rest = rest.replace(/^[\p{L}\p{N}_]+@(?=[-=~<ox])/u, '');
			edge = readEdge(rest);
			if (!edge) return false;
			rest = rest.slice(edge.size).trimStart();
			previous = group;
		}
	}

	/** Reads a node at the start of `s`: its id, a shape and text, a `:::class`; declared the first time. */
	private node(s: string): { id: string; size: number } | undefined {
		const id = ID.exec(s)?.[0];
		if (!id) return undefined;
		if (this.clusters.some((c) => c.id === id)) {
			// A subgraph as an edge's end, with its own `@{ … }` or `:::class` read and left out: it
			// adds no node, and done() takes the edge to a node inside the frame.
			const rest = /^(?:@\{[^}]*\}|:::\w+(?:-(?![-.=>])\w+)*)?/.exec(
				s.slice(id.length)
			)![0];
			return { id, size: id.length + rest.length };
		}
		let size = id.length;
		let label: string | undefined;
		let shape: Shape | undefined;
		const after = s.slice(size);
		const named = /^@\{([^}]*)\}/.exec(after);
		if (named) {
			const fields = Object.fromEntries(
				[...named[1].matchAll(/([\w-]+)\s*:\s*("[^"]*"|[^,]*)/g)].map((f) => [
					f[1],
					f[2].trim()
				])
			);
			shape =
				own(NAMED_SHAPES, fields.shape?.replace(/"/g, '') ?? 'rect') ?? 'rect';
			if (fields.label !== undefined) label = labelText(fields.label);
			size += named[0].length;
		} else
			for (const [open] of SHAPES) {
				if (!after.startsWith(open)) continue;
				const found = closedShape(after, open);
				if (!found) continue;
				label = labelText(found.text);
				shape = found.shape;
				size += found.size;
				break;
			}
		// A class name may hold a hyphen, but not the `--` of an edge written right after it.
		const cls = /^:::\w+(?:-(?![-.=>])\w+)*/.exec(s.slice(size));
		if (cls) size += cls[0].length;
		const known = this.nodes.get(id);
		if (!known)
			this.nodes.set(id, {
				id,
				label: label ?? id,
				shape: shape ?? 'rect',
				parent: this.open.at(-1)
			});
		else if (shape) Object.assign(known, { label: label ?? id, shape });
		return { id, size };
	}

	private edge(from: string, to: string, e: Edge) {
		this.edges.push({
			from,
			to,
			line: e.line,
			start: e.start,
			end: e.end,
			length: e.length,
			...(e.label !== undefined && labelText(e.label)
				? { label: labelText(e.label) }
				: {})
		});
	}

	done(): Flowchart | undefined {
		if (this.open.length || !this.nodes.size) return undefined;
		const nodes = [...this.nodes.values()];
		const parentOf = new Map(this.clusters.map((c) => [c.id, c.parent]));
		/** Tells whether `frame` holds the node, nested frames between them or not. */
		const inside = (n: FlowNode, frame: string) => {
			for (let p = n.parent; p !== undefined; p = parentOf.get(p))
				if (p === frame) return true;
			return false;
		};
		/**
		 * Finds the node an edge to (`in`) or from (`out`) `id` meets: the node itself, or the first or
		 * last node written inside the subgraph, nested frames included, as a state diagram's composite
		 * states do.
		 */
		const end = (id: string, side: 'in' | 'out'): string | undefined => {
			if (this.nodes.has(id)) return id;
			const held = nodes.filter((n) => inside(n, id));
			return (side === 'in' ? held[0] : held.at(-1))?.id;
		};
		const edges: FlowEdge[] = [];
		for (const e of this.edges) {
			const from = end(e.from, 'out');
			const to = end(e.to, 'in');
			if (!from || !to) return undefined;
			edges.push({ ...e, from, to });
		}
		return {
			direction: this.direction,
			nodes,
			edges,
			clusters: this.clusters
		};
	}
}
