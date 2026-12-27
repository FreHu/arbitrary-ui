// Turns a parsed document into what the page shows: blocks -> masks -> select -> unwrap -> $ref.
// Every host and command goes through here so masking is consistent; select runs in a worker when needed.
import {
	mergeAui,
	resolveOptions,
	type AuiFile,
	type AuiOptions,
	type Path
} from './aui';
import { isPlainObject, valueAt } from './guards';
import { runQuery, type Match, type QueryResult } from './jsonpath';
import { isMarkdownName, MarkdownDoc, parseMarkdown } from './markdown';
import { writtenMasked } from './masked-text';
import { placeBlockOptions } from './markdown/markdown-options';
import { normalize } from './formats/normalize';
import { normalizeRefs } from './schema/refs';
import { comparedByName } from './shape';
import { maskValue, REDACTED } from './values/mask';
import { placeCellLooks, rowsFound } from './place-cell-looks';

/** Holds what the select option leaves to show, and where it sits in the document. */
export interface ShownPart {
	value: unknown;
	/** Says where `value` sits in the document; unset for several matches, a list of its own. */
	path?: Path;
	/** Counts the matches, where a query picked the part. */
	count?: number;
}

/** Holds a document as the views read it: wrappers off, and each `$id`'s target for a `$ref` to find. */
export interface Readied {
	value: unknown;
	ids: Map<string, unknown>;
}

/**
 * Returns the options with a markdown file's block names (`$.blocks.sales`) turned into the blocks' places
 * (P). `path`: where `value` sits in the document the options name.
 */
export const placedOptions = (
	value: unknown,
	auiOptions: AuiOptions,
	path: Path = []
) =>
	value instanceof MarkdownDoc
		? placeBlockOptions(auiOptions, value, path)
		: auiOptions;

/**
 * Returns what a query runs on: the value, or a markdown file's parts as the app walks them
 * (`$.blocks[2].rows[0].day`), a plain object a query can reach.
 */
export const queried = (value: unknown): unknown =>
	value instanceof MarkdownDoc
		? { frontMatter: value.frontMatter, blocks: value.blocks }
		: value;

/**
 * Runs `query` on `value` as masked (S), so a filter compares what a reader given the masks has; a markdown
 * file's on its parts (see queried). `path` as in masked. Each match holds its value as read, for what
 * masks it or previews the mask.
 */
export const selectMatches = (
	value: unknown,
	query: string,
	auiOptions: AuiOptions | undefined,
	path: Path = []
): QueryResult =>
	matchesAsRead(
		runQuery(queried(masked(value, auiOptions, path)), query),
		value
	);

/** Swaps each match's value for the one `value` holds at its path. */
export function matchesAsRead(
	result: QueryResult,
	value: unknown
): QueryResult {
	if ('error' in result) return result;
	const doc = queried(value);
	return {
		matches: result.matches.map((m) => ({
			path: m.path,
			value: valueAt(doc, m.path) ?? m.value
		}))
	};
}

/**
 * Masks `value` as the options say, where it sits at `path` in the document they name (M); placed
 * for a markdown file. `value` itself where nothing is masked. Where it is a comparison, or holds one, two
 * values of a field that differ don't look the same.
 */
export const masked = (
	value: unknown,
	auiOptions: AuiOptions | undefined,
	path: Path = []
): unknown =>
	(path.length ? undefined : textsMasked(value, auiOptions))
	?? maskValue(value, auiOptions, path, (v, at) => compares(v, at, auiOptions));

/**
 * Tells whether masks cover any value of `value`, masked already or not: an exported page holds only the masks.
 * `path` as in masked.
 */
export function holdsMasked(
	value: unknown,
	auiOptions: AuiOptions | undefined,
	path: Path = []
): boolean {
	if (!Object.values(auiOptions ?? {}).some((o) => o.mask)) return false;
	let any = false;
	maskValue(value, auiOptions, path, undefined, () => (any = true));
	return any || (!path.length && masked(value, auiOptions) !== value);
}

/**
 * Gives the options left of a document its mask on `$` hides whole: the mask, and the heading its writer gave it.
 * The rest names columns, items and values nobody sees. Undefined where no mask hides the whole.
 */
export function wholeMasked(auiOptions: AuiOptions): AuiOptions | undefined {
	const { mask, heading } = auiOptions.$ ?? {};
	return mask && { $: { mask, ...(heading !== undefined && { heading }) } };
}

