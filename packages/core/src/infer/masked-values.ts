// Writes masked values over their own places in a JSON, JSONC or YAML text, the rest kept byte for byte: comments,
// spacing, quotes, anchors. Found by walking the text once beside the value it reads as. as-shown.ts decides
// what is masked, and who writes a text here reads it again to prove it (input/masked-file.ts).
import { visit } from 'jsonc-parser';
import {
	isMap,
	isScalar,
	isSeq,
	stringify as stringifyYaml,
	type Document,
	type Node
} from 'yaml';
import {
	isMergeKey,
	unaliased,
	yamlKeyName,
	yamlPairs
} from './formats/yaml-keys';
import { isPlainObject } from './guards';
import { stringify } from './json';
import { yamlDocs } from './locate';
import { withWritten, type Written } from './masked-text';

/**
 * Writes over `text`, which reads as `value`, each value masking changed in `shown`. Undefined where one has no
 * place of its own: YAML that uses it under another name without a mask too.
 */
export function maskedValues(
	text: string,
	value: unknown,
	shown: unknown,
	format: 'json' | 'yaml'
): string | undefined {
	const edits =
		format === 'json'
			? jsonMasks(text, value, shown)
			: yamlMasks(text, value, shown);
	return edits && withWritten(text, edits);
}

/** Tells whether `a` and `b` are both lists or both objects: what masking changed is inside them. */
const bothHold = (a: unknown, b: unknown) =>
	(Array.isArray(a) && Array.isArray(b))
	|| (isPlainObject(a) && isPlainObject(b));

/** Gives the value at `key` of a list or an object. */
const at = (holder: unknown, key: string | number): unknown =>
	(holder as Record<string | number, unknown>)[key];

/** Finds what to write in a JSON text; undefined where it doesn't match the value. */
function jsonMasks(
	text: string,
	value: unknown,
	shown: unknown
): Written[] | undefined {
	const edits: Written[] = [];
	let failed = false;
	/** Holds each list and object around the place read, and the key or index of what comes next in it. */
	const around: { a: unknown; b: unknown; key: string | number }[] = [];
	/** Holds a list or object masked whole: where it starts, and how deep in it the place read is. */
	let whole: { start: number; depth: number; by: string } | undefined;
	const next = (): [unknown, unknown] => {
		const holder = around.at(-1);
		if (!holder) return [value, shown];
		const { a, b, key } = holder;
		if (typeof key === 'number') holder.key = key + 1;
		return [at(a, key), at(b, key)];
	};
	const begin = (start: number, key: string | number) => {
		if (whole) {
			whole.depth++;
			return;
		}
		const [a, b] = next();
		if (a === b || bothHold(a, b)) around.push({ a, b, key });
		else whole = { start, depth: 1, by: stringify(b) };
	};
	const end = (start: number, length: number) => {
		if (!whole) around.pop();
		else if (!--whole.depth) {
			edits.push({ start: whole.start, end: start + length, by: whole.by });
			whole = undefined;
		}
	};
	const bom = text.startsWith('\uFEFF') ? 1 : 0;
	visit(
		text.slice(bom),
		{
			onObjectBegin: (offset) => begin(offset, ''),
			onArrayBegin: (offset) => begin(offset, 0),
			onObjectEnd: end,
			onArrayEnd: end,
			onObjectProperty: (key) => {
				if (!whole) around.at(-1)!.key = key;
			},
			onLiteralValue: (_, start, length) => {
				if (whole) return;
				const [a, b] = next();
				if (a !== b)
					edits.push({ start, end: start + length, by: stringify(b) });
			},
			onError: () => {
				failed = true;
			}
		},
		{ allowTrailingComma: true, disallowComments: false }
	);
	if (failed) return undefined;
	return bom
		? edits.map(({ start, end, by }) => ({
				start: start + bom,
				end: end + bom,
				by
			}))
		: edits;
}

