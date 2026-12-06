import { DATE_BUCKETS, type DateBucket } from './shapes/buckets';
import { setOwn } from './record';
import type { Conversion } from './values/convert';
import { CLOCK_READINGS, type ClockReading } from './values/durations';
import {
	internalKey,
	isOneOf,
	isPlainObject,
	LANGUAGE_TAG,
	messageOf,
	order
} from './guards';
import { isLinkTemplate } from './values/links';
import { MAX_DECIMALS } from './values/number-format';
import { jsonString, parseJson, stringify } from './json';
import { queryError } from './jsonpath';
import { t, uiLanguage } from '../i18n/language.svelte';
import { fallbackChain, SOURCE } from '../i18n/index';
import { pluginViews, valueKinds } from '../plugins';
import { columnKey, REST, type ColumnKey } from './shape';
import { AGGREGATES, type Aggregate, type SortDir } from './table';
import {
	DATE_FORMATS,
	NAMED_TONES,
	type DateFormat,
	type Kind,
	type Tone
} from './values';
import { isTimeZone } from './values/dates';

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
	'link',
	'image',
	'email',
	'color',
	'boolean',
	'json',
	'markdown',
	'code'
] as const satisfies readonly FormatKind[];
/** Tells whether a format is one of the built-in ones, not a plugin's. */
export const isBuiltInFormat = (
	format: string
): format is (typeof FORMATS)[number] =>
	(FORMATS as readonly string[]).includes(format);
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

