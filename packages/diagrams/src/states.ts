// Reads Mermaid's state diagrams (```mermaid with `stateDiagram-v2` or `stateDiagram`) into the
// same nodes, edges and subgraphs a flowchart has, so dagre places them and the same drawing
// draws them: by Mermaid's documentation (https://mermaid.js.org/syntax/stateDiagram.html).
// A line it can't read makes the whole diagram unread, and the block shows as its code.
import { lineBreaks, sourceLines } from './source-lines';
import type {
	Direction,
	FlowCluster,
	FlowEdge,
	FlowNode,
	Flowchart
} from './flowchart';

const HEADER = /^stateDiagram(?:-v2)?\s*$/;

/** Matches lines that style it or say how big to draw it: read and left out. */
const IGNORED =
	/^(?:classDef|class|style|scale|hide empty description|accTitle|accDescr)\b/;

/** Matches a state's id: letters, digits, `_`, `-` and `.`, a `:::class` after it left out. */
const ID = '(?:\\[\\*\\]|[\\p{L}\\p{N}_.-]+)(?::::[\\w-]+)?';

const TRANSITION = new RegExp(
	`^(${ID})\\s*-->\\s*(${ID})\\s*(?::\\s*(.*))?$`,
	'u'
);

/** Reads Mermaid's text: `<br>` a line break, `\n` too in a description. */
const text = (raw: string) =>
	lineBreaks(raw.trim().replace(/^"|"$/g, '')).replace(/\\n/gi, '\n');

