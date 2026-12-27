// Reads Mermaid's entity relationship diagrams (```mermaid with `erDiagram`): entities with their
// attributes, and the relationships between them with how many of each take part, by Mermaid's
// documentation (https://mermaid.js.org/syntax/entityRelationshipDiagram.html). A line it can't read
// makes the whole diagram unread: the block then shows as its code.
import type { Direction } from './flowchart';
import { mermaidText, sourceLines } from './source-lines';

/** Says how many of an entity take part at one end of a relationship: at least, then at most. */
export type Cardinality =
	| 'zero-or-one'
	| 'exactly-one'
	| 'zero-or-more'
	| 'one-or-more';

export type Key = 'PK' | 'FK' | 'UK';

export interface Attribute {
	type: string;
	name: string;
	keys: Key[];
	comment?: string;
}

export interface Entity {
	id: string;
	/** Holds the name shown: its alias (`p[Person]`), else its id. */
	label: string;
	attributes: Attribute[];
}

export interface Relationship {
	from: string;
	to: string;
	/** Says how many of `from` take part, drawn at its end. */
	fromEnd: Cardinality;
	/** Says how many of `to` take part, drawn at its end. */
	toEnd: Cardinality;
	/** Draws a solid line (`--`, `to`) when true; a dashed one (`..`, `optionally to`) when the child exists without the parent. */
	identifying: boolean;
	label: string;
}

export interface EntityDiagram {
	direction: Direction;
	entities: Entity[];
	relationships: Relationship[];
}

/** Maps each way to write a cardinality, symbol or words, to what it means. */
const CARDINALITY: Record<string, Cardinality> = {
	'|o': 'zero-or-one',
	'o|': 'zero-or-one',
	'||': 'exactly-one',
	'}o': 'zero-or-more',
	'o{': 'zero-or-more',
	'}|': 'one-or-more',
	'|{': 'one-or-more',
	'one or zero': 'zero-or-one',
	'zero or one': 'zero-or-one',
	'one or more': 'one-or-more',
	'one or many': 'one-or-more',
	'many(1)': 'one-or-more',
	'1+': 'one-or-more',
	'zero or more': 'zero-or-more',
	'zero or many': 'zero-or-more',
	'many(0)': 'zero-or-more',
	'0+': 'zero-or-more',
	'only one': 'exactly-one',
	'1': 'exactly-one'
};

const escape = (s: string) => s.replace(/[|{}()+.]/g, '\\$&');

/** Matches a cardinality, longest first so `1+` isn't read as `1`; words end at a space. */
const CARD = Object.keys(CARDINALITY)
	.sort((a, b) => b.length - a.length)
	.map((k) => (/[a-z]{2}|^[01]/.test(k) ? `${escape(k)}(?=\\s)` : escape(k)))
	.join('|')
	.replace(/ /g, '\\s+');

/**
 * Matches an entity: quoted, or a name of letters, digits, `_` and `-`; then an alias in brackets if
 * any (`p[Person]`), and a `:::class`, left out.
 */
const REF = String.raw`(?:"([^"]+)"|([\p{L}_][\p{L}\p{N}_-]*))(?:\[\s*(?:"([^"]*)"|([^\]"]*))\s*\])?(?::::[\w,-]+)?`;

const RELATIONSHIP = new RegExp(
	String.raw`^${REF}\s*(${CARD})\s*(--|\.\.|optionally\s+to(?=\s)|to(?=\s))\s*(${CARD})\s*${REF}\s*:\s*(.*)$`,
	'iu'
);

/** Matches an entity on its own, an attribute block opening after it. */
const DECLARATION = new RegExp(String.raw`^${REF}\s*(?:\{(.*))?$`, 'u');

type Ref = [
	quoted?: string,
	plain?: string,
	quotedAlias?: string,
	alias?: string
];

/** Matches lines that style what's drawn: read and left out. */
const IGNORED = /^(?:classDef|class|style)\s/;

const TYPE = /^[\p{L}_][\p{L}\p{N}_\-()[\],]*\??$/u;
const NAME = /^\*?[\p{L}_][\p{L}\p{N}_\-()[\]]*$/u;