export const ELLIPSES = ['middle', 'end', 'none'] as const;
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
/** Lists the units a `sourceUnit` can be swapped for: those of the same kind (durations, bitrates…). */
export function unitsLike(unit: SourceUnit): readonly SourceUnit[] {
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
	'sparkles',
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
const CHARTS = ['bar', 'column', 'line', 'pie', 'treemap', 'boxPlot'] as const;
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
	 * Makes each value a link: `{value}` is the value as written, not as shown, URL-encoded, in an http(s) template,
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
	 * (`10000` reads 1,234 as 12,340,000). The tooltip shows the value as written.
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
	/**
	 * Lists the table columns to show, in this order: a column, or one worked out from others
	 * (`customer.name`, `items[].price:sum`). `REST` stands for the columns it doesn't name, in their
	 * own order; without it, they don't show.
	 */
	columns?: ColumnKey[];
	/**
	 * Adds a table column per formula, by name: `{ "total": "price * qty" }`. The formulas are our own
	 * (`infer/formula/`), checked when the table works them out, not when the aui file is read.
	 */
	compute?: Record<string, string>;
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
	/** Leaves out, when false, the value distribution under each heading that shows how the column's values divide up. */
	valueDistribution?: boolean;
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
	/**
	 * Picks the number column the chart sums per group; a row count without one. A spread's number column.
	 * One currency's amounts alone are a key of its own (`currencyMeasure`).
	 */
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
	/**
	 * On a list: notes on its items, by each item's key, the field its items are told apart by (see
	 * itemKeyField): a text for the item, or texts per field.
	 */
	notes?: ItemNotes;
	/**
	 * On a comparison: the changes a reviewer expects, by each item's key and field, with why. A change
	 * that matches one exactly, from and to, isn't counted as a change; any other change to the value is.
	 */
	expected?: ExpectedChanges;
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

/** Holds a value one cell holds, as written in an expected change: text, a number, true or false, null. */
export type CellValue = string | number | boolean | null;

/** Holds a change a reviewer expects between two versions of a value, and why. */
export interface ExpectedChange {
	from: CellValue;
	to: CellValue;
	note?: string;
}

/** Tells whether a value is one cell's: text, a number, true or false, null. */
export const isCellValue = (v: unknown): v is CellValue =>
	v === null || ['string', 'number', 'boolean'].includes(typeof v);

/** Holds the changes a comparison expects, by each item's key, then by field. */
export type ExpectedChanges = Record<string, Record<string, ExpectedChange>>;

/** Tells whether a value is an expected change in the aui file's notation: from, to, and maybe a note. */
const isExpectedChange = (v: unknown): v is ExpectedChange =>
	isPlainObject(v)
	&& isCellValue(v.from)
	&& isCellValue(v.to)
	&& Object.keys(v).every((k) => k === 'from' || k === 'to' || k === 'note')
	&& (v.note === undefined || typeof v.note === 'string');

/** Holds notes on a list's items, by each item's key: a text for the item, or texts per field. */
export type ItemNotes = Record<string, string | Record<string, string>>;

/** Lists what a comparison lets pass as the same; see {@link FieldOptions.compare}. */
export interface CompareOption {
	/** Compares a list as a set: the same items in any order. */
	unordered?: boolean;
	/** Matches a list's items by this field, in any order; on the list itself, not inherited. */
	by?: string;
	/** Numbers this far apart are the same: `0.01`, or a share of the larger, `"1%"`. */
	tolerance?: Tolerance;
	/** Text the same but for letter case is the same. */
	ignoreCase?: boolean;
	/** Text the same but for spaces at its ends is the same. */
	trim?: boolean;
}

const COMPARE_FLAGS = ['unordered', 'ignoreCase', 'trim'] as const;

/** Holds how far apart numbers may be: a difference, or a share of the larger as text, `"1%"`. */
export type Tolerance = number | `${number}%`;

const SHARE = /^(\d+(?:\.\d+)?)\s?%$/;

/** Reads a tolerance in the aui file's notation: a number, or a share as text (`"1%"`, `"0,5 %"`). */
export function parseTolerance(v: unknown): Tolerance | undefined {
	if (typeof v === 'number')
		return Number.isFinite(v) && v >= 0 ? v : undefined;
	if (typeof v !== 'string') return undefined;
	const share = SHARE.exec(v.trim().replace(',', '.'));
	return share ? `${Number(share[1])}%` : undefined;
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

/** Holds `false`, or an object of {@link CompareOption}'s options, each of its type. */
export function parseCompare(v: unknown): false | CompareOption | undefined {
	if (v === false) return false;
	if (!isPlainObject(v)) return undefined;
	const out: CompareOption = {};
	for (const [k, x] of Object.entries(v)) {
		if (isOneOf(COMPARE_FLAGS, k) && typeof x === 'boolean') out[k] = x;
		else if (k === 'tolerance' && parseTolerance(x) !== undefined)
			out.tolerance = parseTolerance(x);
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
 * Names how a cell is empty, as shown in the table: no such field (—), `null`, or `""`. An API may
 * mean different things by them (not sent, cleared, typed blank); a CSV can only have `""`.
 */
export type EmptyKind = 'missing' | 'null' | 'emptyString';
export const EMPTY_KINDS: readonly EmptyKind[] = [
	'missing',
	'null',
	'emptyString'
];

/** Holds a value a filter names: as written (a number by its value), `null` for an empty cell. */
export type FilterValue = string | number | boolean | null;

/**
 * Describes a column's filter in the aui file's notation: the values to keep (`["paid", "shipped"]`),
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

/** Holds a text for every language, or one text per culture: `{ "en": "Amount", "cs": "Částka" }`. */
export type Wording = string | Record<string, string>;
/** Holds one field's options as written in an aui file: its label and its values' words in every language given. */
export type WrittenOptions = Omit<FieldOptions, 'label' | 'values'> & {
	label?: Wording;
	values?: Record<string, Wording>;
};
/** Holds an aui file as written, keyed like {@link AuiOptions}; `inLanguage` picks one language's words. */
export type AuiFile = Record<string, WrittenOptions>;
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

/**
 * Turns a path into a pattern that matches it alone: `["orders", 0, "a.b"]` → `$.orders[0]["a.b"]`;
 * EACH, a table's every row, as `[]`.
 */
export function pathPattern(path: Path): string {
	const segment = (p: string | number) => {
		if (typeof p === 'number') return `[${p}]`;
		if (p === EACH) return '[]';
		const plain = /^[^.[\]'"*\s]+$/.test(p) && !/^\d+$/.test(p);
		return plain ? `.${p}` : `[${stringify(p)}]`;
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

/** Separates a measure's column from its currency in the measure's key: no field name holds it. */
const CURRENCY_OF_MEASURE = '\u0000';

/**
 * Names the measure of column `column`'s amounts in `currency` alone: a grouped chart offers one per
 * currency where the column holds several, as they don't add up.
 */
export const currencyMeasure = (column: string, currency: string) =>
	columnKey(`${column}${CURRENCY_OF_MEASURE}${currency}`);

/** Splits a measure's key into its column and, for one currency's amounts, that currency. */
export function measureParts(measure: string): {
	column: ColumnKey;
	currency?: string;
} {
	const at = measure.indexOf(CURRENCY_OF_MEASURE);
	return at < 0
		? { column: columnKey(measure) }
		: {
				column: columnKey(measure.slice(0, at)),
				currency: measure.slice(at + 1)
			};
}

/** Writes a measure in the aui file's notation: its column, or `{ column, currency }` for one currency's amounts. */
export function writtenMeasure(
	measure: string
): string | { column: string; currency: string } {
	const { column, currency } = measureParts(measure);
	return currency === undefined ? column : { column, currency };
}

/** Reads `measure`: a column, or `{ column, currency }` for its amounts in that currency alone. */
function parseMeasure(v: unknown): ColumnKey | undefined {
	if (typeof v === 'string') return columnKey(v);
	if (
		!isPlainObject(v)
		|| typeof v.column !== 'string'
		|| !v.column
		|| typeof v.currency !== 'string'
		|| !v.currency
		|| !Object.keys(v).every((k) => k === 'column' || k === 'currency')
	)
		return undefined;
	return currencyMeasure(v.column, v.currency);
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
	return isPlainObject(raw)
		? { object: raw }
		: { errors: [t('aui.errorNotObject')] };
}

/** Returns the `select` option's query on `$`: trimmed, blank as none, none for markdown, which shows whole. */
export const selectQuery = (auiOptions: AuiOptions, markdown: boolean) =>
	markdown ? undefined : auiOptions.$?.select?.trim() || undefined;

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

/** Holds an aui file as written: each `label` and value's wording in every language it gives. */
export interface ReadAui {
	file: AuiFile;
	errors: string[];
	/** The text isn't JSON at all, so callers can keep the last good options while it's being typed. */
	invalid?: boolean;
}

/**
 * Reads an aui file's text as written, its wording in every language. A folder's `aui.json`
 * (`keys: 'name'`) words every data file below it, so it is keyed by field name: a path is an error.
 */
export function readAui(
	text: string,
	keys: 'pattern' | 'name' = 'pattern'
): ReadAui {
	const read = objectIn(text);
	if (!('object' in read)) return { file: {}, ...read };
	const raw = read.object;

	const file: AuiFile = {};
	const errors: string[] = [];
	for (const [pattern, h] of Object.entries(raw)) {
		if (keys === 'name' && parsePattern(pattern) !== undefined) {
			errors.push(t('aui.errorFolderFieldName', { pattern }));
			continue;
		}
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
			// Every option of FieldOptions has its case: one without fails to compile at `default`, where
			// any other name lands.
			const k = name as keyof WrittenOptions;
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
				case 'label': {
					const w = wordingOf(v);
					if (w !== undefined) fieldOptions.label = w;
					else bad();
					break;
				}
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
				case 'valueDistribution':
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
					// "…" is "..." as an editor that turns three dots into one character writes it.
					if (Array.isArray(v) && v.every((c) => typeof c === 'string'))
						fieldOptions.columns = v.map((c) =>
							c === '…' ? REST : columnKey(c)
						);
					else bad();
					break;
				case 'compute':
					if (
						isPlainObject(v)
						&& Object.entries(v).every(
							([name, f]) =>
								name !== '' && typeof f === 'string' && f.trim() !== ''
						)
					)
						fieldOptions.compute = Object.fromEntries(
							Object.entries(v as Record<string, string>).map(([name, f]) => [
								name,
								f.trim()
							])
						);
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
				case 'expected':
					if (
						isPlainObject(v)
						&& Object.values(v).every(
							(fields) =>
								isPlainObject(fields)
								&& Object.values(fields).every(isExpectedChange)
						)
					)
						fieldOptions.expected = v as ExpectedChanges;
					else bad();
					break;
				case 'notes':
					if (
						isPlainObject(v)
						&& Object.values(v).every(
							(n) =>
								typeof n === 'string'
								|| (isPlainObject(n)
									&& Object.values(n).every((t) => typeof t === 'string'))
						)
					)
						fieldOptions.notes = v as ItemNotes;
					else bad();
					break;
				case 'values': {
					const wordings = isPlainObject(v)
						? Object.entries(v).map(([value, w]) => [value, wordingOf(w)])
						: [];
					if (isPlainObject(v) && wordings.every(([, w]) => w !== undefined))
						fieldOptions.values = Object.fromEntries(wordings) as Record<
							string,
							Wording
						>;
					else bad();
					break;
				}
				case 'scatter': {
					const s = parseScatter(v);
					if (s) fieldOptions.scatter = s;
					else bad();
					break;
				}
				case 'measure': {
					const m = parseMeasure(v);
					if (m) fieldOptions.measure = m;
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
		setOwn(file, pattern, fieldOptions);
	}
	return { file, errors };
}

const LANGUAGE_ONLY = new RegExp(`^${LANGUAGE_TAG}$`, 'i');

/** Reads a `label` or a value's wording: a text for every language, or an object of texts by culture. */
function wordingOf(v: unknown): Wording | undefined {
	if (typeof v === 'string') return v;
	if (
		!isPlainObject(v)
		|| !Object.entries(v).every(
			([lang, text]) => LANGUAGE_ONLY.test(lang) && typeof text === 'string'
		)
	)
		return undefined;
	const out: Record<string, string> = {};
	for (const [lang, text] of Object.entries(v))
		setOwn(out, lang.toLowerCase(), text);
	return out;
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
 * Merges aui files, the farthest first: a folder's `aui.json` above the data, then nearer folders', then
 * the data's own. A nearer file wins option by option; `label` and `values` merge culture by culture.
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
				setOwn(values, value, overWording(values[value], w)!);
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
