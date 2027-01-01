import { keySteps } from './plural-forms';
import { own, setOwn } from './record';
import { EACH, internalKey, isPlainObject, messageOf, order } from './guards';
import { jsonString, parseJson, stringify } from './json';
import { jsonErrorAt } from './aui-edit';
import { t, uiLanguage } from '../i18n/language.svelte';
import { fallbackChain, SOURCE } from '../i18n/index';
import { Refusal, type Option } from './aui-option';
import type { DecimalMark } from './values/source-locale';
import { withWordsRead } from './words-read';
import { matchesName } from '../input/file-pattern';
import {
	entriesOf,
	FILE_SETTING_NAMES,
	fileSettings,
	matchOf,
	ROOT_KEY,
	schemaOf,
	settingIn,
	FILE_SETTINGS
} from './file-settings';
import {
	BASIS_POINT_UNITS,
	BITRATE_UNITS,
	DURATION_UNITS,
	isOptionName,
	measureParts,
	OPTIONS,
	PAGE_SIZES,
	parseTolerance,
	PERCENT_SCALES,
	type FieldOptions,
	type Mask,
	type OptionName,
	type FormatUnit,
	type Tolerance,
	type Wording,
	type WrittenOptions
} from './aui-options';

// The options themselves, their types and constants: every module imports them from here.
export * from './aui-options';

/** Returns the heading level a field's `text` option gives it, 1–6. */
export function headingLevel(
	fieldOptions: FieldOptions | undefined
): number | undefined {
	const h = fieldOptions?.text?.find((s) => s.startsWith('h'));
	return h && Number(h.slice(1));
}

/** Lists the units a `sourceUnit` can be swapped for: those of the same kind (durations, bitrates…). */
export function unitsLike(unit: FormatUnit): readonly FormatUnit[] {
	return (
		[DURATION_UNITS, PERCENT_SCALES, BITRATE_UNITS, BASIS_POINT_UNITS] as const
	).find((units) => (units as readonly string[]).includes(unit))!;
}

/**
 * Reads a color range typed as two numbers, low and high, in either order: `1 – 5`, `-3 to 3`,
 * `0,5 - 2`. Undefined for empty text, which clears it; null for text that isn't two numbers.
 */
export function rangeFromText(
	text: string
): [number, number] | undefined | null {
	if (!text.trim()) return undefined;
	// A minus right after a digit is the dash between the two, not a sign: "1-5".
	const found = text
		.match(/(?<!\d)-?\d+(?:[.,]\d+)?/g)
		?.map((n) => Number(n.replace(',', '.')));
	if (found?.length !== 2 || found[0] === found[1]) return null;
	return found[0] < found[1] ? [found[0], found[1]] : [found[1], found[0]];
}

/**
 * Returns the page size the options set, if it's one a table can use. Hosts and sidecars hand options over without
 * parseAui: 0 would make every page empty.
 */
export function pageSizeOf(
	fieldOptions: FieldOptions | undefined
): number | undefined {
	const n = fieldOptions?.pageSize;
	return typeof n === 'number' && Number.isFinite(n)
		? Math.min(Math.max(Math.trunc(n), PAGE_SIZES.min), PAGE_SIZES.max)
		: undefined;
}

/** Reads a tolerance typed into a field, in the reader's way of writing numbers: `0,01` or `1 %`. */
export function toleranceFromText(text: string): Tolerance | undefined {
	const s = text.trim().replace(',', '.');
	if (s.endsWith('%')) return parseTolerance(s);
	return s ? parseTolerance(Number(s)) : undefined;
}

/** Works out the largest difference `t` lets pass between `a` and `b`. */
export const toleranceBetween = (t: Tolerance, a: number, b: number) =>
	typeof t === 'number'
		? t
		: (Number(t.slice(0, -1)) / 100) * Math.max(Math.abs(a), Math.abs(b));

export type AuiOptions = Record<string, FieldOptions>;

/** Holds an aui file as written, keyed like {@link AuiOptions}; `inLanguage` picks one language's words. */
export type AuiFile = Record<string, WrittenOptions>;
export type Path = readonly (string | number)[];

export { EACH };

/**
 * Tells whether `path` runs through `prefix`. Segments compare as text: a list index is a number in
 * one place and a string in another.
 */
export const pathStartsWith = (path: Path, prefix: Path) =>
	prefix.length <= path.length
	&& prefix.every((p, i) => String(p) === String(path[i]));

/** Tells whether two paths name the same place (see pathStartsWith). */
export const samePath = (a: Path, b: Path) =>
	a.length === b.length && pathStartsWith(a, b);

/** Holds the options of a bare name, by what it reaches (nameAt). */
interface NameRule {
	markdownAt: readonly Path[];
	fieldOptions: FieldOptions;
}

interface Rule {
	segments: string[];
	specificity: number;
	fieldOptions: FieldOptions;
}

