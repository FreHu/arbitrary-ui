import { DATE_BUCKETS, type DateBucket } from './buckets';
import { setOwn } from './record';
import type { Conversion } from './convert';
import { CLOCK_READINGS, type ClockReading } from './durations';
import {
	internalKey,
	isOneOf,
	isPlainObject,
	LANGUAGE_TAG,
	messageOf,
	order
} from './guards';
import { isLinkTemplate } from './links';
import { MAX_DECIMALS } from './number-format';
import { parseJson, stringify } from './json';
import { queryError } from './jsonpath';
import { t } from '../i18n/language.svelte';
import { fallbackChain, type PlainKey } from '../i18n/index';
import { pluginViews, valueKinds } from '../plugins';
import { columnKey, type ColumnKey } from './shape';
import { AGGREGATES, type Aggregate, type SortDir } from './table';
import {
	DATE_FORMATS,
	NAMED_TONES,
	type DateFormat,
	type Kind,
	type Tone
} from './values';
import { isTimeZone } from './dates';

export type FormatKind = Exclude<Kind, 'null' | 'multiline'>;
/** Lists the formats an option can name, before plugins add theirs. */
const FORMATS = [
	'text',
	'plain',
	'number',
	'money',
	'percent',
	'bytes',
	'duration',
	'date',
	'chip',
	'url',
	'image',
	'email',
	'color',
	'bool',
	'json',
	'markdown',
	'code'
] as const satisfies readonly FormatKind[];
/** Lists the formats an option can name: the built-in ones and those installed plugins format on request. */
export const formats = (): FormatKind[] => [
	...FORMATS,
	...valueKinds()
		.filter((k) => k.fromOptions)
		.map((k) => k.kind)
];
/** Names the text styles as markdown does: a heading level, and emphasis (markdown writes underline as `<u>`). */
export const TEXT_STYLES = [
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'bold',
	'italic',
	'underline'
] as const;
export type TextStyle = (typeof TEXT_STYLES)[number];

/** Returns the heading level a field's `text` option gives it, 1–6. */
export function headingLevel(
	fieldOptions: FieldOptions | undefined
): number | undefined {
	const h = fieldOptions?.text?.find((s) => s.startsWith('h'));
	return h && Number(h.slice(1));
}

const ELLIPSES = ['middle', 'end', 'none'] as const;
export type Ellipsis = (typeof ELLIPSES)[number];
/** Names what a duration's number counts: the data rarely says, and 180 is 3 minutes or 0.18 s. */
export const DURATION_UNITS = ['ms', 's', 'min', 'h'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];
/** Names what a percentage's number counts: 0.15 as a fraction and 15 as a percent are both 15%. */
export const PERCENT_SCALES = ['fraction', 'percent'] as const;
export type PercentScale = (typeof PERCENT_SCALES)[number];
/** Names what a bitrate's number counts: Subsonic's bitRate 320 is kbps, ffprobe's bit_rate bps. */
export const BITRATE_UNITS = ['bps', 'kbps', 'Mbps'] as const;
export type BitrateUnit = (typeof BITRATE_UNITS)[number];
/** Names what a basis point's number counts: 30 with `bp` is 30 bp, or 0.30%. */
export const BASIS_POINT_UNITS = ['bp'] as const;
export type BasisPointUnit = (typeof BASIS_POINT_UNITS)[number];
export type SourceUnit =
	DurationUnit | PercentScale | BitrateUnit | BasisPointUnit;
/** Lists the views an option can name, before plugins add theirs. */
const VIEWS = [
	'auto',
	'table',
	'pivot',
	'list',
	'object',
	'chips',
	'json',
	'code',
	'graph',
	'diff',
	'tiles'
] as const;
/** Lists the icons a tile can show for a value (see FieldOptions.icons): a folder, files by what they hold, a book, adding a file or folder, settings, and for a badge (FieldOptions.badge) a warning and a lock. */
export const TILE_ICONS = [
	'folder',
	'file',
	'file-text',
	'file-json',
	'file-code',
	'table',
	'image',
	'music',
	'video',
	'archive',
	'book-open',
	'file-plus',
	'folder-plus',
	'settings',
	'alert',
	'lock'
] as const;
export type TileIcon = (typeof TILE_ICONS)[number];
/** Lists how big a tiles view's tiles can be (see FieldOptions.tileSize). */
export const TILE_SIZES = ['small', 'medium', 'large'] as const;
export type TileSize = (typeof TILE_SIZES)[number];
/** Says where a table puts its page controls: above it, below it, or both (see FieldOptions.pager). */
export const PAGER_PLACES = ['top', 'bottom', 'both'] as const;
export type PagerPlace = (typeof PAGER_PLACES)[number];
/** Names a built-in view, or one a plugin adds (see plugins.ts). */
export type View = (typeof VIEWS)[number] | (string & {});
/** Lists the views an option can name: the built-in ones and those installed plugins draw on request. */
export const views = (): View[] => [
	...VIEWS,
	...pluginViews()
		.filter((v) => v.fromOptions)
		.map((v) => v.name)
];
const SCALES = ['shade', 'bar', 'diverge'] as const;
export type ColorScale = (typeof SCALES)[number];
/** Lists how a value is masked (mask.ts): `redact` whole, `ends` but for its last characters, `prefix` a secret but for its kind, `email` but for its first letter and domain. */
export const MASKS = ['redact', 'ends', 'prefix', 'email'] as const;
export type Mask = (typeof MASKS)[number];
const CHARTS = ['bars', 'line', 'pie', 'treemap', 'spread'] as const;
export type ChartKind = (typeof CHARTS)[number];
/** Lists what a date column's groups can span: a calendar period, or each timestamp its own group. */
export const PERIODS = [...DATE_BUCKETS, 'exact'] as const;
export type GroupPeriod = DateBucket | 'exact';
export type NamedTone = Exclude<Tone, number>;

