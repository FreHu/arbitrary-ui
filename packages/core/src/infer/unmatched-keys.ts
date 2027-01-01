// Finds the keys of an aui file that match nothing in the data: a field name no field has, a path
// that leads nowhere. Their options then do nothing, and nothing else says so.
import {
	bareName,
	matches,
	nameAt,
	parsePattern,
	type AuiOptions,
	type FieldOptions,
	type Path
} from './aui';
import { own } from './record';
import { mapChildren } from './children';
import { rowLists } from './diff';
import { isPlainObject, valueAt } from './guards';
import { MarkdownDoc } from './markdown';
import { markdownPlaces } from './markdown/markdown-options';
import { convertedKey } from './values/convert';
import { openedText } from './values/mask';
import { unknownNames, type UnknownName } from './closest-name';

/**
 * Gives every place of `value` an option can name, as maskValue walks it: what a text of JSON holds is at the text's
 * place, as the page opens it. `texts` false leaves those closed.
 */
export function* placesIn(
	value: unknown,
	path: Path,
	texts = true,
	depth = 0
): Generator<Path> {
	if (depth > 500) return;
	if (value instanceof MarkdownDoc) {
		yield* placeAndIn(
			value.frontMatter,
			[...path, 'frontMatter'],
			texts,
			depth
		);
		for (const [i, b] of value.blocks.entries()) {
			const at = [...path, 'blocks', i];
			yield at;
			if (b.kind === 'data')
				yield* placeAndIn(b.value, [...at, 'value'], texts, depth);
			else if (b.kind === 'table')
				yield* placeAndIn(b.rows, [...at, 'rows'], texts, depth);
			else if (b.kind === 'text') yield [...at, 'text'];
		}
	} else if (Array.isArray(value))
		for (const [i, x] of value.entries())
			yield* placeAndIn(x, [...path, i], texts, depth);
	else if (isPlainObject(value))
		for (const [k, x] of Object.entries(value))
			yield* placeAndIn(x, [...path, k], texts, depth);
}

/** Lists where a document has markdown files: itself, the sides of a comparison, and those in a markdown file. */
export function markdownIn(value: unknown): Path[] {
	if (value instanceof MarkdownDoc) return markdownPlaces(value);
	if (!isPlainObject(value)) return [];
	return Object.entries(value).flatMap(([k, v]) =>
		v instanceof MarkdownDoc ? markdownPlaces(v, [k]) : []
	);
}

/** Gives a place and those inside what is there. */
function* placeAndIn(
	v: unknown,
	path: Path,
	texts: boolean,
	depth: number
): Generator<Path> {
	yield path;
	const opened =
		texts && typeof v === 'string' ? openedText(v)?.parts : undefined;
	for (const x of opened ?? [v]) yield* placesIn(x, path, texts, depth + 1);
}

/** Gives `value` with each text of JSON in it opened, as the page shows it: a token as its payload. */
export const textsOpened = (value: unknown): unknown => {
	const opened = typeof value === 'string' && openedText(value);
	return mapChildren(opened ? opened.parts[0] : value, textsOpened);
};

/** Lists the columns the options add, which a key may name as it names a field: computed and converted ones. */
export function addedNames(auiOptions: AuiOptions): Set<string> {
	const out = new Set<string>();
	for (const [key, options] of Object.entries(auiOptions)) {
		for (const name of Object.keys(options.compute ?? {})) out.add(name);
		// A column read from inside another: `customer.name`.
		for (const name of options.columns ?? [])
			if (/\.|\[\]/.test(name)) out.add(name);
		if (options.convert) {
			const name = parsePattern(key)?.at(-1) ?? bareName(key)!.name;
			out.add(convertedKey(name, options.convert));
		}
	}
	return out;
}

/** Lists the options that say how the file's own texts read, before the page opens a text inside one. */
const READ_FIRST: ReadonlySet<string> = new Set([
	'separator',
	'sourceDecimalSeparator'
]);

/** Tells whether what is set on a key acts inside a text of JSON too: any option but those of READ_FIRST. */
const reachesTexts = (options: FieldOptions | undefined) => {
	const set = Object.keys(options ?? {});
	return !set.length || set.some((o) => !READ_FIRST.has(o));
};

