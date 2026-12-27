import {
	isMap,
	isPair,
	isNode,
	isScalar,
	isSeq,
	parseAllDocuments,
	stringify,
	visit,
	type Document,
	type Node,
	type ScalarTag
} from 'yaml';
import {
	EVERY,
	everyPattern,
	type EverySegment,
	type AuiOptions,
	type Path
} from '../aui';
import { readerKindOf } from '../file-names';
import { yamlDuplicates, type DuplicateKey } from '../duplicates';
import { unaliased, yamlKeyName, yamlPairs } from './yaml-keys';
import { valueAt } from '../guards';
import { hasLongNumber } from '../json';
import {
	anySources,
	anyWritten,
	keepsSpellings,
	losesDigits,
	rememberSpelling,
	rememberWritten,
	sourceAt,
	spellingAt,
	writtenAt
} from '../values/written-digits';

/**
 * Matches what a YAML text could hold that its value can't show as written: a number past a double's
 * range (an exponent of three digits, or hundreds of digits in a row), or a `!!timestamp`, which reads
 * as a Date. Looked for first, so a text without any is walked once less.
 */
const NOT_AS_WRITTEN = /\d[eE][+-]?\d{3}|\d{300}|!!timestamp/;

/**
 * Puts back as written what reads as a value the text doesn't hold: a number past a double's range
 * (`1e400` as Infinity, `1e-400` as 0), or a `!!timestamp` (a Date, which nothing shows), as with JSON.
 * Returns where a decimal with more digits than a double holds sits, with its digits: the value's
 * objects are made only after, by toJs, so rememberAt files them there.
 */
function keepAsWritten(doc: Document): [Path, string, Node][] {
	const longer: [Path, string, Node][] = [];
	visit(doc, {
		Scalar: (_, node, ancestors) => {
			const v = node.value;
			const source = node.source;
			const lost =
				v instanceof Date
				|| (typeof v === 'number'
					&& (!Number.isFinite(v)
						|| (v === 0 && /[1-9]/.test((source ?? '').split(/[eE]/)[0]))));
			if (lost && source !== undefined) node.value = source;
			else if (typeof v === 'number' && source && losesDigits(source, v))
				longer.push([valuePath([...ancestors, node]), source, node]);
		}
	});
	return longer;
}

/** Finds the keys from a document to a node, as its value will have them: a list's index, a mapping's key. */
function valuePath(chain: readonly unknown[]): Path {
	const path: (string | number)[] = [];
	for (let i = 0; i + 1 < chain.length; i++) {
		const at = chain[i];
		const next = chain[i + 1];
		if (isSeq(at)) path.push(at.items.indexOf(next));
		else if (isPair(at) && at.value === next)
			path.push(String(isScalar(at.key) ? at.key.value : at.key));
	}
	return path;
}

/** Remembers each decimal's written digits on the object `value` holds it in, by its path (keepAsWritten). */
function rememberAt(value: unknown, longer: [Path, string, Node][]) {
	for (const [path, source] of longer) {
		const holder = valueAt(value, path.slice(0, -1));
		if (typeof holder === 'object' && holder !== null)
			rememberWritten(holder, path[path.length - 1], source);
	}
}

/**
 * Remembers the written digits of each decimal a merge key (`<<: *base`) copies into another map: toJs
 * makes that map an object of its own, which rememberAt, going by where the decimal is written, misses.
 */
const rememberMerged = (
	doc: Document,
	value: unknown,
	longer: [Path, string, Node][]
) =>
	fileByNode(
		doc,
		value,
		new Map(longer.map(([, source, node]) => [node, source])),
		rememberWritten
	);

/** Remembers how each number is spelled, on the objects toJs made of the document. */
function rememberSpellings(doc: Document, value: unknown, numbers: Node[]) {
	fileByNode(
		doc,
		value,
		new Map(numbers.map((n) => [n, (n as { source?: string }).source ?? ''])),
		(js, key, source) =>
			rememberSpelling(js, key, source, (js as Record<string, unknown>)[key])
	);
}