/** Sets the rows a table page may hold, by the `pageSize` option: parseAui and the schema take this. */
export const PAGE_SIZES = { min: 1, max: 1000 } as const;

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

/** Holds rendering options for one field, keyed in {@link AuiOptions} by field name or path pattern. */
export interface FieldOptions {
	label?: string;
	/**
	 * Sets the document's heading, big above everything, whatever the data holds; an exported page's
	 * title too. On the root `$` only.
	 */
	heading?: string;
	/**
	 * Selects with a JSONPath query (RFC 9535): only what it finds shows, one match where it sits in the
	 * document, several as a list of them. On the root `$` only.
	 */
	select?: string;
	/** Sets how dates show: `relative` ("3 days ago"), `date`, `datetime`, `time`, `iso`, or `auto`. */
	dateFormat?: DateFormat;
	/** Names the IANA zone a date-time without an offset was written in: "UTC", "Europe/Prague". */
	sourceZone?: string;
	/** Says what a two-part clock counts: a flight's 2:15 is h:mm, a track's m:ss. */
	sourceClock?: ClockReading;
	/** Picks the field that names these objects in summaries and detail labels, e.g. "method". */
	title?: string;
	/** Hides the field; a table column starts hidden and stays listed. `false` shows a rare column. */
	hidden?: boolean;
	/** Masks the value itself: shown, searched, copied and exported only as its mask. */
	mask?: Mask;
	/** Keeps a table column at an edge while the table scrolls sideways. */
	pinned?: 'start' | 'end';
	/** Shows a table column in full on a line of its own under each row, rather than as a column. */
	detail?: boolean;
	/** On the table, puts every column below its row, each row a card; a column's own `detail` wins. */
	cards?: boolean;
	/** With `cards`: lays at most this many cards side by side; a narrow pane fits fewer. Unset, one. */
	cardsPerRow?: number;
	format?: FormatKind;
	/** With `format: "code"`: names the code's language by its file's extension (`ts`, `css`), said rather than guessed. */
	language?: string;
	/**
	 * Make each value a link: `{value}` is the value as written, encoded, in an http(s) template,
	 * e.g. "https://store.steampowered.com/app/{value}", or in a path beside the data ("{value}"),
	 * which the host opens. A template without the token is ignored.
	 */
	linkTemplate?: string;
	/** With `linkTemplate`: leaves out the link in a row whose value in this column is true (a file that doesn't open). */
	linkUnless?: ColumnKey;
	/**
	 * Sets a simple value as markdown would: `h1`–`h6` a heading (in an object, without its
	 * field's name), `bold`, `italic`, `underline`; several at once, one heading level at most.
	 */
	text?: TextStyle[];
	/**
	 * Sets where a table cell's value too wide for its column loses characters: `middle` keeps its end
	 * (a path's file name, an ID's last characters), `end` its start, `none` wraps it whole.
	 * Unset, paths and IDs lose their middle and other text wraps.
	 */
	ellipsis?: Ellipsis;
	currency?: string;
	/**
	 * Multiply every number by this before showing it, for a column written in thousands or 万元
	 * (`10000` reads 1,234 as 12,340,000). The tooltip keeps the value as the data has it.
	 */
	multiplier?: number;
	/** Says what a number counts: a duration's unit, or a percentage's scale. */
	sourceUnit?: SourceUnit;
	decimals?: number;
	/**
	 * Gives the digits after the decimal point every number is written with (`1004.40`: 2), which they
	 * keep; a CSV's or markdown table's column states it. `decimals` wins over it.
	 */
	sourceDecimals?: number;
	view?: View;
	/** Lists the table columns to show, in this order. */
	columns?: ColumnKey[];
	/** Pulls nested fields up as table columns, beside the field they come from; the rest still show. */
	add?: ColumnKey[];
	/**
	 * Splits a table into the objects of its nested lists, one row each, beside what it sits under: the
	 * lists named in turn, `["departments", "projects"]` for a row per project of each department.
	 */
	unnest?: string[];
	/** Holds a table column's width in px, as dragging its edge sets it. */
	width?: number;
	pageSize?: number;
	/**
	 * Puts a table's page controls above it, below it or both, whatever the reader's display settings say;
	 * `none`: no pages, every row in one, only those on screen drawn.
	 */
	pager?: PagerPlace | 'none';
	collapsed?: boolean;
	/** Shows a total of a table column in the footer row. */
	aggregate?: Aggregate;
	/** Colors a number column by value: shaded cells, a bar, or blue/red around zero. */
	scale?: ColorScale;
	/** Gives the values the color scale runs between, low to high; unset, the column's own lowest and highest. */
	range?: [number, number];
	/** Convert a money column to one currency for totals, sorting and charts. */
	convert?: Conversion;
	/** Groups the table by this column when it opens. */
	groupBy?: ColumnKey;
	/**
	 * Nests table rows by this column's `/`-separated paths (`docs/setup.md`): each folder a line
	 * that opens and shuts, each row under it named by its last segment.
	 */
	tree?: ColumnKey;
	/** Sets the period a date `groupBy` column's rows are grouped by; unset, one picked from the dates' span. */
	period?: GroupPeriod;
	/** Shows a chart above a grouped table. */
	chart?: ChartKind;
	/** Picks the number column the chart sums per group; a row count without one. A spread's number column. */
	measure?: ColumnKey;
	/** Picks the column whose values stack within each bar. */
	split?: ColumnKey;
	/** With `view: "graph"`: names the columns each row joins, e.g. "origin" and "destination". */
	from?: ColumnKey;
	to?: ColumnKey;
	/** Gives a chip color per value, e.g. { "on hold": "warn" }. */
	tones?: Record<string, NamedTone>;
	/** With `view: "tiles"`: picks the icon a row's tile shows for this column's value, e.g. { "folder": "folder" }. */
	icons?: Record<string, TileIcon>;
	/** With `view: "tiles"`: sets how big the tiles are; unset, medium. */
	tileSize?: TileSize;
	/** With `view: "tiles"`: names the field whose value, where a row has one, marks its tile with that value's icon (its `icons` option) and name (its `values` option) on hover: a folder that isn't there. */
	badge?: string;
	/** Gives what a value reads as, e.g. { "P": "Paid" }; the value itself shows on hover. */
	values?: Record<string, string>;
	/** Says what the field means, on hover over its name. */
	description?: string;
	/** Puts table columns first, in this order; columns it doesn't name follow, unlike `columns`. */
	order?: ColumnKey[];
	/**
	 * Draws a table's rows as dots: one number column across, another up, optionally colored by a
	 * third. With `quadrants`, split into four at the middle of each axis's scale (or at `split`),
	 * each dot named, the quarters named by the four names given (top right, top left, bottom left,
	 * bottom right, as Mermaid's quadrant charts number them) or not at all (`true`).
	 */
	scatter?: {
		x: ColumnKey;
		y: ColumnKey;
		color?: ColumnKey;
		quadrants?: true | [string, string, string, string];
		split?: { x?: number; y?: number };
	};
	/** Sorts the table when it opens. */
	sort?: SortOption;
	/** Filters the column when the table opens (filterFromOption reads it against the column). */
	filter?: FilterOption;
	/**
	 * Sets how a comparison (`view: "pivot"` or `"diff"`, files opened together) compares this and
	 * everything inside it; `false`: not compared, still shown. On the comparison itself, every value.
	 */
	compare?: false | CompareOption;
}

