// Turns a parsed document into what the page shows of it, in the order every host and command
// follows: markdown blocks named in the options placed (P), the select option's query run on the
// values as read (S), the masks applied at each part's place in the document (M), then wrappers
// unwrapped (N) and `$ref`s resolved, keeping their targets by id (R).
//
// Two texts compared (`"view": "diff"`) are masked as written (maskedText), so a markdown file's
// front matter and tables mask in the text itself.
//
// Preview, an exported page, the zipped files, the markdown embeds and every command that prints
// what the page shows go through here, so a mask can't apply in one and not another. Lint holds
// maskValue, normalize and normalizeRefs to this module.
//
// Select runs before the masks: a query on a masked field (`[?@.email=='ann@x.com']`) finds what
// it finds in the app, and an export carries the same part. Where a page runs it, the query runs
// in a worker (a hostile regex in a filter), so this module takes its matches rather than running it.
import { type AuiOptions, type Path } from './aui';
import { isPlainObject, valueAt } from './guards';
import { runQuery, type Match, type QueryResult } from './jsonpath';
import { isMarkdownName, MarkdownDoc, parseMarkdown } from './markdown';
import { writtenMasked } from './masked-text';
import { placeBlockOptions } from './markdown/markdown-options';
import { normalize } from './formats/normalize';
import { normalizeRefs } from './schema/refs';
import { maskOne, maskValue, REDACTED } from './values/mask';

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

/** Runs `query` on the values as read (S); a markdown file's on its parts (see queried). */
export const selectMatches = (value: unknown, query: string): QueryResult =>
	runQuery(queried(value), query);

/**
 * Masks `value` as the options say, where it sits at `path` in the document they name (M); placed
 * for a markdown file. `value` itself where nothing is masked.
 */
export const masked = (
	value: unknown,
	auiOptions: AuiOptions | undefined,
	path: Path = []
): unknown => {
	const shown = maskValue(value, auiOptions, path);
	return path.length ? shown : maskedTexts(shown, auiOptions);
};

/**
 * Masks the two texts a comparison of text files shows (`"view": "diff"` over two strings, each under
 * its file's key), each as written (maskedText): masked as values, a markdown file's front matter and
 * table cells would stay in the clear inside its text. A pair with nothing masked comes back as it is.
 */
function maskedTexts(
	value: unknown,
	auiOptions: AuiOptions | undefined
): unknown {
	const root = auiOptions?.$;
	if (root?.view !== 'diff' || !isPlainObject(value)) return value;
	const entries = Object.entries(value);
	if (entries.length !== 2 || !entries.every(([, v]) => typeof v === 'string'))
		return value;
	const markdown =
		typeof root.language === 'string'
		&& isMarkdownName(`text.${root.language}`);
	const texts = entries.map(([key, text]) => [
		key,
		maskedText(text as string, key, markdown, auiOptions)
	]);
	return texts.every(([, text], i) => text === entries[i][1])
		? value
		: Object.fromEntries(texts);
}

/**
 * Masks text file `text`, which sits under `key` in the document the options name (a compared file's
 * key). A markdown file's parts are masked as the app masks them, each written over its place in the
 * text (writtenMasked). Any other text has no parts: a mask on it (`$`, or its key) masks it whole.
 * A text with nothing masked comes back as it was.
 */
export function maskedText(
	text: string,
	key: string,
	markdown: boolean,
	auiOptions: AuiOptions | undefined
): string {
	if (!auiOptions) return text;
	// The comparison's `$` holds both texts: a mask there masks each whole.
	const whole = auiOptions.$?.mask;
	if (whole) return text && maskOne(text, whole);
	const value: unknown = markdown ? parseMarkdown(text) : text;
	const shown = (
		maskValue(
			{ [key]: value },
			placedOptions(value, auiOptions, [key])
		) as Record<string, unknown>
	)[key];
	if (shown === value) return text;
	if (!(shown instanceof MarkdownDoc) || !(value instanceof MarkdownDoc))
		return typeof shown === 'string' ? shown : REDACTED;
	return writtenMasked(text, value, shown);
}

/**
 * Masks each match by its place in the document: `path` is where `value` sits, a match's path is
 * inside it. A markdown file's matches are read from the file masked whole, since a table's
 * markup and its rows only mask together. `auiOptions` unset leaves them as read.
 */
export function maskedMatches(
	value: unknown,
	path: Path,
	matches: readonly Match[],
	auiOptions: AuiOptions | undefined
): Match[] {
	const within = matches.map((m) => ({ ...m, path: [...path, ...m.path] }));
	if (!auiOptions) return within;
	if (!(value instanceof MarkdownDoc))
		return within.map((m) => ({
			...m,
			value: maskValue(m.value, auiOptions, m.path)
		}));
	const whole = queried(maskValue(value, auiOptions, path));
	return within.map((m, i) => ({
		...m,
		value: readMasked(whole, matches[i].path, m.value)
	}));
}

/**
 * Reads what masking left at `path`; a path that runs into a masked value lies inside one masked
 * whole, so its value is redacted too, unless empty, as a mask leaves an empty value.
 */
function readMasked(whole: unknown, path: Path, asRead: unknown): unknown {
	const v = valueAt(whole, path);
	if (v !== undefined || asRead === undefined) return v;
	return asRead === null || asRead === '' ? asRead : REDACTED;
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
export const readied = (value: unknown): Readied =>
	value instanceof MarkdownDoc
		? { value, ids: new Map<string, unknown>() }
		: normalizeRefs(normalize(value));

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
 * found: nothing to carry, and the query left for the page to say so.
 */
export function exportedPart(
	value: unknown,
	auiOptions: AuiOptions,
	path: Path,
	matches: readonly Match[] | undefined
): { value: unknown; path?: Path; auiOptions: AuiOptions } {
	if (matches && !matches.length) return { value: null, auiOptions };
	const part = shownPart(value, path, matches, auiOptions);
	return {
		value: part.value,
		...(part.path && { path: part.path }),
		auiOptions: matches ? withoutSelect(auiOptions) : auiOptions
	};
}