/**
 * Lists the keys among `keys` that match nothing in `value`: a field name no field has, and a path
 * that leads nowhere, each with the closest field name. A field inside a text of JSON counts, unless
 * nothing set on the key acts there (READ_FIRST). A column the options add (`auiOptions`, as
 * they apply) counts as a field. `"$"` always matches. Looks at `most` places, and says nothing where a
 * document has more and a key matched none of those.
 */
export function unmatchedKeys(
	keys: Iterable<string>,
	value: unknown,
	auiOptions: AuiOptions,
	most = Infinity
): UnknownName[] {
	const all = [...keys];
	const inTexts = new Set(all.filter((k) => reachesTexts(own(auiOptions, k))));
	const found = new Map(
		[true, false].flatMap((texts) =>
			unmatchedAmong(
				all.filter((k) => inTexts.has(k) === texts),
				value,
				auiOptions,
				texts,
				most
			).map((u) => [u.name, u])
		)
	);
	return all.flatMap((k) => {
		const u = found.get(k) ?? found.get(k.trim());
		return u ? [u] : [];
	});
}

/**
 * Gives the columns of two lists compared where they show as one table (`view: diff`): a column's own options stand at
 * its place in that table, which is in neither list.
 */
function* diffColumnsIn(
	value: unknown,
	auiOptions: AuiOptions
): Generator<Path> {
	for (const [key, { view }] of Object.entries(auiOptions)) {
		const at = view === 'diff' && parsePattern(key);
		const lists = at && rowLists(valueAt(value, at));
		if (!lists) continue;
		const rows = [...lists[1], ...lists[3]];
		for (const name of new Set(rows.flatMap(Object.keys)))
			yield [...at, 0, name];
	}
}

/** Lists the unmatched among keys that all reach into texts of JSON, or none (`texts`). */
function unmatchedAmong(
	keys: readonly string[],
	value: unknown,
	auiOptions: AuiOptions,
	texts: boolean,
	most: number
): UnknownName[] {
	const added = addedNames(auiOptions);
	const known = new Set(added);
	const names = new Set<string>();
	let paths: { key: string; segments: string[]; toParent: boolean }[] = [];
	for (const key of keys) {
		const segments = parsePattern(key);
		if (!segments) names.add(bareName(key)!.name);
		else if (segments.length)
			paths.push({ key, segments, toParent: segments.length === 1 });
	}
	for (const name of added) names.delete(name);
	if (paths.length)
		for (const column of diffColumnsIn(value, auiOptions))
			paths = paths.filter((p) => !matches(p.segments, column));
	const markdownAt = markdownIn(value);
	let seen = 0;
	for (const path of placesIn(value, [], texts)) {
		if ((!names.size && !paths.length) || ++seen > most) return [];
		const name = nameAt(path, markdownAt);
		if (name !== undefined && !known.has(name)) {
			known.add(name);
			names.delete(name);
		}
		let matched = false;
		for (const p of paths) {
			const over = p.segments.length - path.length;
			if (over === 0) matched ||= matches(p.segments, path);
			else if (over === 1 && !p.toParent)
				p.toParent = matches(p.segments.slice(0, -1), path);
		}
		if (matched) paths = paths.filter((p) => !matches(p.segments, path));
	}
	return [
		...unknownNames([...names], known),
		// A path to a column the options add: what leads to its table is in the data.
		...paths
			.filter((p) => !p.toParent || !added.has(p.segments.at(-1)!))
			.map(({ key, segments, toParent }) => ({
				name: key,
				...pathSuggestion(key, segments.at(-1), toParent, known)
			}))
	];
}

/**
 * Gives the path to the closest field, where the path leads up to the last field and the key writes
 * that field plainly at its end (`$.rows[].amont` → `$.rows[].Amount`); else nothing.
 */
function pathSuggestion(
	key: string,
	last: string | undefined,
	toParent: boolean,
	known: ReadonlySet<string>
): { suggestion?: string } {
	const written = key.trimEnd();
	if (!toParent || last === undefined || !written.endsWith(last)) return {};
	const [hit] = unknownNames([last], known);
	return hit?.suggestion === undefined
		? {}
		: { suggestion: written.slice(0, -last.length) + hit.suggestion };
}
