// Finds what an aui file can name in a document: its field names, their paths as options
// write them, and the values a field holds, for an editor to offer as they're typed.
import { pathInEntry } from './file-settings';
import { stringify } from './json';
import { getLocation } from 'jsonc-parser';
import { EACH, parsePattern, pathPattern, type Path } from './aui';
import type { Field } from './structure';

/** Describes a key an editor may offer: a field's name, which matches at any depth, or a path. */
export interface KeySuggestion {
	key: string;
	kind: 'name' | 'path';
}

/** Limits the keys offered: a document with thousands of fields gets its first ones. */
const MAX_KEYS = 500;
/** Limits the values offered for one field: the most frequent ones. */
const MAX_VALUES = 100;

/** Lists a document's field names, then the paths to its fields, each in the order first met. */
export function keySuggestions(root: Field): KeySuggestion[] {
	const names = new Set<string>();
	const paths: string[] = [];
	const walk = (f: Field, path: Path) => {
		if (paths.length >= MAX_KEYS) return;
		if (f.list) walk(f.list.item, [...path, EACH]);
		if (!f.object) return;
		for (const [k, sub] of f.object.fields) {
			names.add(k);
			paths.push(pathPattern([...path, k]));
			walk(sub, [...path, k]);
		}
	};
	walk(root, []);
	return [
		...[...names]
			.slice(0, MAX_KEYS)
			.map((key) => ({ key, kind: 'name' as const })),
		...paths.slice(0, MAX_KEYS).map((key) => ({ key, kind: 'path' as const }))
	];
}

/**
 * Lists the values the fields an option key names hold, most frequent first: a bare name's fields
 * anywhere in the document, or a path's. Text and numbers only; empty when the key names none.
 */
export function valueSuggestions(root: Field, key: string): string[] {
	const fields: Field[] = [];
	const segments = parsePattern(key);
	if (segments) {
		let at: Field | undefined = root;
		for (const s of segments) {
			if (!at) break;
			at =
				s === '*' || /^\d+$/.test(s)
					? at.list?.item
					: (at.object?.fields.get(s) ?? at.map?.value);
		}
		if (at) fields.push(at);
	} else {
		const walk = (f: Field) => {
			if (f.list) walk(f.list.item);
			if (f.map) walk(f.map.value);
			for (const [k, sub] of f.object?.fields ?? []) {
				if (k === key) fields.push(sub);
				walk(sub);
			}
		};
		walk(root);
	}
	const counts = new Map<string, number>();
	for (const f of fields)
		for (const [v, n] of f.values.top ?? [])
			counts.set(v, (counts.get(v) ?? 0) + n);
	return [...counts]
		.sort((a, b) => b[1] - a[1])
		.slice(0, MAX_VALUES)
		.map(([v]) => v);
}

/** Lists the options of an option whose own keys are the field's values (`"tones": { "paid": "good" }`). */
const KEYED_BY_VALUE = new Set(['values', 'tones', 'icons']);

/**
 * Describes where a key is being typed in an aui file: a field's key at the top
 * (`{ "am|` ) or of an entry of its `files`, or one of a field's values under `values`, `tones` or `icons`. `from`..`to` is
 * the text typed so far, inside its quotes when it has them.
 */
export type KeyPlace = { from: number; to: number; quoted: boolean } & (
	| { kind: 'field' }
	| { kind: 'value'; field: string }
);

/** Finds whether the cursor at `offset` in an aui file's text is where a key goes, and which. */
export function keyPlaceAt(text: string, offset: number): KeyPlace | undefined {
	const at = getLocation(text, offset);
	if (!at.isAtPropertyKey) return undefined;
	const node = at.previousNode;
	const typed =
		node?.type === 'property' || node?.type === 'string'
			? { from: node.offset + 1, to: offset, quoted: true }
			: { from: offset, to: offset, quoted: false };
	const path = pathInEntry(at.path);
	if (path.length === 1) return { kind: 'field', ...typed };
	if (path.length === 3 && KEYED_BY_VALUE.has(String(path[1])))
		return { kind: 'value', field: String(path[0]), ...typed };
	return undefined;
}

/** Writes a key as it goes in at a key place: inside its quotes, or quoted whole where none are typed. */
export function keyText(key: string, place: KeyPlace): string {
	const quoted = stringify(key);
	return place.quoted ? quoted.slice(1, -1) : quoted;
}
