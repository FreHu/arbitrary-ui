// XML reader following Goessner's convention (@attr, #text), with no DTD expansion.
// Repeated sibling names become lists everywhere at that path; elements with attrs/children become objects.
import { SaxesParser } from 'saxes';
import { readerKindOf } from '../file-names';
import { namesWrittenAsIs } from '../keys';
import { BOOLEAN, escapeRegExp, NUMBER } from '../guards';
import {
	EVERY,
	everyPattern,
	pathPattern,
	type EverySegment,
	type AuiOptions,
	type Path
} from '../aui';
import type { TextRange } from '../locate';
import { edmTimeOfDay } from './odata';
import { knownLists } from './xml-formats';
import { setOwn } from '../record';
import {
	keepsSpellings,
	rememberSpelling,
	rememberWritten
} from '../values/written-digits';

/** Tells whether a name is XML data: `.xml`, and feeds (`.rss`, `.atom`). SVG is a drawing, not data. */
export const isXmlName = (name: string) => readerKindOf(name) === 'xml';

/** Tells whether text opens with an XML declaration (`<?xml version="1.0"?>`), a byte order mark or blanks before it. */
export const hasXmlDeclaration = (text: string) => /^\s*<\?xml[\s?]/.test(text);

/** Tells whether text opens like markup: a tag, a declaration, a comment or a doctype. */
export const looksXml = (text: string) => /^\s*<[?!A-Za-z_:]/.test(text);

export const ATTRIBUTE_PREFIX = '@';
export const TEXT_KEY = '#text';

/** Holds an element as written, with where it sits in the text. */
export interface Element {
	name: string;
	attributes: [string, string][];
	children: Element[];
	/** Holds runs of text and CDATA, split where an element comes between them. */
	text: string[];
	/** Holds the comments right above it, among its siblings. */
	comments: string[];
	/** Holds the offsets of its `<`, of its start tag's end, and of its end tag's end. */
	start: number;
	tagEnd: number;
	end: number;
}

/** Reads the text as elements. Throws the parser's error on text that isn't well-formed. */
export function parseTree(text: string): Element {
	const parser = new SaxesParser({ position: true });
	const stack: Element[] = [];
	let root: Element | undefined;
	let run = '';
	let comments: string[] = [];
	const top = () => stack.at(-1);
	const endRun = () => {
		const el = top();
		if (el && run) el.text.push(run);
		run = '';
	};
	parser.on('opentagstart', (tag) => {
		endRun();
		const el: Element = {
			name: tag.name,
			attributes: [],
			children: [],
			text: [],
			comments,
			start: text.lastIndexOf('<', parser.position - 1),
			tagEnd: 0,
			end: 0
		};
		comments = [];
		const parent = top();
		if (parent) parent.children.push(el);
		else root = el;
		stack.push(el);
	});
	parser.on('attribute', (a) => top()?.attributes.push([a.name, a.value]));
	parser.on('opentag', () => {
		top()!.tagEnd = parser.position;
	});
	parser.on('closetag', () => {
		endRun();
		comments = [];
		stack.pop()!.end = parser.position;
	});
	parser.on('text', (t) => {
		if (stack.length) run += t;
	});
	parser.on('cdata', (t) => {
		run += t;
	});
	parser.on('comment', (c) => {
		const said = c.trim();
		if (said) comments.push(said);
	});
	parser.on('error', (e) => {
		// No DTD is read, so its entities aren't known: they stay as written.
		if (!/undefined entity/.test(e.message)) throw e;
	});
	parser.write(text).close();
	if (!root) throw new Error('no root element');
	return root;
}

/** Returns the text of an element: its runs trimmed, the filled ones joined; undefined for none. */
function textOf(el: Element): string | undefined {
	const parts = el.text.map((t) => t.trim()).filter(Boolean);
	return parts.length ? parts.join(' ') : undefined;
}

/** Builds a path by element names alone, list positions left out: what one table column shares. */
const childKey = (key: string, name: string) => `${key}/${name}`;