/** Lists what a comparison lets pass as the same; see {@link FieldOptions.compare}. */
export interface CompareOption {
	/** Compares a list as a set: the same items in any order. */
	unordered?: boolean;
	/** Matches a list's items by this field, in any order; on the list itself, not inherited. */
	by?: string;
	/** Numbers this far apart are the same. */
	tolerance?: number;
	/** Numbers apart by at most this fraction of the larger are the same: 0.01 is 1%. */
	relative?: number;
	/** Text the same but for letter case is the same. */
	ignoreCase?: boolean;
	/** Text the same but for spaces at its ends is the same. */
	trim?: boolean;
}

const COMPARE_FLAGS = ['unordered', 'ignoreCase', 'trim'] as const;
const COMPARE_NUMBERS = ['tolerance', 'relative'] as const;

/** Holds `false`, or an object of {@link CompareOption}'s options, each of its type. */
export function parseCompare(v: unknown): false | CompareOption | undefined {
	if (v === false) return false;
	if (!isPlainObject(v)) return undefined;
	const out: CompareOption = {};
	for (const [k, x] of Object.entries(v)) {
		if (isOneOf(COMPARE_FLAGS, k) && typeof x === 'boolean') out[k] = x;
		else if (
			isOneOf(COMPARE_NUMBERS, k)
			&& typeof x === 'number'
			&& Number.isFinite(x)
			&& x >= 0
		)
			out[k] = x;
		else if (k === 'by' && typeof x === 'string' && x) out.by = x;
		else return undefined;
	}
	return out;
}

export interface SortOption {
	by: ColumnKey;
	dir: SortDir;
}

/**
 * Names how a cell is empty, as the table shows it: no such field (—), `null`, or `""`. An API may
 * mean different things by them (not sent, cleared, typed blank); a CSV can only have `""`.
 */
export type EmptyKind = 'missing' | 'null' | 'emptyString';
export const EMPTY_KINDS: readonly EmptyKind[] = [
	'missing',
	'null',
	'emptyString'
];

/** Holds a value a filter names: as the data holds it, `null` for an empty cell. */
export type FilterValue = string | number | boolean | null;

/**
 * Describes a column's filter as an aui file writes it: the values to keep (`["paid", "shipped"]`),
 * `"duplicates"`, or one object: a number range (`min`, `max`), a day range (`from`, `to`, as
 * `yyyy-mm-dd`), either with values left out (`except`), or `except` alone, or terms the value
 * contains (`contains`) or equals (`equals`), or `"empty"`, `"notEmpty"`, or `empty` with the kinds
 * of empty cell to keep (`{ "empty": ["null"] }`).
 */
export type FilterOption =
	| FilterValue[]
	| 'duplicates'
	| 'empty'
	| 'notEmpty'
	| {
			empty?: EmptyKind[];
			min?: number;
			max?: number;
			from?: string;
			to?: string;
			except?: FilterValue[];
			contains?: string[];
			equals?: string[];
	  };

export type AuiOptions = Record<string, FieldOptions>;
export type Path = readonly (string | number)[];

/** Caps the width a column's `width` option may set, in px. */
export const MAX_WIDTH = 4000;
/** Caps the `cardsPerRow` option: past this a card is narrower than its labels on any screen. */
export const MAX_CARDS_PER_ROW = 12;

/** Marks "every row" as a path segment when resolving a table column's option. Matches only `*`. */
export const EACH = internalKey('*');