/** Matches a JSONPath segment: `['a.b']` or `["a.b"]` (a key with dots), `[2]`, `[*]`, `[]`, or `.name`. */
const SEGMENT =
	/\[(['"])((?:\\.|(?!\1)[^\\])*)\1\]|\[(\d*|\*)\]|\.?([^.[\]]+)/y;

/**
 * Reads the key a SEGMENT match quotes: JSON's escapes in double quotes, a backslash before any
 * character in single. Undefined for double quotes JSON refuses (`["a\q"]`), so the pattern isn't a path.
 */
const quotedKey = (m: RegExpExecArray) =>
	m[1] === '"' ? jsonString(`"${m[2]}"`) : m[2].replace(/\\(.)/g, '$1');

/**
 * Turns `$.orders[].amount`, `orders.*.amount` and `orders[2].id` into segments, and `amount` into a name rule.
 * A key with dots or brackets in it is quoted, as JSONPath (RFC 9535) writes it: `$.diff['count.added']`.
 */
export function parsePattern(pattern: string): string[] | undefined {
	if (namesInMarkdown(pattern)) return undefined;
	const s = pattern.trim();
	const segments: string[] = [];
	let bracketed = false;
	for (let i = s.startsWith('$') ? 1 : 0; i < s.length;) {
		SEGMENT.lastIndex = i;
		const m = SEGMENT.exec(s);
		if (!m) return undefined;
		i = SEGMENT.lastIndex;
		if (m[1]) {
			bracketed = true;
			const key = quotedKey(m);
			if (key === undefined) return undefined;
			segments.push(key);
		} else if (m[3] !== undefined) segments.push(m[3] === '' ? '*' : m[3]);
		else segments.push(m[4]);
	}
	return segments.length === 1 && !s.startsWith('$') && !bracketed
		? undefined
		: segments;
}

/** Holds a key of the options that is a field's bare name, for that field at any depth. */
export interface BareName {
	name: string;
	/** Lists where the document has a markdown file, whose own fields the name doesn't reach (nameAt). */
	markdownAt: readonly Path[];
}

/** Starts a bare name's key in the options of a document with markdown files in it (nameInMarkdown). */
const IN_MARKDOWN = `${internalKey('name')}\u0000`;
/** Tells such a key from one that names a column of ours (NOTE_COLUMN), which is a bare name like a field's. */
const namesInMarkdown = (key: string) => key.startsWith(IN_MARKDOWN);
const NOWHERE: readonly Path[] = [];

/** Reads a key of the options as a bare name; undefined for a path. */
export function bareName(key: string): BareName | undefined {
	if (!namesInMarkdown(key))
		return parsePattern(key)
			? undefined
			: { name: key.trim(), markdownAt: NOWHERE };
	const [name, ...at] = key.slice(IN_MARKDOWN.length).split('\u0000');
	return { name, markdownAt: at.map((p) => patternPath(p)!) };
}

/**
 * Writes a bare name's key so that it says where the document has markdown files, `at` among them. The key itself
 * says it, as options are copied and laid over each other key by key: nothing beside them would come along.
 */
export function nameInMarkdown(key: string, at: readonly Path[]): string {
	const { name, markdownAt } = bareName(key)!;
	const all = new Set([...markdownAt, ...at].map(pathPattern));
	return IN_MARKDOWN + [name, ...all].join('\u0000');
}

/** Gives a key of the options as the aui file writes it: a bare name without what nameInMarkdown adds. */
export const writtenKey = (key: string): string =>
	namesInMarkdown(key) ? bareName(key)!.name : key;

/** Gives the options set on `written`, a key as the aui file writes it, whatever placedOptions made of it. */
export const optionsOn = (
	options: AuiOptions,
	written: string
): FieldOptions | undefined => own(options, keyFor(options, written));

/** Tells whether `path` is a field a markdown file at `at` holds its data in: its front matter, a block's text, value or rows. */
function holdsMarkdown(path: Path, at: Path): boolean {
	const depth = path.length - at.length;
	if ((depth !== 1 && depth !== 3) || !pathStartsWith(path, at)) return false;
	const top = path[at.length];
	return depth === 3
		? top === 'blocks'
		: top === 'blocks' || top === 'frontMatter';
}

/**
 * Gives the bare name that reaches the value at `path`: its last segment, when that is a field of the data. Not for a
 * list's item, nor for what a markdown file at one of `markdownAt` holds its data in. Whatever matches a bare name
 * asks this.
 */
export function nameAt(
	path: Path,
	markdownAt: readonly Path[] = NOWHERE
): string | undefined {
	const last = path[path.length - 1];
	if (typeof last !== 'string' || last === EACH) return undefined;
	return markdownAt.some((at) => holdsMarkdown(path, at)) ? undefined : last;
}

/** Matches a key a JSONPath query takes without quotes (RFC 9535's member-name-shorthand): `dist-tags`, `$ref` and `1st` need them. */
const BARE_KEY =
	/^[A-Za-z_\u0080-\uD7FF\uE000-\u{10FFFF}][\w\u0080-\uD7FF\uE000-\u{10FFFF}]*$/u;

/**
 * Turns a path into a pattern that matches it alone, which reads as a JSONPath query too:
 * `["orders", 0, "a.b"]` → `$.orders[0]["a.b"]`; EACH, a table's every row, as `[]`.
 */
export function pathPattern(path: Path): string {
	const segment = (p: string | number) => {
		if (typeof p === 'number') return `[${p}]`;
		if (p === EACH) return '[]';
		return BARE_KEY.test(p) && !/\s/.test(p) ? `.${p}` : `[${stringify(p)}]`;
	};
	return `$${path.map(segment).join('')}`;
}

/**
 * Finds the key of `options` for the place `pattern` names, whatever its spelling: `$.dist-tags` for
 * `$["dist-tags"]`, and the key placedOptions made of a bare name. `pattern` itself where it is a key there, or none is that place's.
 */
export function keyFor(
	options: Readonly<Record<string, unknown>>,
	pattern: string
): string {
	if (Object.hasOwn(options, pattern)) return pattern;
	const steps = parsePattern(pattern);
	if (!steps)
		return (
			Object.keys(options).find(
				(key) => namesInMarkdown(key) && writtenKey(key) === pattern.trim()
			) ?? pattern
		);
	const same = (key: string) => {
		const own = parsePattern(key);
		return own?.length === steps.length && own.every((s, i) => s === steps[i]);
	};
	return Object.keys(options).find(same) ?? pattern;
}

/**
 * Reads back a path pathPattern wrote: `$.orders[0]["a.b"]` → `["orders", 0, "a.b"]`. Undefined for
 * a pattern that matches more than one place (`[]`, `[*]`, a bare name) or isn't one.
 */
export function patternPath(pattern: string): Path | undefined {
	if (!pattern.startsWith('$')) return undefined;
	const path: (string | number)[] = [];
	for (let i = 1; i < pattern.length;) {
		SEGMENT.lastIndex = i;
		const m = SEGMENT.exec(pattern);
		if (!m) return undefined;
		i = SEGMENT.lastIndex;
		if (m[1]) {
			const key = quotedKey(m);
			if (key === undefined) return undefined;
			path.push(key);
		} else if (m[3] !== undefined) {
			if (!/^\d+$/.test(m[3])) return undefined;
			path.push(Number(m[3]));
		} else path.push(m[4]);
	}
	return path;
}

/**
 * Moves a pattern written for a document to where that document sits inside another, under `under`:
 * `$.status` → `$.orders.status`. A bare field name (`status`) matches at any depth, so it becomes
 * the path of each field of that name in `value()`, to stay inside its part.
 */
export function rootPattern(
	pattern: string,
	under: Path,
	value: () => unknown
): string[] {
	const prefix = pathPattern(under);
	const s = pattern.trim();
	const bare = bareName(s);
	if (!bare) {
		// `$.status` and `$[0]` follow the prefix as they are; `orders[0]` is `$.orders[0]`.
		const rooted = s.startsWith('$') || s.startsWith('[');
		return [prefix + (rooted ? s.replace(/^\$/, '') : `.${s}`)];
	}
	const found = new Set<string>();
	const walk = (v: unknown, path: (string | number)[]) => {
		if (Array.isArray(v)) for (const item of v) walk(item, [...path, EACH]);
		else if (isPlainObject(v))
			for (const [k, child] of Object.entries(v)) {
				if (nameAt([...path, k], bare.markdownAt) === bare.name)
					found.add(pathPattern([...under, ...path, k]));
				walk(child, [...path, k]);
			}
	};
	walk(value(), []);
	return [...found];
}

/** Says where a file compared with others is in the document they make. */
export interface PartPlace {
	/** Holds its key at the top: what tells its name apart, or its language. */
	key: string;
	/** Holds the key below that one, where several files share a language: `common` for `en/common.json`. */
	within?: string;
	/** Holds the key in the file that everything sits under and the document leaves out: `en` in Rails' `en.yml`. */
	root?: string;
	/** Says the document holds an Android resource file's texts by name (androidStrings), not its XML: a path in the file leads nowhere there. */
	android?: true;
	/** Holds where each of those texts sits in the file's XML, by its name (joinedKey). */
	texts?: readonly (readonly [name: string, at: Path])[];
}

/** Gives the path in the document a part's content is under; for a comparison's rules, under EACH side. */
export const placePath = (place: PartPlace, side = place.key): string[] =>
	place.within === undefined ? [side] : [side, place.within];

/** Takes the first segment off a pattern of a path, where it is `root` or stands for any; undefined for another. */
function belowRoot(pattern: string, root: string): string | undefined {
	const s = pattern.trim();
	const first = parsePattern(s)?.[0];
	if (first === undefined) return '$';
	if (first !== root && first !== '*') return undefined;
	SEGMENT.lastIndex = s.startsWith('$') ? 1 : 0;
	SEGMENT.exec(s);
	return `$${s.slice(SEGMENT.lastIndex)}`;
}

/**
 * Moves a pattern written for a file compared with others to where its part of the document is
 * (rootPattern): `$.en.title` of Rails' `en.yml` stays `$.en.title`. `value` gives the part's content; `side`
 * is EACH for a comparison's rule. A path of an Android resource file's XML has no place there.
 */
export function partPatterns(
	pattern: string,
	place: PartPlace,
	value: () => unknown,
	side = place.key
): string[] {
	const under = placePath(place, side);
	const segments = parsePattern(pattern.trim());
	if (place.android && segments?.length) return [];
	if (place.root === undefined || segments === undefined)
		return rootPattern(pattern, under, value);
	const below = belowRoot(pattern, place.root);
	return below === undefined ? [] : rootPattern(below, under, value);
}

/**
 * Finds where a compared file's mask on `pattern` applies in the comparison: a path under every side, or
 * the other files would show what it hides; an item's place as every item, since its match may stand
 * elsewhere in another file. A path into an Android file's XML goes to the names of the texts there.
 */
function maskedPlaces(pattern: string, place: PartPlace): string[] {
	const steps = parsePattern(pattern.trim());
	if (!steps) return [pattern.trim()];
	if (place.android && steps.length)
		return (place.texts ?? []).flatMap(([name, at]) =>
			at.every((s, i) => [undefined, '*', String(s)].includes(steps[i]))
				? [pathPattern([EACH, ...keySteps(name)])]
				: []
		);
	return partPatterns(pattern, place, () => undefined, EACH).map((p) =>
		p.replace(/\[\d+\]/g, '[]')
	);
}

/** Sets `mask` at `pattern` in `file`, beside its other options; one there that differs hides the value whole. */
function addMask(file: AuiFile, pattern: string, mask: Mask) {
	const was = Object.hasOwn(file, pattern) ? file[pattern] : undefined;
	const apart = was?.mask !== undefined && was.mask !== mask;
	setOwn(file, pattern, { ...was, mask: apart ? 'redact' : mask });
}

/** Tells whether two patterns can name one field: a field name does wherever a path ends in it. */
function mayMeet(a: string, b: string): boolean {
	const [x, y] = [parsePattern(a), parsePattern(b)];
	if (!x || !y) {
		const [name, path] = x ? [b, x] : [a, y];
		return path ? [name, '*'].includes(path.at(-1)!) : a === b;
	}
	return (
		x.length === y.length
		&& x.every((s, i) => s === y[i] || s === '*' || y[i] === '*')
	);
}

/**
 * Settles the masks several aui files set in one comparison: where two mask one field differently, it is
 * hidden whole, as of two masks that each show a part neither may show the other's. Which file is
 * nearer, or which pattern says more, doesn't count. Gives the masks alone, to lay over the files.
 */
export function settledMasks(files: readonly AuiFile[]): AuiFile {
	const masks = files.flatMap((file, of) =>
		Object.entries(file).flatMap(([at, { mask }]) =>
			mask ? [{ of, at, mask }] : []
		)
	);
	const out: AuiFile = {};
	for (const { of, at, mask } of masks) {
		const apart = masks.some(
			(m) => m.of !== of && m.mask !== mask && mayMeet(m.at, at)
		);
		addMask(out, at, apart ? 'redact' : mask);
	}
	return out;
}

/** Finds where a `compare` on `pattern` applies in the comparison: a path under every side at once, as its rules match them (compareRules). */
export const comparedPlaces = (pattern: string, place: PartPlace): string[] =>
	parsePattern(pattern) === undefined
		? [pattern.trim()]
		: partPatterns(pattern, place, () => undefined, EACH);

/**
 * Moves an aui file written for one document, or for each of several, into the comparison they make: `"$"` and
 * paths go under the key of each of `places`, but for a `compare` and a `mask`, which go under every side
 * (comparedPlaces, maskedPlaces). A field name matches at any depth and stays; `value` gives what a file's
 * part holds where its names are to stay inside it, and they become the paths they have there.
 */
export function intoComparison(
	file: AuiFile,
	places: readonly PartPlace[],
	value?: () => unknown
): AuiFile {
	const out: AuiFile = {};
	for (const [pattern, { compare, mask, ...rest }] of Object.entries(file)) {
		const isName = parsePattern(pattern) === undefined;
		const lay = (at: readonly string[], o: AuiFile[string]) => {
			for (const p of at) {
				const was = own(out, p);
				// A name's options lie under those of a path to the same field, whichever is written first.
				setOwn(out, p, isName ? { ...o, ...was } : { ...was, ...o });
			}
		};
		for (const place of places) {
			if (compare !== undefined)
				lay(comparedPlaces(pattern, place), { compare });
			if (mask)
				for (const p of maskedPlaces(pattern, place)) addMask(out, p, mask);
			if (Object.keys(rest).length)
				lay(
					isName && !value
						? [pattern.trim()]
						: partPatterns(pattern, place, value ?? (() => undefined)),
					rest
				);
		}
	}
	return out;
}

/** Stands for every item of a list as a path segment, `[*]` in an option key. */
export const EVERY = Symbol('every item');
export type EverySegment = string | number | typeof EVERY;

/** Builds the option key of a path that may say every item of a list: `$.orders[*].amount`. */
export const everyPattern = (path: EverySegment[]): string =>
	`$${path.map((s) => (s === EVERY ? '[*]' : pathPattern([s]).slice(1))).join('')}`;

const compiled = new WeakMap<
	AuiOptions,
	{ names: Map<string, NameRule>; paths: Rule[] }
>();

function compile(auiOptions: AuiOptions) {
	let c = compiled.get(auiOptions);
	if (c) return c;
	const names = new Map<string, NameRule>();
	const paths: Rule[] = [];
	for (const [pattern, fieldOptions] of Object.entries(auiOptions)) {
		const segments = parsePattern(pattern);
		if (!segments) {
			const { name, markdownAt } = bareName(pattern)!;
			names.set(name, { markdownAt, fieldOptions });
		} else
			paths.push({
				segments,
				fieldOptions,
				specificity: segments.filter((s) => s !== '*').length
			});
	}
	paths.sort((a, b) => a.specificity - b.specificity);
	c = { names, paths };
	compiled.set(auiOptions, c);
	return c;
}

/** Decides whether a path pattern's segments (parsePattern) match `path`: `*` any key or item. */
export function matches(segments: string[], path: Path): boolean {
	if (segments.length !== path.length) return false;
	return segments.every((s, i) => {
		const p = path[i];
		if (s === '*') return true;
		return p !== EACH && s === String(p);
	});
}

/** Merges every option that applies to `path`: name rules first, then path rules, most specific last; `$` alone for the root. */
export function resolveOptions(
	auiOptions: AuiOptions | undefined,
	path: Path
): FieldOptions | undefined {
	if (!auiOptions) return undefined;
	if (path.length === 0) return auiOptions.$;
	const { names, paths } = compile(auiOptions);
	const last = path[path.length - 1];
	const rule = typeof last === 'string' ? names.get(last) : undefined;
	let out: FieldOptions | undefined =
		rule && nameAt(path, rule.markdownAt) === last
			? { ...rule.fieldOptions }
			: undefined;
	for (const r of paths)
		if (matches(r.segments, path)) out = { ...out, ...r.fieldOptions };
	return out;
}

/** Lists the options that change the text a value shows as (formatValue), or whether it shows. */
const VALUE_OPTIONS = [
	'format',
	'currency',
	'decimals',
	'sourceDecimals',
	'multiplier',
	'sourceUnit',
	'sourceClock',
	'sourceZone',
	'unread',
	'marks',
	'years',
	'as',
	'maxDecimals',
	'reading',
	'dateFormat',
	'look',
	'cellLooks',
	'values',
	'mask',
	'hidden'
] as const satisfies readonly (keyof FieldOptions)[];

/** Leaves of `auiOptions` only what changes the text values show as: for what reads that text again when it changes. */
export function valueOptions(auiOptions: AuiOptions): AuiOptions {
	const out: AuiOptions = {};
	for (const [pattern, own] of Object.entries(auiOptions)) {
		const kept = VALUE_OPTIONS.flatMap((o) =>
			own[o] === undefined ? [] : [[o, own[o]]]
		);
		if (kept.length)
			setOwn(out, pattern, Object.fromEntries(kept) as FieldOptions);
	}
	return out;
}

/**
 * Lays one option over another, option by option: the reader's over a schema's. `values` merge. What names a value
 * as the file writes it names the value read of it too (withWordsRead).
 */
export function layered(
	under: FieldOptions | undefined,
	over: FieldOptions | undefined
) {
	if (!under) return over;
	if (!over) return under;
	return withWordsRead({
		...under,
		...over,
		...((under.values || over.values) && {
			values: { ...under.values, ...over.values }
		})
	});
}

/** Holds a document's options in their two layers. */
export interface OptionLayers {
	auiOptions: AuiOptions;
	/** Holds what a schema and the data state themselves, which `auiOptions` override. */
	schemaOptions?: AuiOptions;
}

/** Finds the options at `path`, the root's too: the schema's, with the aui file's and the reader's own over them. */
export const optionsAt = (
	{ auiOptions, schemaOptions }: OptionLayers,
	path: Path
): FieldOptions | undefined =>
	layered(
		resolveOptions(schemaOptions, path),
		resolveOptions(auiOptions, path)
	);

/** Lays `over`'s options on `under`'s, key by key, and option by option where both set a key (layered). */
export function layeredOptions(
	under: AuiOptions,
	over: AuiOptions
): AuiOptions {
	const out: AuiOptions = { ...under };
	for (const [key, options] of Object.entries(over))
		setOwn(out, key, layered(own(out, key), options) ?? options);
	return out;
}

/** Holds a key of placed options, and that key as the aui file writes it: each finds nothing where the other is meant. */
export interface MatchingKey {
	placed: string;
	written: string;
}

/** Lists the keys whose options apply to `path`, as resolveOptions finds them; `"$"` for the root. */
export function matchingKeys(
	auiOptions: AuiOptions,
	path: Path
): MatchingKey[] {
	const root = '$';
	if (path.length === 0)
		return root in auiOptions ? [{ placed: root, written: root }] : [];
	const keys = Object.keys(auiOptions).filter((pattern) => {
		const bare = bareName(pattern);
		return bare
			? nameAt(path, bare.markdownAt) === bare.name
			: matches(parsePattern(pattern)!, path);
	});
	return keys.map((placed) => ({ placed, written: writtenKey(placed) }));
}

/**
 * Lists the columns `"format": "version"` reads as versions (the CSV reader's `versions`), sorted, so
 * hosts read the text again only when the list changes. A path names its last field.
 */
export function versionColumns(auiOptions: AuiOptions): string[] {
	const names = new Set<string>();
	for (const [pattern, o] of Object.entries(auiOptions)) {
		if (o.format !== 'version') continue;
		const segments = parsePattern(pattern);
		const last = segments ? segments.at(-1) : pattern.trim();
		if (last && last !== '*') names.add(last);
	}
	return [...names].sort();
}

/**
 * Gives the columns `"separator"` reads as lists, each with its separator (the CSV reader's `lists`),
 * in the columns' order by name. A path names its last field; an empty separator splits nothing.
 */
export function listColumns(auiOptions: AuiOptions): Record<string, string> {
	const found = new Map<string, string>();
	for (const [pattern, o] of Object.entries(auiOptions)) {
		if (!o.separator) continue;
		const segments = parsePattern(pattern);
		const last = segments ? segments.at(-1) : pattern.trim();
		if (typeof last === 'string' && last && last !== '*')
			found.set(last, o.separator);
	}
	return Object.fromEntries([...found].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Gives the keys that state a `sourceDecimalSeparator`, as written: a path is of its own column, not of every one so named. */
const decimalMarks = (auiOptions: AuiOptions): Record<string, DecimalMark> =>
	Object.fromEntries(
		Object.entries(auiOptions)
			.flatMap(([pattern, { sourceDecimalSeparator: mark }]) =>
				mark ? [[pattern, mark] as const] : []
			)
			.sort(([a], [b]) => (a < b ? -1 : 1))
	);

/**
 * Gives what the options say about how a document's texts read: its columns of versions and of
 * lists, whether a CSV's first line is its header (`"header"` on `$`), and how the file writes numbers and
 * dates (`"sourceLocale"`, a column's `"sourceDecimalSeparator"`). `key` is the same text
 * for the same reading, so a host reads the text again only when it changes.
 */
export function cellReading(auiOptions: AuiOptions): {
	versions: string[];
	lists: Record<string, string>;
	header?: boolean;
	sourceLocale?: string;
	decimalMarks: Record<string, DecimalMark>;
	key: string;
} {
	const versions = versionColumns(auiOptions);
	const lists = listColumns(auiOptions);
	const header = auiOptions.$?.header;
	const sourceLocale = auiOptions.$?.sourceLocale;
	const marks = decimalMarks(auiOptions);
	return {
		versions,
		lists,
		...(header === undefined ? {} : { header }),
		...(sourceLocale === undefined ? {} : { sourceLocale }),
		decimalMarks: marks,
		key: stringify([
			versions,
			lists,
			header ?? null,
			sourceLocale ?? null,
			marks
		])
	};
}

export interface ParsedAui {
	auiOptions: AuiOptions;
	errors: string[];
	/** Lists where it names a JSON Schema (ReadAui.schemas). */
	schemas?: string[];
	/** The text isn't JSON at all, so callers can keep the last good options while it's being typed. */
	invalid?: boolean;
}

/** Writes a measure in the aui file's notation: its column, or `{ column, currency }` or `{ column, unit }` for the amounts in one alone. */
export function writtenMeasure(
	measure: string
):
	| string
	| { column: string; currency: string }
	| { column: string; unit: string } {
	const { column, currency, unit } = measureParts(measure);
	if (currency !== undefined) return { column, currency };
	return unit === undefined ? column : { column, unit };
}

/**
 * Decides whether two options texts say the same: the same text, or both read to the same options however
 * written (`{}` and nothing, keys in another order, other spacing). Text that doesn't read is
 * the same only as itself.
 */
export function sameAui(a: string, b: string): boolean {
	if (a === b) return true;
	const [x, y] = [parseAui(a), parseAui(b)];
	if (x.invalid || y.invalid) return false;
	return canonical(x.auiOptions) === canonical(y.auiOptions);
}

/** Writes JSON with every object's keys sorted; a bigint (options are read as data is) as its digits. */
export function canonical(value: unknown): string {
	return stringify(value, undefined, (_, v: unknown) => {
		if (typeof v === 'bigint') return String(v);
		return isPlainObject(v)
			? Object.fromEntries(Object.entries(v).sort(([p], [q]) => order(p, q)))
			: v;
	});
}

/**
 * Reads an aui file's text as the object it has to hold, or says what's wrong with it: empty
 * text is nothing wrong, text that isn't JSON is `invalid` (the last good parse stays).
 */
function objectIn(
	text: string
):
	| { object: Record<string, unknown> }
	| { errors: string[]; invalid?: true; invalidAt?: number } {
	if (!text.trim()) return { errors: [] };
	let raw: unknown;
	try {
		raw = parseJson(text);
	} catch (e) {
		const at = jsonErrorAt(text);
		return {
			errors: [messageOf(e)],
			invalid: true,
			...(at !== undefined && { invalidAt: at })
		};
	}
	return isPlainObject(raw)
		? { object: raw }
		: { errors: [t('aui.errorNotObject')] };
}

/**
 * Tells whether an aui file's text holds options, or nothing. One that doesn't (half-typed, a list) says
 * nothing of its masks; a wrong option in one that does leaves the rest to apply.
 */
export function auiReads(text: string): boolean {
	const read = objectIn(text);
	return 'object' in read || !read.errors.length;
}

/**
 * Returns the `select` option's query on `$`: trimmed, blank as none. None for markdown, which shows whole,
 * or under a mask on `$`, which leaves no parts to pick from.
 */
export const selectQuery = (auiOptions: AuiOptions, markdown: boolean) =>
	markdown || auiOptions.$?.mask
		? undefined
		: auiOptions.$?.select?.trim() || undefined;

/**
 * Parses an aui file's text into the options in `language` (cs-CZ, then cs, then English; the UI's
 * language unless given). Bad entries are dropped and reported, the rest still apply.
 */
export function parseAui(
	text: string,
	language: string = uiLanguage()
): ParsedAui {
	const { file, ...read } = readAui(text);
	return { auiOptions: inLanguage(file, language), ...read };
}

/** Holds one of an aui file's `files` entries: the file name patterns it matches, and its options. */
export interface AuiEntry {
	/** Holds its place in the `files` list as written, which names it in errors and where options come from. */
	at: number;
	match: string[];
	file: AuiFile;
}

/** Holds an aui file as written: each `label` and value's wording in every language it gives. */
export interface ReadAui {
	file: AuiFile;
	/** Holds its `files` entries, each for the data files its patterns match, in the order written. */
	entries?: AuiEntry[];
	/** Lists the `"$"` that name a JSON Schema (schemaInAui): `$`, `files[0] $`. */
	schemas?: string[];
	errors: string[];
	/** The text isn't JSON at all, so callers can keep the last good options while it's being typed. */
	invalid?: boolean;
	/** Holds where `invalid` text stops reading as JSON: an offset into it. */
	invalidAt?: number;
}

/**
 * Reads an aui file's text as written, its wording in every language. Settings are inside `"$"` alone; every
 * other key names a field, one called `files` or `schema` too. The file settings (file-settings.ts) are read
 * out of `"$"`: `files` as entries, each an aui file of its own for the data files its `match` names.
 */
export function readAui(text: string): ReadAui {
	const read = objectIn(text);
	if (!('object' in read)) return { file: {}, ...read };
	const errors: string[] = [];
	const schemas: string[] = [];
	const unsupported = (pattern: string, option: string, value: unknown) =>
		errors.push(
			t('aui.errorUnsupportedValue', {
				pattern,
				option,
				value: stringify(value)
			})
		);
	/** Reads the options of the file, or of its entry called `entry`, without its file settings. */
	const optionsIn = (
		options: Record<string, unknown>,
		entry?: string
	): AuiFile => {
		const at = entry === undefined ? '' : `${entry} `;
		const pattern = at + ROOT_KEY;
		const settings = fileSettings(options);
		const shown: Record<string, unknown> = { ...settings };
		for (const name of FILE_SETTING_NAMES)
			// One that isn't for here is left in, to be refused as an option nobody knows.
			if (settingIn(name, entry === undefined ? 'file' : 'entry'))
				delete shown[name];
		if (entry !== undefined && shown.files !== undefined) {
			delete shown.files;
			errors.push(t('aui.errorEntryNested', { entry }));
		}
		if (schemaOf(options)) schemas.push(pattern);
		else if (settings.schema !== undefined)
			unsupported(pattern, 'schema', settings.schema);
		const { [ROOT_KEY]: own, ...fields } = options;
		const without = () => {
			if (!isPlainObject(own)) return options;
			// Holding file settings alone, it says nothing of how the document shows.
			return Object.keys(own).length && !Object.keys(shown).length
				? fields
				: { ...options, [ROOT_KEY]: shown };
		};
		return readPatterns(without(), errors, at);
	};
	const file = optionsIn(read.object);
	const { files } = fileSettings(read.object);
	if (files !== undefined && !Array.isArray(files))
		unsupported(ROOT_KEY, 'files', files);
	const entries = entriesOf(read.object).flatMap((e, index): AuiEntry[] => {
		const at = `files[${index}]`;
		if (!isPlainObject(e)) {
			errors.push(t('aui.errorEntryNotObject', { pattern: at }));
			return [];
		}
		const match = matchOf(e);
		if (match) return [{ at: index, match, file: optionsIn(e, at) }];
		errors.push(t('aui.errorEntryMatch', { entry: `${at} ${ROOT_KEY}` }));
		return [];
	});
	return {
		file,
		...(Array.isArray(files) && { entries }),
		...(schemas.length && { schemas }),
		errors
	};
}

/**
 * Lays an aui file's entries that match one of `names` over its top level, in the order written: the
 * options it holds for those data files.
 */
export function auiFor(
	read: Pick<ReadAui, 'file' | 'entries'>,
	names: readonly string[]
): AuiFile {
	const matching = (read.entries ?? []).filter((e) =>
		names.some((n) => matchesName(e.match, n))
	);
	return matching.length
		? mergeAui([read.file, ...matching.map((e) => e.file)])
		: read.file;
}

/** Reads an aui file's keys and their options; what it says wrong goes into `errors`, each key after `at`. */
function readPatterns(
	raw: Record<string, unknown>,
	errors: string[],
	at = ''
): AuiFile {
	const file: AuiFile = {};
	for (const [key, h] of Object.entries(raw)) {
		const pattern = `${at}${key}`;
		if (!isPlainObject(h)) {
			errors.push(t('aui.errorEntryNotObject', { pattern }));
			continue;
		}
		const fieldOptions: WrittenOptions = {};
		for (const [name, v] of Object.entries(h)) {
			// What "columns" took over: the error says how to write it now.
			if (name === 'order' || name === 'add') {
				errors.push(
					t(name === 'order' ? 'aui.errorOrderGone' : 'aui.errorAddGone', {
						pattern
					})
				);
				continue;
			}
			if (!isOptionName(name)) {
				errors.push(
					key !== ROOT_KEY && Object.hasOwn(FILE_SETTINGS, name)
						? t('aui.errorRootOnly', { pattern, option: name })
						: t('aui.errorUnknownOption', { pattern, option: name })
				);
				continue;
			}
			const option: Option<unknown> = OPTIONS[name];
			if (option.root && key !== '$') {
				errors.push(t('aui.errorRootOnly', { pattern, option: name }));
				continue;
			}
			const value = option.read(v);
			if (value instanceof Refusal) errors.push(value.messageFor(pattern));
			else if (name === 'mask' && value === undefined && v) {
				// Whoever wrote it wants the value hidden.
				fieldOptions.mask = 'redact';
				errors.push(
					t('aui.errorUnsupportedMask', { pattern, value: stringify(v) })
				);
			} else if (value === undefined)
				errors.push(
					t('aui.errorUnsupportedValue', {
						pattern,
						option: name,
						value: stringify(v)
					})
				);
			// The option's reader gives what WrittenOptions holds under its name: both come from OPTIONS.
			else (fieldOptions as Record<OptionName, unknown>)[name] = value;
		}
		setOwn(file, key, fieldOptions);
	}
	return file;
}

/** Stands, among a wording's cultures, for the text a file gave every language at once. */
const EVERY_LANGUAGE = '*';

/** Lays a nearer file's wording over a farther one's, culture by culture; a text for every language wins whole. */
function overWording(
	far: Wording | undefined,
	near: Wording | undefined
): Wording | undefined {
	if (near === undefined) return far;
	if (far === undefined || typeof near === 'string') return near;
	return {
		...(typeof far === 'string' ? { [EVERY_LANGUAGE]: far } : far),
		...near
	};
}

/**
 * Merges aui files, the farthest first: the `aui.json` in the data's folder, then the data's own. A nearer file wins option by option; `label` and `values` merge culture by culture.
 */
export function mergeAui(files: readonly AuiFile[]): AuiFile {
	const out: AuiFile = {};
	for (const file of files)
		for (const [pattern, near] of Object.entries(file)) {
			const far = Object.hasOwn(out, pattern) ? out[pattern] : undefined;
			if (!far) {
				setOwn(out, pattern, near);
				continue;
			}
			const label = overWording(far.label, near.label);
			const values: Record<string, Wording> = { ...far.values };
			for (const [value, w] of Object.entries(near.values ?? {}))
				setOwn(values, value, overWording(own(values, value), w)!);
			setOwn(out, pattern, {
				...far,
				...near,
				...(label !== undefined && { label }),
				...((far.values || near.values) && { values })
			});
		}
	return out;
}

/**
 * Writes an aui file as text again, as a merge made it. A text for every language under other cultures'
 * goes in as English where the wording has none, which reads the same for every reader: English is
 * looked up after it. Where it has English, that text is lost.
 */
export function writeAui(file: AuiFile): string {
	const written = (w: Wording): Wording => {
		if (typeof w === 'string' || !Object.hasOwn(w, EVERY_LANGUAGE)) return w;
		const { [EVERY_LANGUAGE]: every, ...rest } = w;
		return { ...rest, [SOURCE]: rest[SOURCE] ?? every };
	};
	const out: AuiFile = {};
	for (const [pattern, { label, values, ...rest }] of Object.entries(file))
		setOwn(out, pattern, {
			...(label !== undefined && { label: written(label) }),
			...rest,
			...(values && {
				values: Object.fromEntries(
					Object.entries(values).map(([v, w]) => [v, written(w)])
				)
			})
		});
	return `${stringify(out, '\t')}\n`;
}

/**
 * Lists the cultures a wording is looked up in for `language`, first the best: its region, its language,
 * a text for every language, then English.
 */
function cultureOrder(language: string): string[] {
	const own = fallbackChain(language.toLowerCase()).filter(
		(l) => l !== SOURCE || language.toLowerCase().split('-')[0] === SOURCE
	);
	return [...new Set([...own, EVERY_LANGUAGE, SOURCE])];
}

/** Picks a wording's text in the first of `cultures` it has; undefined when it has none of them. */
function wordingIn(
	w: Wording | undefined,
	cultures: readonly string[]
): string | undefined {
	if (w === undefined || typeof w === 'string') return w;
	for (const c of cultures) if (Object.hasOwn(w, c)) return w[c];
	return undefined;
}

/**
 * Turns an aui file into the options in `language`: each label and value's wording in cs-CZ, then cs,
 * then English. A field with none of those has no label, and its key reads as a heading.
 */
export function inLanguage(file: AuiFile, language: string): AuiOptions {
	const cultures = cultureOrder(language);
	const out: AuiOptions = {};
	for (const [pattern, written] of Object.entries(file)) {
		const { label, values, ...rest } = written;
		const fieldOptions: FieldOptions = rest;
		const text = wordingIn(label, cultures);
		if (text !== undefined) fieldOptions.label = text;
		if (values) {
			const shown: Record<string, string> = {};
			for (const [value, w] of Object.entries(values)) {
				const v = wordingIn(w, cultures);
				if (v !== undefined) setOwn(shown, value, v);
			}
			if (Object.keys(shown).length) fieldOptions.values = shown;
		}
		setOwn(out, pattern, fieldOptions);
	}
	return out;
}

/** Limits how many items of a list are looked at for its fields: a big table's rows share them. */
const FIELD_SAMPLE = 200;

/** Lists the field names in a document, in the order first met; a list's first items stand for the rest. */
export function fieldNamesOf(value: unknown): Set<string> {
	const names = new Set<string>();
	const walk = (v: unknown) => {
		if (Array.isArray(v)) v.slice(0, FIELD_SAMPLE).forEach(walk);
		else if (v && typeof v === 'object')
			for (const [k, x] of Object.entries(v)) {
				names.add(k);
				walk(x);
			}
	};
	walk(value);
	return names;
}