interface Shape {
	/** Holds the paths whose element repeats among its siblings somewhere. */
	lists: Set<string>;
	/** Holds the paths whose element has attributes or elements somewhere. */
	objects: Set<string>;
	/** Holds each attribute's and each text's path: whether every value read as a number, a boolean. */
	reads: Map<string, { number: boolean; boolean: boolean }>;
	/** Says numbers are read; else they stay text, for a file that states how it writes them (readStrings). */
	numbers: boolean;
}

/**
 * Finds what the document's elements share, path by path (see the file's head). In a known format
 * (xml-formats.ts) the elements it always holds as lists are lists, written once or not.
 */
function shapeOf(root: Element, numbers: boolean): Shape {
	const known = knownLists(root);
	const shape: Shape = {
		lists: new Set(),
		objects: new Set(),
		reads: new Map(),
		numbers
	};
	const read = (key: string, name: string, value: string) => {
		const r = shape.reads.get(key) ?? { number: true, boolean: true };
		r.number &&= NUMBER.test(value) && !namesWrittenAsIs(name);
		r.boolean &&= BOOLEAN.test(value);
		shape.reads.set(key, r);
	};
	const walk = (el: Element, key: string) => {
		if (el.attributes.length || el.children.length) shape.objects.add(key);
		for (const [name, value] of el.attributes)
			read(childKey(key, ATTRIBUTE_PREFIX + name), name, value);
		const text = textOf(el);
		if (text !== undefined) read(childKey(key, TEXT_KEY), el.name, text);
		const seen = new Set<string>();
		for (const child of el.children) {
			const k = childKey(key, child.name);
			if (seen.has(child.name) || known?.(el.name, child.name))
				shape.lists.add(k);
			seen.add(child.name);
			walk(child, k);
		}
	};
	walk(root, root.name);
	return shape;
}

/** Groups the children of an element by name, in the order each name first appears. */
function byName(el: Element): Map<string, Element[]> {
	const groups = new Map<string, Element[]>();
	for (const child of el.children) {
		const group = groups.get(child.name);
		if (group) group.push(child);
		else groups.set(child.name, [child]);
	}
	return groups;
}

/** Matches a decimal as OData's Atom writes `Edm.Decimal`, `Double` and `Single`; `INF` and `NaN` aren't. */
const EDM_DECIMAL = /^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

/**
 * Reads an element OData's Atom feed types, `<d:Freight m:type="Edm.Decimal">32.3800</d:Freight>`, as
 * the value its EDM type says, from its text as written: an integer exact past 2^53, a decimal with
 * its written digits (`written`), a boolean, `Edm.Time` (v2 and v3 have no duration type) as the time
 * of day it is, anything else, a string or a date, as its text. `m:null="true"` is null. Undefined
 * for any other element, and for one whose child elements are its data (a geography's GML).
 */
function edmValue(
	el: Element
): { value: unknown; written?: string } | undefined {
	if (el.children.length) return undefined;
	let type: string | undefined;
	for (const [name, v] of el.attributes) {
		if (/^[^:]+:null$/.test(name) && v === 'true') return { value: null };
		if (/^[^:]+:type$/.test(name) && /^Edm\.\w+$/.test(v)) type = v.slice(4);
	}
	if (type === undefined) return undefined;
	const text = textOf(el) ?? '';
	switch (type) {
		case 'Boolean':
			return { value: text === 'true' || text === '1' };
		case 'Byte':
		case 'SByte':
		case 'Int16':
		case 'Int32':
		case 'Int64': {
			if (!/^-?\d+$/.test(text)) break;
			const n = Number(text);
			return { value: Number.isSafeInteger(n) ? n : BigInt(text) };
		}
		case 'Decimal':
		case 'Double':
		case 'Single':
			if (EDM_DECIMAL.test(text)) return { value: Number(text), written: text };
			break;
		case 'Time':
			return { value: edmTimeOfDay(text) ?? text };
	}
	return { value: text };
}

