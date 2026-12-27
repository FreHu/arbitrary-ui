// Reads Mermaid's class diagrams (```mermaid with `classDiagram`) into classes with their members,
// the relations between them, namespaces and notes: by Mermaid's documentation
// (https://mermaid.js.org/syntax/classDiagram.html). A line it can't read makes the whole diagram
// unread, and the block shows as its code.
import type { Direction } from './flowchart';
import { mermaidText, sourceLines } from './source-lines';

/** Holds an attribute or a method as shown: visibility, generics as `<T>`, a method's return type after ` : `. */
export interface Member {
	text: string;
	/** Marks `$`: drawn underlined. */
	static?: boolean;
	/** Marks `*`: drawn in italics. */
	abstract?: boolean;
}

export interface ClassBox {
	id: string;
	/** Holds its name as shown: `Square<Shape>`, or the label `class A["…"]` gives. */
	label: string;
	/** Lists what `<<interface>>` and the like say, without the angle brackets. */
	annotations: string[];
	attributes: Member[];
	methods: Member[];
	/** Names the namespace it's in. */
	namespace?: string;
}

/**
 * Says how a relation's line ends: `<|` a hollow triangle (inheritance, realization), `*` a filled
 * diamond (composition), `o` a hollow diamond (aggregation), `<` an arrow (association).
 */
export type RelationEnd =
	| 'none'
	| 'triangle'
	| 'diamond'
	| 'diamond-open'
	| 'arrow';

export interface Relation {
	from: string;
	to: string;
	line: 'solid' | 'dotted';
	start: RelationEnd;
	end: RelationEnd;
	label?: string;
	/** Holds the cardinality written beside `from`: `"1"`. */
	fromCount?: string;
	/** Holds the cardinality written beside `to`: `"*"`. */
	toCount?: string;
}

export interface ClassNote {
	text: string;
	/** Names the class it's for; none for a note on the whole diagram. */
	for?: string;
}

export interface ClassDiagram {
	direction: Direction;
	classes: ClassBox[];
	relations: Relation[];
	namespaces: { id: string; parent?: string }[];
	notes: ClassNote[];
}

const HEADER = /^classDiagram(?:-v2)?\s*$/;

/** Matches lines that style or link the classes: read and left out. */
const IGNORED = /^(?:classDef|style|cssClass|click|callback|link)\b/;

/** Matches a class's name: letters and digits in any script, `_`, `-` inside; or anything in backticks. */
const NAME = '(?:`[^`]+`|[\\p{L}\\p{N}_]+(?:-[\\p{L}\\p{N}_]+)*)';
/** Matches a name's generic type after it: `~T~`, `~List~int~~`. */
const GENERIC = '(?:~[^\\s{]*~)?';

const START_END: Record<string, RelationEnd> = {
	'<|': 'triangle',
	'*': 'diamond',
	o: 'diamond-open',
	'<': 'arrow'
};
const END_END: Record<string, RelationEnd> = {
	'|>': 'triangle',
	'*': 'diamond',
	o: 'diamond-open',
	'>': 'arrow'
};

/** Matches a relation: `A "1" *-- "many" B : label`; an `o` end stands apart from the name before it. */
const RELATION = new RegExp(
	`^(${NAME})${GENERIC}\\s*(?:"([^"]*)"\\s*)?(?:(<\\||\\*|<)|(?<=\\s|")(o))?(--|\\.\\.)(\\|>|\\*|>|o(?=\\s|"))?\\s*(?:"([^"]*)"\\s*)?(${NAME})${GENERIC}\\s*(?::\\s*(.*))?$`,
	'u'
);

/** Matches `class Name~T~["Label"]:::style {`, each part but the name left out as it may be. */
const CLASS = new RegExp(
	`^class\\s+(${NAME})(~.*?~)?(?:\\["([^"]*)"\\])?(?::::[\\w-]+)?(?:\\s*<<([^>]+)>>)?\\s*(\\{.*)?$`,
	'u'
);

/** Reads a label, a written `<br>` a line break. */
const text = (raw: string) => mermaidText(raw);

/** Takes the backticks off a name written in them. */
const unticked = (name: string) => name.replace(/^`|`$/g, '');

/**
 * Turns Mermaid's generics into angle brackets: `List~List~int~~` is `List<List<int>>`. A `~` between
 * a name and what follows opens one; any other closes one.
 */
export function generics(s: string): string {
	return s.replace(/~/g, (_, at: number) =>
		/[\p{L}\p{N}_]/u.test(s[at - 1] ?? '')
		&& /[\p{L}\p{N}_(]/u.test(s[at + 1] ?? '')
			? '<'
			: '>'
	);
}

/** Reads a member as written in a class's body or after `Class :`, a method by its parentheses. */
export function readMember(raw: string): { member: Member; method: boolean } {
	let s = raw.trim();
	const method = /\(.*\)/.test(s);
	const member: Member = { text: '' };
	// Its classifier ends it: `$` static, `*` abstract (a field's `*` only after a method's parentheses is read).
	// A method's may come right after its parentheses too: `count()$ int`.
	const mark = /([$*])$/.exec(s) ?? (method ? /\)([$*])/.exec(s) : null);
	if (mark && (method || mark[1] === '$')) {
		if (mark[1] === '$') member.static = true;
		else member.abstract = true;
		s = (
			s.slice(0, mark.index + mark[0].length - 1)
			+ s.slice(mark.index + mark[0].length)
		).trimEnd();
	}
	if (method) {
		const close = s.lastIndexOf(')');
		const returns = s.slice(close + 1).trim();
		s = s.slice(0, close + 1) + (returns ? ` : ${returns}` : '');
	}
	member.text = generics(text(s));
	return { member, method };
}