interface Rule {
	/** Stays undefined for a bare field name, which matches at any depth. */
	segments?: string[];
	specificity: number;
	fieldOptions: FieldOptions;
}

/** Matches a JSONPath segment: `['a.b']` or `["a.b"]` (a key with dots), `[2]`, `[*]`, `[]`, or `.name`. */
const SEGMENT =
	/\[(['"])((?:\\.|(?!\1)[^\\])*)\1\]|\[(\d*|\*)\]|\.?([^.[\]]+)/y;

/** Reads the key a SEGMENT match quotes: JSON's escapes in double quotes, a backslash before any character in single. */
const quotedKey = (m: RegExpExecArray) =>
	m[1] === '"'
		? (JSON.parse(`"${m[2]}"`) as string)
		: m[2].replace(/\\(.)/g, '$1');

/**
 * Turns `$.orders[].amount`, `orders.*.amount` and `orders[2].id` into segments, and `amount` into a name rule.
 * A key with dots or brackets in it is quoted, as JSONPath (RFC 9535) writes it: `$.diff['count.added']`.
 */
export function parsePattern(pattern: string): string[] | undefined {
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
			segments.push(quotedKey(m));
		} else if (m[3] !== undefined) segments.push(m[3] === '' ? '*' : m[3]);
		else segments.push(m[4]);
	}
	return segments.length === 1 && !s.startsWith('$') && !bracketed
		? undefined
		: segments;
}

/**
 * Turns a path into a pattern that matches it alone: `["orders", 0, "a.b"]` → `$.orders[0]["a.b"]`;
 * EACH, a table's every row, as `[]`.
 */
export function pathPattern(path: Path): string {
	const segment = (p: string | number) => {
		if (typeof p === 'number') return `[${p}]`;
		if (p === EACH) return '[]';
		const plain = /^[^.[\]'"*\s]+$/.test(p) && !/^\d+$/.test(p);
		return plain ? `.${p}` : `[${JSON.stringify(p)}]`;
	};
	return `$${path.map(segment).join('')}`;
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
		if (m[1]) path.push(quotedKey(m));
		else if (m[3] !== undefined) {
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
	if (parsePattern(s) !== undefined) {
		// `$.status` and `$[0]` follow the prefix as they are; `orders[0]` is `$.orders[0]`.
		const rooted = s.startsWith('$') || s.startsWith('[');
		return [prefix + (rooted ? s.replace(/^\$/, '') : `.${s}`)];
	}
	const found = new Set<string>();
	const walk = (v: unknown, path: (string | number)[]) => {
		if (Array.isArray(v)) for (const item of v) walk(item, [...path, EACH]);
		else if (isPlainObject(v))
			for (const [k, child] of Object.entries(v)) {
				if (k === s) found.add(pathPattern([...under, ...path, k]));
				walk(child, [...path, k]);
			}
	};
	walk(value(), []);
	return [...found];
}

/** Stands for every item of a list as a path segment, `[*]` in an option key. */
export const EVERY = Symbol('every item');
export type EverySegment = string | number | typeof EVERY;

/** Builds the option key of a path that may say every item of a list: `$.orders[*].amount`. */
export const everyPattern = (path: EverySegment[]): string =>
	`$${path.map((s) => (s === EVERY ? '[*]' : pathPattern([s]).slice(1))).join('')}`;

const compiled = new WeakMap<
	AuiOptions,
	{ names: Map<string, FieldOptions>; paths: Rule[] }
>();

function compile(auiOptions: AuiOptions) {
	let c = compiled.get(auiOptions);
	if (c) return c;
	const names = new Map<string, FieldOptions>();
	const paths: Rule[] = [];
	for (const [pattern, fieldOptions] of Object.entries(auiOptions)) {
		const segments = parsePattern(pattern);
		if (segments === undefined) names.set(pattern.trim(), fieldOptions);
		else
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

function matches(segments: string[], path: Path): boolean {
	if (segments.length !== path.length) return false;
	return segments.every((s, i) => {
		const p = path[i];
		if (s === '*') return true;
		return p !== EACH && s === String(p);
	});
}

/** Returns the field name a name rule matches at `path`: its last segment, when that is a field and not a list's items. */
function fieldName(path: Path): string | undefined {
	const last = path[path.length - 1];
	return typeof last === 'string' && last !== EACH ? last : undefined;
}

/** Merges every option that applies to `path`: name rules first, then path rules, most specific last. */
export function resolveOptions(
	auiOptions: AuiOptions | undefined,
	path: Path
): FieldOptions | undefined {
	if (!auiOptions || path.length === 0) return undefined;
	const { names, paths } = compile(auiOptions);
	const name = fieldName(path);
	const byName = name === undefined ? undefined : names.get(name);
	let out: FieldOptions | undefined = byName ? { ...byName } : undefined;
	for (const r of paths)
		if (matches(r.segments!, path)) out = { ...out, ...r.fieldOptions };
	return out;
}

/** Lays one option over another, option by option: the reader's over a schema's. `values` merge. */
export function layered(
	under: FieldOptions | undefined,
	over: FieldOptions | undefined
) {
	if (!under) return over;
	if (!over) return under;
	return {
		...under,
		...over,
		...((under.values || over.values) && {
			values: { ...under.values, ...over.values }
		})
	};
}

/** Lists the keys whose options apply to `path`, as resolveOptions finds them; `"$"` for the root. */
export function matchingKeys(auiOptions: AuiOptions, path: Path): string[] {
	if (path.length === 0) return '$' in auiOptions ? ['$'] : [];
	const name = fieldName(path);
	return Object.keys(auiOptions).filter((pattern) => {
		const segments = parsePattern(pattern);
		if (segments) return matches(segments, path);
		return name !== undefined && pattern.trim() === name;
	});
}

export interface ParsedAui {
	auiOptions: AuiOptions;
	errors: string[];
	/** The text isn't JSON at all, so callers can keep the last good options while it's being typed. */
	invalid?: boolean;
}

function parseConversion(o: unknown): Conversion | undefined {
	if (!isPlainObject(o)) return undefined;
	const c: Conversion = {};
	if (typeof o.to === 'string') c.to = o.to;
	if (typeof o.rate === 'string') c.rate = o.rate;
	if (typeof o.divide === 'boolean') c.divide = o.divide;
	if (isPlainObject(o.rates)) {
		const entries = Object.entries(o.rates).filter(
			([, r]) => typeof r === 'number'
		);
		if (entries.length)
			c.rates = Object.fromEntries(entries) as Record<string, number>;
	}
	return c.rate || c.rates ? c : undefined;
}

/**
 * Parses `{ "x": "useful", "y": "cool" }`, with `"color"`, and for a quadrant chart `"quadrants"`
 * (`true`, or four names) and `"split": { "x": 3 }`.
 */
function parseScatter(v: unknown): FieldOptions['scatter'] {
	if (!isPlainObject(v)) return undefined;
	const { x, y, color, quadrants, split } = v;
	const known = ['x', 'y', 'color', 'quadrants', 'split'];
	if (
		typeof x !== 'string'
		|| typeof y !== 'string'
		|| !x
		|| !y
		|| !Object.keys(v).every((k) => known.includes(k))
		|| (color !== undefined && typeof color !== 'string')
	)
		return undefined;
	const named =
		Array.isArray(quadrants)
		&& quadrants.length === 4
		&& quadrants.every((q) => typeof q === 'string');
	if (quadrants !== undefined && quadrants !== true && !named) return undefined;
	const at = (n: unknown) =>
		typeof n === 'number' && Number.isFinite(n) ? n : undefined;
	if (
		split !== undefined
		&& !(
			isPlainObject(split)
			&& Object.keys(split).every((k) => k === 'x' || k === 'y')
			&& Object.values(split).every((n) => at(n) !== undefined)
		)
	)
		return undefined;
	return {
		x: columnKey(x),
		y: columnKey(y),
		...(color && { color: columnKey(color) }),
		...(quadrants !== undefined && {
			quadrants: named ? (quadrants as [string, string, string, string]) : true
		}),
		...(isPlainObject(split) && {
			split: {
				...(at(split.x) !== undefined && { x: at(split.x) }),
				...(at(split.y) !== undefined && { y: at(split.y) })
			}
		})
	};
}

/** Parses `"amount"` (ascending) or `{ "by": "amount", "dir": "desc" }`. */
function parseSort(v: unknown): SortOption | undefined {
	if (typeof v === 'string' && v) return { by: columnKey(v), dir: 'asc' };
	if (
		!isPlainObject(v)
		|| typeof v.by !== 'string'
		|| !v.by
		|| !Object.keys(v).every((k) => k === 'by' || k === 'dir')
	)
		return undefined;
	if (v.dir !== undefined && v.dir !== 'asc' && v.dir !== 'desc')
		return undefined;
	return { by: columnKey(v.by), dir: v.dir ?? 'asc' };
}

export const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FILTER_KEYS = [
	'min',
	'max',
	'from',
	'to',
	'except',
	'contains',
	'equals',
	'empty'
];
const isFilterValue = (x: unknown): x is FilterValue =>
	x === null || ['string', 'number', 'boolean'].includes(typeof x);
/**
 * Reads a filter's list of values; an integer past 2^53 as its digits, the text a column's checklist
 * knows it by, so the options stay JSON. Undefined when one isn't a value.
 */
const filterValues = (list: unknown[]): FilterValue[] | undefined => {
	const values = list.map((x) => (typeof x === 'bigint' ? String(x) : x));
	return values.every(isFilterValue) ? values : undefined;
};
const isTextList = (x: unknown): x is string[] =>
	Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'string');

/** Parses a filter option as FilterOption describes it; one kind of filter per object, never two mixed. */
function parseFilter(v: unknown): FilterOption | undefined {
	if (v === 'duplicates' || v === 'empty' || v === 'notEmpty') return v;
	if (Array.isArray(v)) return filterValues(v);
	if (!isPlainObject(v)) return undefined;
	const keys = Object.keys(v);
	if (!keys.length || !keys.every((k) => FILTER_KEYS.includes(k)))
		return undefined;
	if (v.empty !== undefined) {
		const kinds = v.empty;
		return keys.length === 1
			&& Array.isArray(kinds)
			&& kinds.length > 0
			&& kinds.every((k) => isOneOf(EMPTY_KINDS, k))
			? { empty: [...new Set(kinds)] }
			: undefined;
	}
	if (v.contains !== undefined || v.equals !== undefined) {
		if (keys.length !== 1) return undefined;
		return isTextList(v.contains ?? v.equals) ? v : undefined;
	}
	const numbers = v.min !== undefined || v.max !== undefined;
	const days = v.from !== undefined || v.to !== undefined;
	if (numbers && days) return undefined;
	const number = (x: unknown) =>
		x === undefined || (typeof x === 'number' && Number.isFinite(x));
	const day = (x: unknown) =>
		x === undefined || (typeof x === 'string' && DAY.test(x));
	if (!number(v.min) || !number(v.max) || !day(v.from) || !day(v.to))
		return undefined;
	if (v.except !== undefined) {
		const except = Array.isArray(v.except) ? filterValues(v.except) : undefined;
		if (!except) return undefined;
		if (numbers && !except.every((x) => typeof x === 'number'))
			return undefined;
		if (days && !except.every(day)) return undefined;
		return { ...v, except };
	}
	return v;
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
function canonical(value: unknown): string {
	return JSON.stringify(value, (_, v: unknown) => {
		if (typeof v === 'bigint') return String(v);
		return isPlainObject(v)
			? Object.fromEntries(Object.entries(v).sort(([p], [q]) => order(p, q)))
			: v;
	});
}

/**
 * Reads an aui or labels file's text as the object it has to hold, or says what's wrong with it: empty
 * text is nothing wrong, text that isn't JSON is `invalid` (the last good parse stays).
 */
function objectIn(
	text: string,
	notObject: PlainKey
): { object: Record<string, unknown> } | { errors: string[]; invalid?: true } {
	if (!text.trim()) return { errors: [] };
	let raw: unknown;
	try {
		raw = parseJson(text);
	} catch (e) {
		return {
			errors: [messageOf(e)],
			invalid: true
		};
	}
	return isPlainObject(raw) ? { object: raw } : { errors: [t(notObject)] };
}

/** Reads the object an aui or labels file holds, or gives the parse of a file that holds none. */
function objectOrParsed(
	text: string,
	notObject: PlainKey
): { object: Record<string, unknown> } | ParsedAui {
	const read = objectIn(text, notObject);
	return 'object' in read ? read : { auiOptions: {}, ...read };
}

/** Returns the `select` option's query on `$`: trimmed, blank as none, none for markdown, which shows whole. */
export const selectQuery = (auiOptions: AuiOptions, markdown: boolean) =>
	markdown ? undefined : auiOptions.$?.select?.trim() || undefined;

/** Parses the options editor text. Bad entries are dropped and reported, the rest still apply. */
export function parseAui(text: string): ParsedAui {
	const read = objectOrParsed(text, 'aui.errorNotObject');
	if (!('object' in read)) return read;
	const raw = read.object;

	const auiOptions: AuiOptions = {};
	const errors: string[] = [];
	for (const [pattern, h] of Object.entries(raw)) {
		if (!isPlainObject(h)) {
			errors.push(t('aui.errorEntryNotObject', { pattern }));
			continue;
		}
		const fieldOptions: FieldOptions = {};
		for (const [name, v] of Object.entries(h)) {
			// Every option of FieldOptions has its case: one without fails to compile at `default`, where
			// any other name lands.
			const k = name as keyof FieldOptions;
			const bad = () =>
				errors.push(
					t('aui.errorUnsupportedValue', {
						pattern,
						option: k,
						value: stringify(v)
					})
				);
			switch (k) {
				case 'heading':
					if (pattern !== '$')
						errors.push(t('aui.errorRootOnly', { pattern, option: k }));
					else if (typeof v === 'string') fieldOptions.heading = v;
					else bad();
					break;
				case 'select': {
					if (pattern !== '$') {
						errors.push(t('aui.errorRootOnly', { pattern, option: k }));
						break;
					}
					if (typeof v !== 'string' || !v.trim()) {
						bad();
						break;
					}
					const e = queryError(v.trim());
					if (e)
						errors.push(
							t('aui.errorSelect', {
								message: e.message,
								at: e.position === undefined ? '?' : String(e.position + 1)
							})
						);
					else fieldOptions.select = v.trim();
					break;
				}
				case 'label':
				case 'title':
				case 'badge':
				case 'currency':
				case 'description':
				case 'language':
					if (typeof v === 'string') fieldOptions[k] = v;
					else bad();
					break;
				// Options name columns by their keys.
				case 'groupBy':
				case 'tree':
				case 'linkUnless':
				case 'measure':
				case 'split':
				case 'from':
				case 'to':
					if (typeof v === 'string') fieldOptions[k] = columnKey(v);
					else bad();
					break;
				case 'chart':
					if (isOneOf(CHARTS, v)) fieldOptions.chart = v;
					else bad();
					break;
				case 'period':
					if (isOneOf(PERIODS, v)) fieldOptions.period = v;
					else bad();
					break;
				case 'pinned':
					if (v === 'start' || v === 'end') fieldOptions.pinned = v;
					else bad();
					break;
				case 'hidden':
				case 'detail':
				case 'cards':
				case 'collapsed':
					if (typeof v === 'boolean') fieldOptions[k] = v;
					else bad();
					break;
				case 'decimals':
				case 'sourceDecimals':
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= 0
						&& v <= MAX_DECIMALS
					)
						fieldOptions[k] = v;
					else bad();
					break;
				case 'multiplier':
					if (typeof v === 'number' && Number.isFinite(v) && v !== 0)
						fieldOptions.multiplier = v;
					else bad();
					break;
				case 'width':
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= 1
						&& v <= MAX_WIDTH
					)
						fieldOptions[k] = v;
					else bad();
					break;
				case 'pageSize':
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= PAGE_SIZES.min
						&& v <= PAGE_SIZES.max
					)
						fieldOptions[k] = v;
					else bad();
					break;
				case 'cardsPerRow':
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= 1
						&& v <= MAX_CARDS_PER_ROW
					)
						fieldOptions[k] = v;
					else bad();
					break;
				case 'pager':
					if (isOneOf(PAGER_PLACES, v) || v === 'none') fieldOptions.pager = v;
					else bad();
					break;
				case 'format':
					if (typeof v === 'string' && formats().includes(v))
						fieldOptions.format = v;
					else bad();
					break;
				case 'linkTemplate':
					if (isLinkTemplate(v)) fieldOptions.linkTemplate = v;
					else bad();
					break;
				case 'text': {
					const list: unknown[] = Array.isArray(v) ? v : [v];
					if (
						list.length > 0
						&& list.every((s): s is TextStyle => isOneOf(TEXT_STYLES, s))
						&& list.filter((s) => s.startsWith('h')).length <= 1
					)
						fieldOptions.text = list;
					else bad();
					break;
				}
				case 'ellipsis':
					if (isOneOf(ELLIPSES, v)) fieldOptions.ellipsis = v;
					else bad();
					break;
				case 'sourceUnit':
					if (
						isOneOf(DURATION_UNITS, v)
						|| isOneOf(PERCENT_SCALES, v)
						|| isOneOf(BITRATE_UNITS, v)
						|| isOneOf(BASIS_POINT_UNITS, v)
					)
						fieldOptions.sourceUnit = v;
					else bad();
					break;
				case 'view':
					if (typeof v === 'string' && views().includes(v))
						fieldOptions.view = v;
					else bad();
					break;
				case 'aggregate':
					if (isOneOf(AGGREGATES, v)) fieldOptions.aggregate = v;
					else bad();
					break;
				case 'scale':
					if (isOneOf(SCALES, v)) fieldOptions.scale = v;
					else bad();
					break;
				case 'mask':
					if (isOneOf(MASKS, v)) fieldOptions.mask = v;
					else bad();
					break;
				case 'range':
					if (
						Array.isArray(v)
						&& v.length === 2
						&& v.every((x) => typeof x === 'number' && Number.isFinite(x))
						&& (v[0] as number) < (v[1] as number)
					)
						fieldOptions.range = [v[0] as number, v[1] as number];
					else bad();
					break;
				case 'dateFormat':
					if (isOneOf(DATE_FORMATS, v)) fieldOptions.dateFormat = v;
					else bad();
					break;
				case 'sourceZone':
					if (isTimeZone(v)) fieldOptions.sourceZone = v;
					else bad();
					break;
				case 'sourceClock':
					if (isOneOf(CLOCK_READINGS, v)) fieldOptions.sourceClock = v;
					else bad();
					break;
				case 'convert': {
					const c = parseConversion(v);
					if (c) fieldOptions.convert = c;
					else bad();
					break;
				}
				case 'columns':
				case 'order':
				case 'add':
					if (Array.isArray(v) && v.every((c) => typeof c === 'string'))
						fieldOptions[k] = v.map(columnKey);
					else bad();
					break;
				case 'unnest':
					if (
						Array.isArray(v)
						&& v.length > 0
						&& v.every((c) => typeof c === 'string' && c !== '')
					)
						fieldOptions.unnest = v;
					else bad();
					break;
				case 'tileSize':
					if (isOneOf(TILE_SIZES, v)) fieldOptions.tileSize = v;
					else bad();
					break;
				case 'icons':
					if (
						isPlainObject(v)
						&& Object.values(v).every((i) => isOneOf(TILE_ICONS, i))
					)
						fieldOptions.icons = v as Record<string, TileIcon>;
					else bad();
					break;
				case 'tones':
					if (
						isPlainObject(v)
						&& Object.values(v).every((t) => isOneOf(NAMED_TONES, t))
					)
						fieldOptions.tones = v as Record<string, NamedTone>;
					else bad();
					break;
				case 'values':
					if (isTextMap(v)) fieldOptions.values = v;
					else bad();
					break;
				case 'scatter': {
					const s = parseScatter(v);
					if (s) fieldOptions.scatter = s;
					else bad();
					break;
				}
				case 'sort': {
					const s = parseSort(v);
					if (s) fieldOptions.sort = s;
					else bad();
					break;
				}
				case 'compare': {
					const c = parseCompare(v);
					if (c !== undefined) fieldOptions.compare = c;
					else bad();
					break;
				}
				case 'filter': {
					const f = parseFilter(v);
					if (f) fieldOptions.filter = f;
					else bad();
					break;
				}
				default:
					k satisfies never;
					errors.push(t('aui.errorUnknownOption', { pattern, option: name }));
			}
		}
		setOwn(auiOptions, pattern, fieldOptions);
	}
	return { auiOptions, errors };
}

const isTextMap = (v: unknown): v is Record<string, string> =>
	isPlainObject(v) && Object.values(v).every((t) => typeof t === 'string');

/**
 * Holds a labels file: one language's wording for the data, keyed like options. A field's label alone
 * (`"amount": "Částka"`), or with what its values read as
 * (`"status": { "label": "Stav", "values": { "paid": "Zaplaceno" } }`).
 */
export function parseLabels(text: string): ParsedAui {
	const read = objectOrParsed(text, 'aui.errorLabelsNotObject');
	if (!('object' in read)) return read;
	const raw = read.object;
	const auiOptions: AuiOptions = {};
	const errors: string[] = [];
	for (const [pattern, v] of Object.entries(raw)) {
		const fieldOptions = labelOptions(v);
		if (fieldOptions) setOwn(auiOptions, pattern, fieldOptions);
		else errors.push(t('aui.errorBadLabel', { pattern }));
	}
	return { auiOptions, errors };
}

/** Holds one field's wording in one language: its label, or `{ "label", "values" }`. */
function labelOptions(v: unknown): FieldOptions | undefined {
	if (typeof v === 'string') return { label: v };
	if (
		isPlainObject(v)
		&& Object.keys(v).every((k) => k === 'label' || k === 'values')
		&& (v.label === undefined || typeof v.label === 'string')
		&& (v.values === undefined || isTextMap(v.values))
	)
		return v;
	return undefined;
}

const LANGUAGE_ONLY = new RegExp(`^${LANGUAGE_TAG}$`, 'i');

export interface ParsedAllLanguages {
	/** Holds each language's wording, as one language's labels file would give it. */
	byLanguage: Record<string, AuiOptions>;
	errors: string[];
	invalid?: boolean;
}

/**
 * Holds labels in every language: each key's wording by language, as one language's file words it
 * (`"status": { "en": "Status", "cs": { "label": "Stav", "values": { "paid": "zaplaceno" } } }`).
 * A data file's own (`orders.labels.json`) is keyed like options; a folder's (`labels.json`) by
 * field name, as it words every file in the folder: `keys: 'name'` reports a path among them.
 */
export function parseAllLanguages(
	text: string,
	keys: 'pattern' | 'name' = 'pattern'
): ParsedAllLanguages {
	const byLanguage: Record<string, AuiOptions> = {};
	const read = objectIn(text, 'aui.errorLabelsNotObject');
	if (!('object' in read)) return { byLanguage, ...read };
	const raw = read.object;
	const errors: string[] = [];
	for (const [pattern, entry] of Object.entries(raw)) {
		if (keys === 'name' && parsePattern(pattern) !== undefined) {
			errors.push(t('aui.errorLabelsFieldName', { pattern }));
			continue;
		}
		if (
			!isPlainObject(entry)
			|| !Object.keys(entry).every((l) => LANGUAGE_ONLY.test(l))
		) {
			errors.push(t('aui.errorLabelsByLanguage', { pattern }));
			continue;
		}
		for (const [lang, v] of Object.entries(entry)) {
			const fieldOptions = labelOptions(v);
			if (fieldOptions) (byLanguage[lang] ??= {})[pattern] = fieldOptions;
			else errors.push(t('aui.errorBadLabelIn', { pattern, lang }));
		}
	}
	return { byLanguage, errors };
}

/** Holds the text of each file a document's labels come from. */
export interface LabelTexts {
	/** Holds one language's files beside the data (`orders.cs.labels.json`), by language. */
	byLanguage?: Record<string, string>;
	/** Holds the data's own file in every language: `orders.labels.json`. */
	own?: string;
	/** Holds the `labels.json` of the data's folder and of those above it, nearest first. */
	folders?: string[];
}

/**
 * Picks the wording in the reader's language from every labels file there is. The closest language
 * wins (cs-CZ, then cs, then English); within one language, the narrower file: a folder's
 * `labels.json` under one nearer to the data, under the data's own file in every language, under
 * its file in that one language.
 */
export function labelsFor(files: LabelTexts, language: string): AuiOptions {
	const layers: Record<string, AuiOptions>[] = [
		...[...(files.folders ?? [])]
			.reverse()
			.map((f) => parseAllLanguages(f, 'name').byLanguage),
		...(files.own === undefined
			? []
			: [parseAllLanguages(files.own).byLanguage]),
		Object.fromEntries(
			Object.entries(files.byLanguage ?? {}).map(([l, text]) => [
				l,
				parseLabels(text).auiOptions
			])
		)
	];
	let out: AuiOptions = {};
	for (const lang of [...fallbackChain(language)].reverse())
		for (const layer of layers)
			for (const [l, auiOptions] of Object.entries(layer))
				if (l.toLowerCase() === lang.toLowerCase())
					out = withLabels(out, auiOptions);
	return out;
}

/** Holds one field of the document as a shared `labels.json` words it, and which file that is. */
export interface SharedLabel {
	field: string;
	/** Holds its name in the reader's language; undefined when the file words only its values. */
	label?: string;
	/** Holds the file's path, e.g. `tables/labels.json`. */
	from: string;
}

/**
 * Lists the fields of the document that a folder's `labels.json` words in the reader's language, the
 * nearest file winning, with the file each comes from. Fields `own` already words are left out:
 * the Labels tab shows those in its editor.
 */
export function sharedLabels(
	folders: { name: string; text: string }[],
	language: string,
	fields: Iterable<string>,
	own: AuiOptions
): SharedLabel[] {
	const files = folders.map((f) => ({
		from: f.name,
		auiOptions: labelsFor({ folders: [f.text] }, language)
	}));
	const out: SharedLabel[] = [];
	for (const field of fields) {
		if (Object.hasOwn(own, field)) continue;
		const file = files.find((f) => Object.hasOwn(f.auiOptions, field));
		if (file)
			out.push({
				field,
				label: file.auiOptions[field].label,
				from: file.from
			});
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

/** Reads and parses the labels file in the reader's language, the nearest there is (cs-CZ, then cs). */
export function labelsIn(
	texts: Record<string, string>,
	language: string
): (ParsedAui & { lang: string }) | undefined {
	const keys = Object.keys(texts);
	const lang = fallbackChain(language)
		.map((l) => keys.find((k) => k.toLowerCase() === l.toLowerCase()))
		.find((k) => k !== undefined);
	return lang === undefined ? undefined : { lang, ...parseLabels(texts[lang]) };
}

/** Lays a labels file's wording over options; a value's own words merge with the options'. */
export function withLabels(
	auiOptions: AuiOptions,
	labels: AuiOptions
): AuiOptions {
	const out: AuiOptions = { ...auiOptions };
	for (const [pattern, l] of Object.entries(labels)) {
		const h = out[pattern];
		setOwn(out, pattern, {
			...h,
			...(l.label !== undefined && { label: l.label }),
			...((h?.values || l.values) && { values: { ...h?.values, ...l.values } })
		});
	}
	return out;
}