/** Remembers how a number in `holder` is spelled, for a copy of the file (keepingSpellings). */
function spell(holder: object, key: string | number, text?: string) {
	const value = (holder as Record<string | number, unknown>)[key];
	if (text !== undefined && keepsSpellings() && typeof value === 'number')
		rememberSpelling(holder, key, text.trim(), value);
}

function valueOf(el: Element, key: string, shape: Shape): unknown {
	const typed = (k: string, value: string) => {
		const r = shape.reads.get(k);
		if (r?.number && shape.numbers) return Number(value);
		return r?.boolean ? value.toLowerCase() === 'true' : value;
	};
	const text = textOf(el);
	const textKey = childKey(key, TEXT_KEY);
	if (!shape.objects.has(key))
		return text === undefined ? null : typed(textKey, text);
	const obj: Record<string, unknown> = {};
	const put = (field: string, k: string, written: string) => {
		setOwn(obj, field, typed(k, written));
		spell(obj, field, written);
	};
	for (const [name, value] of el.attributes) {
		const field = ATTRIBUTE_PREFIX + name;
		put(field, childKey(key, field), value);
	}
	if (text !== undefined) put(TEXT_KEY, textKey, text);
	for (const [name, children] of byName(el)) {
		const k = childKey(key, name);
		const reads = children.map(
			(c) => edmValue(c) ?? { value: valueOf(c, k, shape) }
		);
		const values = reads.map((r) => r.value);
		const list = shape.lists.has(k);
		setOwn(obj, name, list ? values : values[0]);
		if (list) children.forEach((c, i) => spell(values, i, textOf(c)));
		else spell(obj, name, textOf(children[0]));
		// A decimal keeps the digits its feed wrote (`32.3800`), as a JSON file's do.
		reads.forEach((r, i) => {
			if (r.written !== undefined && list)
				rememberWritten(values, i, r.written);
			else if (r.written !== undefined && i === 0)
				rememberWritten(obj, name, r.written);
		});
	}
	return obj;
}

export interface XmlRead {
	value: Record<string, unknown>;
	/**
	 * Holds the options the file gives itself: its comments, as descriptions of the elements below them
	 * (see xmlComments), and its third level's sections open (see openBelowRoot).
	 */
	comments: AuiOptions;
}

/**
 * Reads XML text as the document model (see the file's head). Throws on text that isn't well-formed. `numbers: false`
 * leaves numbers the text they are, for a file that states how it writes them (readStrings).
 */
export function parseXml(
	text: string,
	{ numbers = true }: { numbers?: boolean } = {}
): XmlRead {
	const root = parseTree(text);
	const shape = shapeOf(root, numbers);
	const value: Record<string, unknown> = {};
	setOwn(value, root.name, valueOf(root, root.name, shape));
	const comments = xmlComments(root, shape);
	for (const at of openBelowRoot(root, shape))
		comments[at] = { ...comments[at], collapsed: false };
	return { value, comments };
}

/**
 * Lists the sections a document's top two levels would be if the root element weren't one: a feed's
 * items (`$.rss.channel.item`) sit where a JSON feed's would sit one level up, and open as those
 * would. Under a list (`testsuite`, a table's rows) nothing: those are cells.
 */
function openBelowRoot(root: Element, shape: Shape): string[] {
	const out: string[] = [];
	for (const [name, [child]] of byName(root)) {
		const k = childKey(root.name, name);
		if (shape.lists.has(k) || !shape.objects.has(k)) continue;
		for (const [grand] of byName(child)) {
			const g = childKey(k, grand);
			if (shape.lists.has(g) || shape.objects.has(g))
				out.push(pathPattern([root.name, name, grand]));
		}
	}
	return out;
}

/**
 * Turns comments into descriptions of the element right below them, the way YAML's describe the key below:
 * above one item of a list, that item; inside list items, that element in every item, so a
 * table's column heading shows it. Keyed by path, as options.
 */