/** Returns the diagram `source` holds, as a flowchart to draw, or undefined when this can't read it whole. */
export function parseStates(source: string): Flowchart | undefined {
	const lines = sourceLines(source, HEADER)?.lines;
	if (!lines) return undefined;

	let direction: Direction = 'TB';
	const nodes = new Map<string, FlowNode>();
	const clusters = new Map<string, FlowCluster>();
	const transitions: {
		from: string;
		to: string;
		scope?: string;
		label?: string;
	}[] = [];
	const notes: { of: string; text: string }[] = [];
	const descriptions = new Map<string, string[]>();
	/** Holds the composite states open around the line being read. */
	const open: string[] = [];
	const scope = () => open.at(-1);
	const state = (raw: string) => {
		const id = raw.replace(/:::[\w-]+$/, '');
		if (id !== '[*]' && !nodes.has(id) && !clusters.has(id))
			nodes.set(id, {
				id,
				label: id,
				shape: 'round',
				parent: scope()
			});
		return id;
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		let m: RegExpExecArray | null;
		if (IGNORED.test(line) || line === '--') continue;
		if ((m = /^direction\s+(TB|TD|BT|LR|RL)$/.exec(line))) {
			// Mermaid lays a composite state out its own way; here the whole diagram goes one way.
			if (!scope()) direction = m[1].replace('TD', 'TB') as Direction;
			continue;
		}
		if (line === '}') {
			if (!open.pop()) return undefined;
			continue;
		}
		if (
			(m =
				/^state\s+(?:"([^"]*)"\s+as\s+)?([\p{L}\p{N}_.-]+)\s*(?:<<(fork|join|choice)>>)?\s*(\{)?$/u.exec(
					line
				))
		) {
			const [, label, id, kind, opens] = m;
			if (opens) {
				// A state named before it's opened, in a transition, becomes the frame around its states.
				nodes.delete(id);
				clusters.set(id, {
					id,
					title: label ?? id,
					parent: scope()
				});
				open.push(id);
				continue;
			}
			state(id);
			const node = nodes.get(id)!;
			if (label !== undefined) node.label = text(label);
			if (kind === 'choice')
				Object.assign(node, { shape: 'rhombus', label: '' });
			else if (kind) Object.assign(node, { shape: 'fork', label: '' });
			continue;
		}
		if (
			(m =
				/^note\s+(left|right)\s+of\s+([\p{L}\p{N}_.-]+)\s*(?::\s*(.*))?$/u.exec(
					line
				))
		) {
			if (m[3] !== undefined) {
				notes.push({ of: state(m[2]), text: text(m[3]) });
				continue;
			}
			const body: string[] = [];
			while (++i < lines.length && lines[i] !== 'end note') body.push(lines[i]);
			if (i >= lines.length) return undefined;
			notes.push({ of: state(m[2]), text: body.join('\n') });
			continue;
		}
		if ((m = TRANSITION.exec(line))) {
			transitions.push({
				from: state(m[1]),
				to: state(m[2]),
				scope: scope(),
				...(m[3] ? { label: text(m[3]) } : {})
			});
			continue;
		}
		// `Id : what it does`, a line under its name.
		if ((m = /^([\p{L}\p{N}_.-]+)\s*:\s*(.*)$/u.exec(line))) {
			state(m[1]);
			descriptions.set(m[1], [...(descriptions.get(m[1]) ?? []), text(m[2])]);
			continue;
		}
		if ((m = new RegExp(`^(${ID})$`, 'u').exec(line)) && m[1] !== '[*]') {
			state(m[1]);
			continue;
		}
		return undefined;
	}
	if (open.length) return undefined;

	// A composite state with nothing in it is a state like any other.
	for (const c of [...clusters.values()])
		if (
			![...nodes.values()].some((n) => n.parent === c.id)
			&& ![...clusters.values()].some((d) => d.parent === c.id)
			&& !transitions.some((t) => t.scope === c.id)
		) {
			clusters.delete(c.id);
			nodes.set(c.id, {
				id: c.id,
				label: c.title,
				shape: 'round',
				parent: c.parent
			});
		}

	for (const [id, lines_] of descriptions) {
		const node = nodes.get(id);
		if (node) node.label = [node.label, ...lines_].join('\n');
	}

	// Each scope's `[*]`: a start dot where it's a transition's source, an end where its target.
	const ends = new Map<string, FlowNode>();
	const dot = (kind: 'start' | 'end', where?: string) => {
		const id = `[*]${kind}:${where ?? ''}`;
		if (!ends.has(id))
			ends.set(id, {
				id,
				label: '',
				shape: kind,
				parent: where
			});
		return id;
	};
	const children = (cluster: string) =>
		[...nodes.values(), ...ends.values()].filter((n) => n.parent === cluster);
	/**
	 * Finds where an edge to or from a composite state goes: dagre draws none to a frame, so to its own
	 * start (or first state) going in, from its end (or last state) coming out.
	 */
	const into = (id: string, side: 'in' | 'out') => {
		if (!clusters.has(id)) return id;
		const inside = children(id);
		const kind = side === 'in' ? 'start' : 'end';
		const own = inside.find((n) => n.shape === kind);
		const plain = inside.filter(
			(n) => n.shape !== 'start' && n.shape !== 'end'
		);
		return (own ?? (side === 'in' ? plain[0] : plain.at(-1)))?.id;
	};

	const edges: FlowEdge[] = [];
	const edge = (from: string, to: string, more: Partial<FlowEdge> = {}) =>
		edges.push({
			from,
			to,
			line: 'solid',
			start: 'none',
			end: 'arrow',
			length: 1,
			...more
		});
	// The dots first, so a frame's own start and end are there when an edge looks for them.
	const resolved = transitions.map((t) => ({
		...t,
		from: t.from === '[*]' ? dot('start', t.scope) : t.from,
		to: t.to === '[*]' ? dot('end', t.scope) : t.to
	}));
	for (const t of resolved) {
		const from = into(t.from, 'out');
		const to = into(t.to, 'in');
		if (!from || !to) return undefined;
		edge(from, to, t.label ? { label: t.label } : {});
	}
	const all = [...nodes.values(), ...ends.values()];
	notes.forEach((note, k) => {
		const target = into(note.of, 'in') ?? note.of;
		const id = `[note]${k}`;
		all.push({
			id,
			label: note.text,
			shape: 'note',
			parent: all.find((n) => n.id === target)?.parent
		});
		edge(id, target, { line: 'dotted', end: 'none' });
	});
	if (!all.length) return undefined;
	return {
		direction,
		nodes: all,
		edges,
		clusters: [...clusters.values()]
	};
}