/** Lists the scalars that read as a number. */
function numbersIn(doc: Document): Node[] {
	const out: Node[] = [];
	visit(doc, {
		Scalar: (_, node) => {
			if (
				(typeof node.value === 'number' || typeof node.value === 'bigint')
				&& node.source
			)
				out.push(node);
		}
	});
	return out;
}

/** Calls `file` with each object that holds a node of `texts` in the document's value, by an alias too. */
function fileByNode(
	doc: Document,
	value: unknown,
	texts: ReadonlyMap<Node, string>,
	file: (holder: object, key: string | number, text: string) => void
) {
	const walking = new Set<Node>();
	const walk = (at: unknown, js: unknown) => {
		const node = unaliased(at, doc);
		if (!node || walking.has(node) || typeof js !== 'object' || js === null)
			return;
		walking.add(node);
		const each = (key: string | number, child: unknown) => {
			const target = unaliased(child, doc);
			const source = target && texts.get(target);
			if (source) file(js, key, source);
			else walk(target, (js as Record<string | number, unknown>)[key]);
		};
		if (isMap(node))
			for (const [key, pair] of yamlPairs(node, doc)) each(key, pair.value);
		else if (isSeq(node)) node.items.forEach((item, i) => each(i, item));
		walking.delete(node);
	};
	walk(doc.contents, value);
}

/** Integers beyond 2^53 stay exact as BigInt, the rest are numbers, as with JSON. */
const toJs = (doc: Document) =>
	doc.toJS({
		reviver: (_k: unknown, v: unknown) =>
			typeof v === 'bigint'
			&& v >= Number.MIN_SAFE_INTEGER
			&& v <= Number.MAX_SAFE_INTEGER
				? Number(v)
				: v
	});

/**
 * Reads YAML 1.2 (core schema: dates stay strings, `yes` stays a string), with merge keys
 * (`<<: *base`) applied, as YAML 1.1 defined them and most tools still read them. A file of several
 * documents (`---`) reads as a list of them. A key a mapping repeats keeps its last value, as
 * JSON.parse does; `duplicates` lists them.
 */
export function readYaml(text: string): {
	value: unknown;
	duplicates: DuplicateKey[];
} {
	const docs = parseAllDocuments(text, {
		intAsBigInt: true,
		merge: true,
		uniqueKeys: false
	});
	if (!Array.isArray(docs) || !docs.length)
		return { value: null, duplicates: [] };
	for (const d of docs) if (d.errors.length) throw d.errors[0];
	const spelled = keepsSpellings() ? docs.map(numbersIn) : undefined;
	const longer =
		NOT_AS_WRITTEN.test(text) || hasLongNumber(text)
			? docs.map(keepAsWritten)
			: undefined;
	const values = docs.map(toJs);
	if (longer)
		values.forEach((v, i) => {
			rememberAt(v, longer[i]);
			if (longer[i].length && text.includes('<<'))
				rememberMerged(docs[i], v, longer[i]);
		});
	if (spelled)
		values.forEach((v, i) => rememberSpellings(docs[i], v, spelled[i]));
	const several = values.length > 1;
	return {
		value: several ? values : values[0],
		duplicates: docs.flatMap((d, i) => yamlDuplicates(d, several ? [i] : []))
	};
}

export const parseYaml = (text: string): unknown => readYaml(text).value;

/** Tells whether a name says YAML: `.yaml`, `.yml`. */
export const isYamlName = (name: string) => readerKindOf(name) === 'yaml';

/** Counts the documents (`---`) the text holds: parseYaml reads more than one as a list. */
export const yamlDocumentCount = (text: string) =>
	parseAllDocuments(text).length;

/** Holds a decimal's digits as written, for stringifyYaml to write in place of its double. */
class WrittenNumber {
	readonly text: string;
	constructor(text: string) {
		this.text = text;
	}
}

/** Writes a WrittenNumber's digits as a plain float, with no tag shown. */
const WRITTEN_TAG: ScalarTag = {
	identify: (v) => v instanceof WrittenNumber,
	tag: 'tag:yaml.org,2002:float',
	default: true,
	resolve: (text) => Number(text),
	stringify: (item) => (item.value as WrittenNumber).text
};