function xmlComments(root: Element, shape: Shape): AuiOptions {
	const out: AuiOptions = {};
	const add = (path: EverySegment[], comments: string[]) => {
		if (!comments.length) return;
		const at = everyPattern(path);
		const description = comments.join('\n');
		const before = out[at]?.description;
		out[at] = {
			description: before ? `${before}\n${description}` : description
		};
	};
	const walk = (el: Element, key: string, path: EverySegment[]) => {
		for (const [name, children] of byName(el)) {
			const k = childKey(key, name);
			const list = shape.lists.has(k);
			children.forEach((c, i) => {
				add(list ? [...path, name, i] : [...path, name], c.comments);
				walk(c, k, list ? [...path, name, EVERY] : [...path, name]);
			});
		}
	};
	add([root.name], root.comments);
	walk(root, root.name, [root.name]);
	return out;
}

/** Remembers the text last asked about, read, so a cursor moving through unchanged text doesn't parse it again. */
let last: { text: string; root: Element; shape: Shape } | undefined;
function read(text: string) {
	if (last?.text !== text) {
		const root = parseTree(text);
		last = {
			text,
			root,
			shape: shapeOf(root, true)
		};
	}
	return last;
}

/** Finds where an attribute sits in its element's start tag: its name and value. */
function attributeRange(
	text: string,
	el: Element,
	name: string
): TextRange | undefined {
	const tag = text.slice(el.start, el.tagEnd);
	const m = new RegExp(
		`\\s(${escapeRegExp(name)}\\s*=\\s*(?:"[^"]*"|'[^']*'))`
	).exec(tag);
	if (!m) return undefined;
	const start = el.start + m.index + m[0].length - m[1].length;
	return { start, end: start + m[1].length };
}

/**
 * Finds where the value at `path` sits in XML text: its element, start tag to end tag, or an attribute
 * in it. A path the text doesn't have all of lands on the deepest element it does have; text that
 * isn't well-formed, nowhere.
 */
export function locateXml(text: string, path: Path): TextRange | undefined {
	let doc;
	try {
		doc = read(text);
	} catch {
		return undefined;
	}
	const { root, shape } = doc;
	if (path[0] !== root.name) return undefined;
	let el = root;
	let key = root.name;
	const whole = (e: Element) => ({ start: e.start, end: e.end });
	for (let i = 1; i < path.length; i++) {
		const segment = path[i];
		if (typeof segment !== 'string') return whole(el);
		if (segment.startsWith(ATTRIBUTE_PREFIX))
			return attributeRange(text, el, segment.slice(1)) ?? whole(el);
		if (segment === TEXT_KEY) return whole(el);
		const k = childKey(key, segment);
		const group = el.children.filter((c) => c.name === segment);
		let index = 0;
		if (shape.lists.has(k)) {
			const next = path[i + 1];
			if (typeof next !== 'number')
				return group[0] ? whole(group[0]) : whole(el);
			index = next;
			i++;
		}
		const child = group[index];
		if (!child) return whole(el);
		el = child;
		key = k;
	}
	return whole(el);
}

/** Finds the path of the value at `offset` in XML text: the deepest element around it, or its attribute. */
export function xmlPathAt(text: string, offset: number): Path {
	let doc;
	try {
		doc = read(text);
	} catch {
		return [];
	}
	const { root, shape } = doc;
	const within = (e: Element) => e.start <= offset && offset < e.end;
	if (!within(root)) return [];
	const path: (string | number)[] = [root.name];
	let el = root;
	let key = root.name;
	for (;;) {
		if (offset < el.tagEnd) {
			for (const [name] of el.attributes) {
				const r = attributeRange(text, el, name);
				if (r && r.start <= offset && offset <= r.end)
					return [...path, ATTRIBUTE_PREFIX + name];
			}
			return path;
		}
		const child = el.children.find(within);
		if (!child) return path;
		const k = childKey(key, child.name);
		path.push(child.name);
		if (shape.lists.has(k))
			path.push(
				el.children.filter((c) => c.name === child.name).indexOf(child)
			);
		el = child;
		key = k;
	}
}