/** Tells whether the value at `path` shows as a comparison of its own values: by its `view`, or by their names. */
function compares(
	value: unknown,
	path: Path,
	auiOptions: AuiOptions | undefined
): boolean {
	if (!isPlainObject(value) || Object.keys(value).length < 2) return false;
	const view = (path.length ? resolveOptions(auiOptions, path) : auiOptions?.$)
		?.view;
	if (view && view !== 'auto') return view === 'pivot' || view === 'diff';
	return comparedByName(value);
}

/**
 * Masks the two texts a comparison of text files shows (`"view": "diff"` over two strings, each under
 * its file's key), each as written (maskedPair): masked as values, a markdown file's front matter and
 * table cells would stay in the clear inside its text. A pair with nothing masked comes back as it is;
 * undefined for any other value.
 */
function textsMasked(
	value: unknown,
	auiOptions: AuiOptions | undefined
): unknown {
	const pair = textsCompared(value, auiOptions);
	if (!pair) return undefined;
	const texts = maskedPair(pair, auiOptions);
	return texts.every((text, i) => text === pair[i].text)
		? value
		: Object.fromEntries(texts.map((text, i) => [pair[i].key, text]));
}

/** Gives the two texts a comparison of text files shows, each under its file's key; undefined for any other value. */
function textsCompared(
	value: unknown,
	auiOptions: AuiOptions | undefined
): { key: string; text: string; markdown: boolean }[] | undefined {
	const root = auiOptions?.$;
	if (root?.view !== 'diff' || !isPlainObject(value)) return undefined;
	const entries = Object.entries(value);
	if (entries.length !== 2) return undefined;
	const markdown =
		typeof root.language === 'string'
		&& isMarkdownName(`text.${root.language}`);
	const texts = entries.flatMap(([key, text]) =>
		typeof text === 'string' ? [{ key, text, markdown }] : []
	);
	return texts.length === 2 ? texts : undefined;
}

/** Gives the two texts compared as a mask names their parts, a markdown file read; undefined for any other value. */
export const comparedTexts = (
	value: unknown,
	auiOptions: AuiOptions
): Record<string, unknown> | undefined => {
	const pair = textsCompared(value, auiOptions);
	return (
		pair
		&& Object.fromEntries(
			pair.map((t) => [t.key, t.markdown ? parseMarkdown(t.text) : t.text])
		)
	);
};

/**
 * Masks the texts of files compared, each under its `key` in the document the options name. A markdown
 * file's parts are masked as the app masks them, each written over its place in the text (writtenMasked).
 * Any other text has no parts: a mask on it (`$`, or its key) masks it whole. A text with nothing masked
 * comes back as it was. Values that differ between them don't look the same.
 */
export function maskedPair(
	texts: readonly { key: string; text: string; markdown: boolean }[],
	auiOptions: AuiOptions | undefined
): string[] {
	const written = texts.map((t) => t.text);
	if (!auiOptions) return written;
	// The comparison's `$` holds both texts: a mask there masks each whole.
	const whole = auiOptions.$?.mask;
	const values = texts.map((t): unknown =>
		t.markdown && !whole ? parseMarkdown(t.text) : t.text
	);
	const placed = whole
		? { '$[]': { mask: whole } }
		: values.reduce<AuiOptions>(
				(o, value, i) => placedOptions(value, o, [texts[i].key]),
				auiOptions
			);
	const shown = maskValue(
		Object.fromEntries(texts.map((t, i) => [t.key, values[i]])),
		placed,
		[],
		(_, at) => !at.length
	) as Record<string, unknown>;
	return texts.map(({ key, text }, i) => {
		const value = values[i];
		const now = shown[key];
		if (now === value) return text;
		if (!(now instanceof MarkdownDoc) || !(value instanceof MarkdownDoc))
			return typeof now === 'string' ? now : REDACTED;
		return writtenMasked(text, value, now);
	});
}

/**
 * Gives each match as the document masked whole holds it: `path` is where `value` sits, a match's path is
 * inside it. `auiOptions` unset leaves them as read.
 */
export function maskedMatches(
	value: unknown,
	path: Path,
	matches: readonly Match[],
	auiOptions: AuiOptions | undefined
): Match[] {
	const whole = queried(masked(value, auiOptions, path));
	return matches.map((m) => ({
		path: [...path, ...m.path],
		value: valueAt(whole, m.path)
	}));
}

/**
 * Picks what shows of `value` (S, M): the whole of it masked, or what the select option's query
 * found in it, each match masked by its place. One match shows where it is in the document;
 * several as a list of their own, masked again by the list's own paths (`$[*].email`). `path` is
 * where `value` sits in the document. `matches` unset: no query. `auiOptions` unset: unmasked,
 * for the values as read.
 */
