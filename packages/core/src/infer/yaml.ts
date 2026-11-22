import {
	isMap,
	isNode,
	isScalar,
	isSeq,
	parseAllDocuments,
	stringify,
	visit,
	type Document,
	type Node
} from 'yaml';
import { EVERY, everyPattern, type EverySegment, type Hints } from './hints';
import { yamlDuplicates, type DuplicateKey } from './duplicates';
import { yamlKeyName } from './yaml-keys';

/**
 * Matches what a YAML text could hold that its value can't show as written: a number past a double's
 * range (an exponent of three digits, or hundreds of digits in a row), or a `!!timestamp`, which reads
 * as a Date. Looked for first, so a text without any is walked once less.
 */
const NOT_AS_WRITTEN = /\d[eE][+-]?\d{3}|\d{300}|!!timestamp/;

/**
 * Puts back as written what reads as a value the text doesn't hold: a number past a double's range
 * (`1e400` as Infinity, `1e-400` as 0), or a `!!timestamp` (a Date, which nothing shows), as with JSON.
 */
function keepAsWritten(doc: Document) {
	visit(doc, {
		Scalar: (_, node) => {
			const v = node.value;
			const lost =
				v instanceof Date
				|| (typeof v === 'number'
					&& (!Number.isFinite(v)
						|| (v === 0
							&& /[1-9]/.test((node.source ?? '').split(/[eE]/)[0]))));
			if (lost && node.source !== undefined) node.value = node.source;
		}
	});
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
 * Reads YAML 1.2 (core schema: dates stay strings, `yes` stays a string). A file of several
 * documents (`---`) reads as a list of them. A key a mapping repeats keeps its last value, as
 * JSON.parse does; `duplicates` lists them.
 */
export function readYaml(text: string): {
	value: unknown;
	duplicates: DuplicateKey[];
} {
	const docs = parseAllDocuments(text, {
		intAsBigInt: true,
		uniqueKeys: false
	});
	if (!Array.isArray(docs) || !docs.length)
		return { value: null, duplicates: [] };
	for (const d of docs) if (d.errors.length) throw d.errors[0];
	if (NOT_AS_WRITTEN.test(text)) docs.forEach(keepAsWritten);
	const values = docs.map(toJs);
	const several = values.length > 1;
	return {
		value: several ? values : values[0],
		duplicates: docs.flatMap((d, i) => yamlDuplicates(d, several ? [i] : []))
	};
}

export const parseYaml = (text: string): unknown => readYaml(text).value;

export const isYamlName = (name: string) => /\.ya?ml$/i.test(name);

/** Counts the documents (`---`) the text holds: parseYaml reads more than one as a list. */
export const yamlDocumentCount = (text: string) =>
	parseAllDocuments(text).length;

/**
 * Writes `value` as YAML text; with `documents`, a list's items as documents of their own, as parseYaml
 * read them. Long strings stay on one line.
 */
export function stringifyYaml(value: unknown, documents = false): string {
	const one = (v: unknown) => stringify(v, { lineWidth: 0 });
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
 * key; above a list item, that item. Keyed by path, as hints. A key inside list items describes
 * that field in every item (`$.orders[*].amount`), so a table's column heading shows it.
 */
export function yamlComments(text: string): Hints {
	const out: Hints = {};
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