/** Returns the diagram `source` holds, or undefined when this can't read it whole. */
export function parseClasses(source: string): ClassDiagram | undefined {
	const lines = sourceLines(source, HEADER)?.lines;
	if (!lines) return undefined;

	let direction: Direction = 'TB';
	const classes = new Map<string, ClassBox>();
	const relations: Relation[] = [];
	const namespaces: ClassDiagram['namespaces'] = [];
	const notes: ClassNote[] = [];
	/** Holds the namespaces open around the line being read. */
	const open: string[] = [];

	const classOf = (raw: string) => {
		const id = unticked(raw);
		let c = classes.get(id);
		if (!c) {
			c = {
				id,
				label: id,
				annotations: [],
				attributes: [],
				methods: []
			};
			if (open.length) c.namespace = open.at(-1);
			classes.set(id, c);
		} else if (open.length && !c.namespace) c.namespace = open.at(-1);
		return c;
	};
	const add = (c: ClassBox, raw: string) => {
		const annotation = /^<<(.+)>>$/.exec(raw);
		if (annotation) c.annotations.push(annotation[1].trim());
		else {
			const { member, method } = readMember(raw);
			(method ? c.methods : c.attributes).push(member);
		}
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		let m: RegExpExecArray | null;
		if (IGNORED.test(line)) continue;
		if ((m = /^direction\s+(TB|TD|BT|LR|RL)$/.exec(line))) {
			direction = m[1].replace('TD', 'TB') as Direction;
			continue;
		}
		if ((m = /^namespace\s+([\p{L}\p{N}_.-]+)\s*\{$/u.exec(line))) {
			if (namespaces.some((n) => n.id === m![1])) return undefined;
			namespaces.push({
				id: m[1],
				...(open.length ? { parent: open.at(-1) } : {})
			});
			open.push(m[1]);
			continue;
		}
		if (line === '}') {
			if (!open.pop()) return undefined;
			continue;
		}
		if ((m = CLASS.exec(line))) {
			const [, name, generic, label, annotation, body] = m;
			const c = classOf(name);
			if (label !== undefined) c.label = text(label);
			else if (generic) c.label = generics(`${c.id}${generic}`);
			if (annotation) c.annotations.push(annotation.trim());
			// A body on the class's own line, `{ <<interface>> }`: what it holds, each `;` a line.
			const inline = (body && /^\{(.*)\}$/.exec(body)?.[1]) ?? '';
			for (const part of inline
				.split(';')
				.map((p) => p.trim())
				.filter(Boolean))
				add(c, part);
			if (body && !body.endsWith('}')) {
				if (body.slice(1).trim()) return undefined;
				while (++i < lines.length && lines[i] !== '}') add(c, lines[i]);
				if (i >= lines.length) return undefined;
			}
			continue;
		}
		if ((m = new RegExp(`^<<(.+)>>\\s*(${NAME})$`, 'u').exec(line))) {
			classOf(m[2]).annotations.push(m[1].trim());
			continue;
		}
		if ((m = /^note\s+(?:for\s+([\p{L}\p{N}_-]+)\s+)?"(.*)"$/u.exec(line))) {
			notes.push({
				text: mermaidText(m[2], { escapedNewlines: true }),
				...(m[1] ? { for: classOf(m[1]).id } : {})
			});
			continue;
		}
		if ((m = RELATION.exec(line))) {
			const [, from, fromCount, start, open_, link, end, toCount, to, label] =
				m;
			relations.push({
				from: classOf(from).id,
				to: classOf(to).id,
				line: link === '..' ? 'dotted' : 'solid',
				start: START_END[start ?? open_] ?? 'none',
				end: END_END[end] ?? 'none',
				...(label && text(label) ? { label: text(label) } : {}),
				...(fromCount ? { fromCount } : {}),
				...(toCount ? { toCount } : {})
			});
			continue;
		}
		// `Class : +member`
		if ((m = new RegExp(`^(${NAME})\\s*:\\s*(.+)$`, 'u').exec(line))) {
			add(classOf(m[1]), m[2]);
			continue;
		}
		// A class named alone, a `:::style` after it left out.
		if ((m = new RegExp(`^(${NAME})(?::::[\\w-]+)?$`, 'u').exec(line))) {
			classOf(m[1]);
			continue;
		}
		return undefined;
	}
	if (open.length || !classes.size) return undefined;
	return {
		direction,
		classes: [...classes.values()],
		relations,
		namespaces,
		notes
	};
}