/** Returns the diagram `text` holds, or undefined when it isn't an entity relationship diagram this reads whole. */
export function parseEntities(text: string): EntityDiagram | undefined {
	const source = sourceLines(text, /^erDiagram\s*$/);
	if (!source) return undefined;
	let direction: Direction = 'TB';
	const entities = new Map<string, Entity>();
	const relationships: Relationship[] = [];
	/** Returns the entity a reference names, declared the first time, its alias the last one given. */
	const entity = ([quoted, plain, quotedAlias, alias]: Ref) => {
		const id = quoted ?? plain!;
		let known = entities.get(id);
		if (!known) {
			known = { id, label: mermaidText(id), attributes: [] };
			entities.set(id, known);
		}
		const shown = quotedAlias ?? alias?.trim();
		if (shown) known.label = mermaidText(shown, { tags: true });
		return known;
	};
	/** Holds the attribute block being read, and whose it is. */
	let block: { of: Entity; body: string[] } | undefined;
	const close = (rest: string): boolean => {
		const end = rest.indexOf('}');
		block!.body.push(end < 0 ? rest : rest.slice(0, end));
		if (end < 0) return true;
		if (rest.slice(end + 1).trim()) return false;
		const attributes = readAttributes(block!.body.join('\n'));
		if (!attributes) return false;
		block!.of.attributes.push(...attributes);
		block = undefined;
		return true;
	};
	for (const line of source.lines) {
		if (block) {
			if (!close(line)) return undefined;
			continue;
		}
		let m: RegExpExecArray | null;
		if (IGNORED.test(line)) continue;
		if ((m = /^direction\s+(TB|TD|BT|LR|RL)$/i.exec(line))) {
			direction = m[1].toUpperCase().replace('TD', 'TB') as Direction;
		} else if ((m = RELATIONSHIP.exec(line))) {
			const [c1, kind, c2, label] = [m[5], m[6], m[7], m[12]];
			relationships.push({
				from: entity(m.slice(1, 5) as Ref).id,
				to: entity(m.slice(8, 12) as Ref).id,
				fromEnd: cardinality(c1),
				toEnd: cardinality(c2),
				identifying: !kind.startsWith('.') && !/^optionally/i.test(kind),
				label: mermaidText(label, { tags: true })
			});
		} else if ((m = DECLARATION.exec(line))) {
			const known = entity(m.slice(1, 5) as Ref);
			const opened = m[5];
			if (opened !== undefined) {
				block = { of: known, body: [] };
				if (!close(opened)) return undefined;
			}
		} else return undefined;
	}
	if (block || !entities.size) return undefined;
	return {
		direction,
		entities: [...entities.values()],
		relationships
	};
}

const cardinality = (written: string) =>
	CARDINALITY[written.toLowerCase().replace(/\s+/g, ' ')];

/** Matches a word of an attribute block: a quoted comment, a comma between keys, or a word whose parentheses may hold commas. */
const TOKEN = /\s*("[^"]*"|,|(?:\([^)\n]*\)|[^\s,"(])+)/y;

/** Reads an attribute block's body: `type name`, then keys and a comment if any, each attribute after the last. */
function readAttributes(body: string): Attribute[] | undefined {
	const tokens: string[] = [];
	let read = 0;
	let m: RegExpExecArray | null;
	TOKEN.lastIndex = 0;
	while ((m = TOKEN.exec(body))) {
		tokens.push(m[1]);
		read = TOKEN.lastIndex;
	}
	if (body.slice(read).trim()) return undefined;
	const out: Attribute[] = [];
	let i = 0;
	while (i < tokens.length) {
		const [type, written] = [tokens[i], tokens[i + 1]];
		if (!type || !written || !TYPE.test(type) || !NAME.test(written))
			return undefined;
		i += 2;
		const keys: Key[] = written.startsWith('*') ? ['PK'] : [];
		while (/^(PK|FK|UK)$/.test(tokens[i] ?? '')) {
			const key = tokens[i++] as Key;
			if (!keys.includes(key)) keys.push(key);
			if (tokens[i] !== ',') break;
			i++;
			if (!/^(PK|FK|UK)$/.test(tokens[i] ?? '')) return undefined;
		}
		const comment = tokens[i]?.startsWith('"')
			? tokens[i++].slice(1, -1)
			: undefined;
		out.push({
			type,
			name: written.replace(/^\*/, ''),
			keys,
			...(comment !== undefined ? { comment } : {})
		});
	}
	return out;
}