export function shownPart(
	value: unknown,
	path: Path,
	matches: readonly Match[] | undefined,
	auiOptions: AuiOptions | undefined
): ShownPart {
	if (!matches) return { value: masked(value, auiOptions, path), path };
	const found = maskedMatches(value, path, matches, auiOptions);
	if (found.length === 1)
		return { value: found[0].value, path: found[0].path, count: 1 };
	return {
		value: masked(
			found.map((m) => m.value),
			auiOptions
		),
		count: found.length
	};
}

/**
 * Makes a value what the views show (N, R): GraphQL connections and .NET `$values` wrappers become
 * plain lists, `$ref`s resolve against the result. A markdown file is left as it is: its data blocks
 * are each read so on their own (MarkdownData), and its tables are rows as written, which unwrapping
 * would turn into something else (a table whose `name` column is unique reads as an object).
 */
export function readied(value: unknown): Readied {
	if (value instanceof MarkdownDoc)
		return { value, ids: new Map<string, unknown>() };
	if (typeof value !== 'object' || value === null)
		return normalizeRefs(normalize(value));
	let made = READIED.get(value);
	if (!made) READIED.set(value, (made = normalizeRefs(normalize(value))));
	return made;
}

/** Remembers what each document reads as for the views: a host asks (isUnwrapped) before the page draws it. */
const READIED = new WeakMap<object, Readied>();

/** Tells whether the views show the document otherwise than it is written: unwrapped, or its `$ref`s resolved. */
export const isUnwrapped = (value: unknown): boolean =>
	readied(value).value !== value;

/** Holds a document as shown: the part with its masks, and that part as the views read it. */
export interface AsShown extends ShownPart {
	doc: Readied;
	/** Holds the options with a markdown file's block names placed. */
	auiOptions: AuiOptions;
}

/**
 * Turns a parsed document into what the page shows (P, S, M, N, R). `path`: where `value` sits in the
 * document the options name. `matches`: what the select option's query found, when it ran.
 */
export function asShown(
	value: unknown,
	auiOptions: AuiOptions,
	{ path = [], matches }: { path?: Path; matches?: readonly Match[] } = {}
): AsShown {
	const placed = placedOptions(value, auiOptions);
	const part = shownPart(value, path, matches, placed);
	return { ...part, doc: readied(part.value), auiOptions: placed };
}

/** Removes `select` on `$` from the options: what carries the selected part mustn't select again. */
export function withoutSelect(auiOptions: AuiOptions): AuiOptions {
	const root = auiOptions.$;
	if (root?.select === undefined) return auiOptions;
	const rest = { ...root };
	delete rest.select;
	return { ...auiOptions, $: rest };
}

/**
 * Gives what an export carries: the selected part, masked, with options that don't select again.
 * `matches` unset: no query ran, or one that failed, which the page says again when it opens. None
 * found: nothing to carry, and the query left for the page to say so. `under` holds what lies beneath the options,
 * where a file says how its cells show.
 */
export function exportedPart(
	value: unknown,
	auiOptions: AuiOptions,
	path: Path,
	matches: readonly Match[] | undefined,
	under?: AuiOptions
): {
	value: unknown;
	path?: Path;
	/** Says where each match sits, where the value is a list of several. */
	listed?: Path[];
	/** Says the value is what a query found, the rest of the document left behind. */
	selected?: boolean;
	auiOptions: AuiOptions;
} {
	const whole = wholeMasked(auiOptions);
	if (matches && !matches.length)
		return { value: null, auiOptions: whole ?? auiOptions };
	const part = shownPart(
		placeCellLooks(value, path, under, auiOptions),
		path,
		matches,
		auiOptions
	);
	// Rows a query found have no place in their sheet to take their looks from: the page carries them.
	const found =
		matches && !part.path && !whole && Array.isArray(part.value)
			? rowsFound(
					part.value,
					matches.map((m) => [...path, ...m.path]),
					under
				)
			: undefined;
	const carried = matches ? withoutSelect(auiOptions) : auiOptions;
	return {
		value: found?.rows ?? part.value,
		...(matches && { selected: true }),
		// Hidden whole, the part has no place to tell of either.
		...(part.path && !whole && { path: part.path }),
		...(!part.path
			&& !whole && { listed: matches?.map((m) => [...path, ...m.path]) }),
		auiOptions:
			whole
			?? (found
				? (mergeAui([found.options, carried] as AuiFile[]) as AuiOptions)
				: carried)
	};
}