/** Swaps each value for its text in the file, where the file's locale read it, as asWritten does the others. */
function asInFile(this: unknown, key: unknown, value: unknown) {
	const from = sourceAt(this, key as string | number);
	return from ? from.text : asWritten.call(this, key, value);
}

/** Swaps each number whose spelling or written digits are remembered for them (spellingAt, writtenAt). */
function asWritten(this: unknown, key: unknown, value: unknown) {
	const spelled = spellingAt(this, key as string | number);
	if (spelled !== undefined) return new WrittenNumber(spelled);
	if (typeof value !== 'number') return value;
	const text = writtenAt(this, key as string | number);
	return text === undefined ? value : new WrittenNumber(text);
}

/**
 * Writes `value` as YAML text; with `documents`, a list's items as documents of their own, as parseYaml
 * read them. Long strings stay on one line, and a decimal keeps the digits written in its file.
 */
export function stringifyYaml(value: unknown, documents = false): string {
	const one = (v: unknown) =>
		anyWritten() || keepsSpellings() || anySources()
			? stringify(v, asInFile, { lineWidth: 0, customTags: [WRITTEN_TAG] })
			: stringify(v, { lineWidth: 0 });
	return documents && Array.isArray(value)
		? value.map(one).join('---\n')
		: one(value);
}

/**
 * Turns a comment into text, its `#` gone: lines kept, each trimmed. Only the paragraph nearest the
 * key: a blank line sets a file's header, or a note about what follows, apart from it.
 */
const commentText = (c: string | null | undefined) =>
	// A comment ending in an empty line had a blank line under it: it describes nothing below.
	(c && /\n[ \t]*$/.test(c) ? undefined : c)
		?.split(/\n[ \t]*\n/)
		.at(-1)
		?.split('\n')
		.map((l) => l.trim())
		.join('\n')
		.trim() || undefined;

/**
 * Reads the comments in a YAML file as descriptions of what they describe, the way a JSON Schema's
 * `description`s are: a comment above a key, or after its value on the same line, describes that
 * key; above a list item, that item. Keyed by path, as options. A key inside list items describes
 * that field in every item (`$.orders[*].amount`), so a table's column heading shows it.
 */
export function yamlComments(text: string): AuiOptions {
	const out: AuiOptions = {};
	const docs = parseAllDocuments(text);
	if (!Array.isArray(docs)) return out;
	const add = (
		path: EverySegment[],
		...comments: (string | null | undefined)[]
	) => {
		const description = comments.map(commentText).filter(Boolean).join('\n');
		if (description && path.length) out[everyPattern(path)] = { description };
	};
	// The parser hangs a comment above a collection's first entry on the collection itself, and
	// one opening a later document (after ---) on the document: both describe that first entry,
	// unless a blank line (the entry's spaceBefore) sets them apart.
	const walk = (node: unknown, path: EverySegment[], lead?: string | null) => {
		if (!isMap(node) && !isSeq(node)) return;
		const above = (i: number, entry: Node) =>
			i === 0 && !entry.spaceBefore ? [lead, node.commentBefore] : [];
		if (isMap(node))
			node.items.forEach((pair, i) => {
				if (!isScalar(pair.key)) return;
				const at = [...path, yamlKeyName(pair.key)];
				const value = pair.value as Node | null;
				add(
					at,
					...above(i, pair.key),
					pair.key.commentBefore,
					isScalar(value) ? value.comment : undefined
				);
				walk(value, at);
			});
		else
			node.items.forEach((item, i) => {
				if (isNode(item))
					add(
						[...path, i],
						...above(i, item),
						item.commentBefore,
						isScalar(item) ? item.comment : undefined
					);
				walk(item, [...path, EVERY]);
			});
	};
	// The first document's own comment heads the file, not its first key.
	for (const [i, d] of docs.entries())
		walk(
			d.contents,
			docs.length > 1 ? [i] : [],
			i > 0 ? d.commentBefore : null
		);
	return out;
}