/** Finds what to write in a YAML text; undefined where a masked value has no place of its own. */
function yamlMasks(
	text: string,
	value: unknown,
	shown: unknown
): Written[] | undefined {
	const docs = yamlDocs(text);
	const edits: Written[] = [];
	for (const [i, doc] of docs.entries()) {
		const [a, b] =
			docs.length > 1 ? [at(value, i), at(shown, i)] : [value, shown];
		const found = new YamlMasks(text, doc).find(a, b);
		if (!found) return undefined;
		for (const [node, mask] of found) edits.push(yamlWritten(text, node, mask));
	}
	return edits;
}

/** Walks a YAML document beside the value it reads as, for the nodes masks go over. */
class YamlMasks {
	readonly #doc: Document;
	/** Says a node may be used in several places: then those without a mask are walked too. */
	readonly #shared: boolean;
	readonly #masks = new Map<Node, string>();
	/** Holds the nodes a place without a mask uses. */
	readonly #kept = new Set<Node>();
	#failed = false;

	constructor(text: string, doc: Document) {
		this.#doc = doc;
		this.#shared = text.includes('&');
	}

	/** Gives each node to write over with its mask; undefined where one is used with that mask and without. */
	find(a: unknown, b: unknown): Map<Node, string> | undefined {
		this.#walk(this.#doc.contents, a, b);
		const clash = [...this.#masks.keys()].some((n) => this.#kept.has(n));
		return this.#failed || clash ? undefined : this.#masks;
	}

	#walk(of: unknown, a: unknown, b: unknown) {
		if (a === b) {
			if (this.#shared) this.#keep(of);
			return;
		}
		const node = unaliased(of, this.#doc);
		if (!node) this.#failed = true;
		else if (bothHold(a, b))
			for (const [key, child] of this.#children(node)) {
				if (Object.hasOwn(a as object, key))
					this.#walk(child, at(a, key), at(b, key));
				else this.#failed = true;
			}
		else if (
			typeof b !== 'string'
			|| (this.#masks.has(node) && this.#masks.get(node) !== b)
		)
			this.#failed = true;
		else this.#masks.set(node, b);
	}

	/** Notes that a place without a mask uses a node and all in it. */
	#keep(of: unknown) {
		const node = unaliased(of, this.#doc);
		if (!node || this.#kept.has(node)) return;
		this.#kept.add(node);
		for (const [, child] of this.#children(node)) this.#keep(child);
	}

	/** Lists what a list or a map holds, with what a merge brings into it. */
	#children(node: Node): [string | number, unknown][] {
		if (isSeq(node)) return node.items.map((item, i) => [i, item]);
		if (!isMap(node)) return [];
		if (node.items.some((p) => isMergeKey(p.key)))
			return [...yamlPairs(node, this.#doc)].map(([k, p]) => [k, p.value]);
		return node.items.map((p) => [yamlKeyName(p.key), p.value]);
	}
}

/** Writes `mask` over a node, its anchor and tag kept: in the quotes the value has, else in quotes where it needs them. */
function yamlWritten(text: string, node: Node, mask: string): Written {
	const [start, last] = node.range!;
	const kind = isScalar(node) ? node.type : undefined;
	if (kind === 'QUOTE_DOUBLE') return { start, end: last, by: stringify(mask) };
	if (kind === 'QUOTE_SINGLE' && !/[\r\n]/.test(mask))
		return { start, end: last, by: `'${mask.replaceAll("'", "''")}'` };
	// A block text and a list or map over lines take in the line breaks after them.
	const end = start + text.slice(start, last).trimEnd().length;
	// One that starts a line may stand no deeper than the key it is under, where a text must.
	const lineStart = text.lastIndexOf('\n', start - 1) + 1;
	const deeper =
		(isMap(node) || isSeq(node))
		&& !node.flow
		&& !text.slice(lineStart, start).trim();
	return { start, end, by: (deeper ? '  ' : '') + plainYaml(mask) };
}

/** Writes a text for YAML on one line, in quotes where bare it would read otherwise, in a list in brackets too. */
function plainYaml(text: string): string {
	const plain = /[,[\]{}]/.test(text)
		? ''
		: stringifyYaml(text, { lineWidth: 0 }).trimEnd();
	return !plain || /[\r\n]/.test(plain) ? stringify(text) : plain;
}
