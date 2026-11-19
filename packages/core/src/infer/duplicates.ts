import { visit } from 'jsonc-parser';
import { isMap, isScalar, isSeq, type Document } from 'yaml';
import type { Path } from './hints';

/**
 * Describes a key written more than once in one object. Parsers keep the last and drop the rest without a
 * word: JSON.parse does, and YAML does once told to (parseYaml).
 */
export interface DuplicateKey {
	/** Gives the object's path; the key's own is this and `key`. */
	path: Path;
	key: string;
	/** Counts how many times the object holds it, 2 or more. */
	count: number;
}

/** Counts how many times `pattern` (global) matches, a slice at a time: one array of every match costs memory. */
function count(text: string, pattern: RegExp): number {
	const SLICE = 1 << 16;
	let n = 0;
	for (let i = 0; i < text.length; i += SLICE)
		n += text.slice(i, i + SLICE).match(pattern)?.length ?? 0;
	return n;
}

/**
 * Counts how many strings, keys included, the value holds: in its JSON text, each is two quotes. A
 * stack, not recursion: JSON.parse reads nesting deeper than the call stack allows.
 */
function stringsIn(value: unknown): number {
	let n = 0;
	const stack: unknown[] = [value];
	while (stack.length) {
		const v = stack.pop();
		if (Array.isArray(v)) {
			for (const item of v)
				if (typeof item === 'string') n++;
				else if (typeof item === 'object' && item !== null) stack.push(item);
		} else if (typeof v === 'object' && v !== null)
			for (const key in v) {
				n++;
				const item = (v as Record<string, unknown>)[key];
				if (typeof item === 'string') n++;
				else if (typeof item === 'object' && item !== null) stack.push(item);
			}
	}
	return n;
}

/**
 * Decides whether the text can't hold a repeated key: its quotes, less the escaped ones (`\"`), number
 * exactly two for each of the value's strings and keys, so no key, nor any value under one, was
 * dropped. On 20 MB (duplicates.bench.ts) the full scan takes 6-8x as long as JSON.parse,
 * this about 0.4x; counting colons instead (each key has one, strings' own counted in the
 * value) took 0.7-1x, as each string has to be searched. Comments (JSONC) add
 * quotes, a false alarm the full scan settles. `\\"` (a string ending in a backslash) would
 * pass for an escaped quote and hide a key: such text always gets the full scan.
 */
function provablyUnique(text: string, value: unknown): boolean {
	if (text.includes('\\\\"')) return false;
	const escaped = text.includes('\\"') ? count(text, /\\"/g) : 0;
	return count(text, /"/g) - escaped === 2 * stringsIn(value);
}

/** Holds each object's keys so far, and those already seen twice, in the order they first repeated. */
interface Frame {
	seen: Map<string, number>;
	repeated: Map<string, DuplicateKey>;
}

/**
 * Finds the keys `text`, JSON or JSONC that parsed to `value`, writes more than once in an object,
 * in the order they first repeat; paths start at `at`.
 */
export function jsonDuplicates(
	text: string,
	value: unknown,
	at: Path = []
): DuplicateKey[] {
	if (typeof value !== 'object' || value === null) return [];
	if (provablyUnique(text, value)) return [];
	const out: DuplicateKey[] = [];
	const frames: Frame[] = [];
	try {
		visit(
			text,
			{
				onObjectBegin: () => {
					frames.push({ seen: new Map(), repeated: new Map() });
				},
				onObjectEnd: () => {
					frames.pop();
				},
				onObjectProperty: (key, _offset, _length, _line, _column, path) => {
					const frame = frames[frames.length - 1];
					const count = (frame.seen.get(key) ?? 0) + 1;
					frame.seen.set(key, count);
					if (count < 2) return;
					const known = frame.repeated.get(key);
					if (known) known.count = count;
					else {
						const d = {
							path: [...at, ...path()],
							key,
							count
						};
						frame.repeated.set(key, d);
						out.push(d);
					}
				}
			},
			{ allowTrailingComma: true, disallowComments: false }
		);
	} catch {
		// Nesting deeper than the call stack: what was found by then.
	}
	return out;
}

/** Returns a scalar YAML key as toJS names its property; undefined for anything else. */
function keyText(v: unknown): string | undefined {
	if (v === null) return '';
	if (typeof v === 'string') return v;
	if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint')
		return String(v);
	return undefined;
}

/** Finds the repeated keys in a YAML document parsed with `uniqueKeys: false`; paths start at `at`. */
export function yamlDuplicates(doc: Document, at: Path = []): DuplicateKey[] {
	const out: DuplicateKey[] = [];
	const stack: { node: unknown; path: Path }[] = [
		{ node: doc.contents, path: at }
	];
	while (stack.length) {
		const { node, path } = stack.pop()!;
		const children: { node: unknown; path: Path }[] = [];
		if (isSeq(node))
			node.items.forEach((item, i) =>
				children.push({ node: item, path: [...path, i] })
			);
		else if (isMap(node)) {
			const counts = new Map<string, number>();
			for (const pair of node.items) {
				// The key toJS gives the value: a collection as a key has no path to name it by.
				if (!isScalar(pair.key)) continue;
				const key = keyText(pair.key.value);
				if (key === undefined) continue;
				counts.set(key, (counts.get(key) ?? 0) + 1);
				children.push({ node: pair.value, path: [...path, key] });
			}
			for (const [key, count] of counts)
				if (count > 1)
					out.push({
						path,
						key,
						count
					});
		}
		// Reversed onto the stack, so the document is read top to bottom.
		for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
	}
	return out;
}
