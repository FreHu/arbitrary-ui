// Defines every option of the aui file once: its type, its reader and its JSON Schema rules (aui-option.ts).
import { MEASURE_UNITS, type MeasureUnit } from './values/measures';
import { DATE_BUCKETS, type DateBucket } from './shapes/buckets';
import { setOwn } from './record';
import type { CellLooks, NumberLook } from './values/cell-looks';
import type { Conversion } from './values/convert';
import type { Marks } from './values/numerals';
import { CLOCK_READINGS } from './values/durations';
import { isOneOf, isPlainObject, LANGUAGE_TAG } from './guards';
import { MAX_DECIMALS } from './values/number-format';
import { queryError } from './jsonpath';
import { compileLink } from './formula/link';
import { errorText } from './formula/words';
import { t } from '../i18n/language.svelte';
import { pluginViews, valueKinds } from '../plugins';
import { columnKey, REST, type ColumnKey } from './shape';
import { AGGREGATES, type SortDir } from './table';
import { DATE_FORMATS, NAMED_TONES, type Kind, type Tone } from './values';
import { isTimeZone } from './values/dates';
import {
	DECIMAL_MARKS,
	isLocale,
	knownLocales,
	type SourceWriting
} from './values/source-locale';
import {
	column,
	custom,
	flag,
	oneOf,
	Refusal,
	text,
	whole,
	type JsonSchema,
	type OptionValue
} from './aui-option';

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
	'code',
	'version',
	'ip'
] as const satisfies readonly FormatKind[];
export type BuiltInFormat = (typeof FORMATS)[number];
/** Tells whether a format is one of the built-in ones, not a plugin's. */
export const isBuiltInFormat = (format: string): format is BuiltInFormat =>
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

export const ELLIPSES = ['middle', 'end', 'none'] as const;
export type Ellipsis = (typeof ELLIPSES)[number];
/** Names what a duration's number counts: the data rarely says, and 180 is 3 minutes or 0.18 s. */
export const DURATION_UNITS = ['us', 'ms', 's', 'min', 'h'] as const;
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
/** Lists the units a format shows a number by: what is worked out in another of their kind counts in one of these. */
export const FORMAT_UNITS = [
	...DURATION_UNITS,
	...PERCENT_SCALES,
	...BITRATE_UNITS,
	...BASIS_POINT_UNITS
] as const;
export type FormatUnit = (typeof FORMAT_UNITS)[number];
export type SourceUnit = FormatUnit | MeasureUnit;
export const SOURCE_UNITS: readonly SourceUnit[] = [
	...FORMAT_UNITS,
	...MEASURE_UNITS
];

/** Reads `sourceUnit`, the Greek mu as the micro sign it looks like. */
const sourceUnit = oneOf(SOURCE_UNITS);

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
	'tiles',
	'sparkline'
] as const;
export type BuiltInView = (typeof VIEWS)[number];
/** Names a built-in view, or one a plugin adds (see plugins.ts). */
export type View = BuiltInView | (string & {});
/** Lists the views an option can name: the built-in ones and those installed plugins draw on request. */
export const views = (): View[] => [
	...VIEWS,
	...pluginViews()
		.filter((v) => v.fromOptions)
		.map((v) => v.name)
];
/** Lists the icons a tile can show for a value (see the `icons` option): a folder, files by what they hold, a book, adding a file or folder, a clipboard, settings, and for a badge (the `badge` option) a warning and a lock. */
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
	'clipboard',
	'settings',
	'sparkles',
	'alert',
	'lock'
] as const;
export type TileIcon = (typeof TILE_ICONS)[number];
/** Lists how big a tiles view's tiles can be (see the `tileSize` option). */
export const TILE_SIZES = ['small', 'medium', 'large'] as const;
export type TileSize = (typeof TILE_SIZES)[number];
/** Says where a table puts its page controls: above it, below it, or both; `none` for no pages (see the `pager` option). */
export const PAGERS = ['top', 'bottom', 'both', 'none'] as const;
export type Pager = (typeof PAGERS)[number];
const PINNED_EDGES = ['start', 'end'] as const;
export const SCALES = ['shade', 'bar', 'diverge'] as const;
export type ColorScale = (typeof SCALES)[number];
/** Lists how a value is masked (mask.ts): `redact` whole, `ends` but for its last characters, `prefix` a secret but for its kind, `email` but for its first letter and domain. */
export const MASKS = ['redact', 'ends', 'prefix', 'email'] as const;
export type Mask = (typeof MASKS)[number];
export const CHARTS = [
	'bar',
	'column',
	'line',
	'pie',
	'treemap',
	'boxPlot'
] as const;
export type ChartKind = (typeof CHARTS)[number];
/** Lists what a date column's groups can span: a calendar period, or each timestamp its own group. */
export const PERIODS = [...DATE_BUCKETS, 'exact'] as const;
export type GroupPeriod = DateBucket | 'exact';
export type NamedTone = Exclude<Tone, number>;
export const SORT_DIRS = ['asc', 'desc'] as const satisfies SortDir[];

/** Sets the rows a table page may hold, by the `pageSize` option: 100 is more than any screen shows, and each item drawn costs time. */
export const PAGE_SIZES = { min: 1, max: 100 } as const;
/** Caps the width a column's `width` option may set, in px. */
export const MAX_WIDTH = 4000;
/** Caps the `cardsPerRow` option: past this a card is narrower than its labels on any screen. */
export const MAX_CARDS_PER_ROW = 12;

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

/** Reads a cell's value as written in the aui file: an integer past 2^53 as its digits, which a cell matches by. */
const cellValue = (v: unknown): CellValue | undefined => {
	const x = typeof v === 'bigint' ? String(v) : v;
	return isCellValue(x) ? x : undefined;
};

/** Reads an expected change in the aui file's notation: from, to, and maybe a note. */
function expectedChange(v: unknown): ExpectedChange | undefined {
	if (
		!isPlainObject(v)
		|| !Object.keys(v).every((k) => k === 'from' || k === 'to' || k === 'note')
		|| (v.note !== undefined && typeof v.note !== 'string')
	)
		return undefined;
	const [from, to] = [cellValue(v.from), cellValue(v.to)];
	if (from === undefined || to === undefined) return undefined;
	return { from, to, ...(v.note !== undefined && { note: v.note }) };
}

/** Reads the changes a comparison expects: by item, then field, each change as {@link expectedChange} reads it. */
function parseExpected(v: unknown): ExpectedChanges | undefined {
	if (!isPlainObject(v)) return undefined;
	const out: ExpectedChanges = {};
	for (const [item, fields] of Object.entries(v)) {
		if (!isPlainObject(fields)) return undefined;
		const changes: Record<string, ExpectedChange> = {};
		for (const [field, change] of Object.entries(fields)) {
			const c = expectedChange(change);
			if (!c) return undefined;
			setOwn(changes, field, c);
		}
		setOwn(out, item, changes);
	}
	return out;
}

/** Holds notes on a list's items, by each item's key: a text for the item, or texts per field. */
export type ItemNotes = Record<string, string | Record<string, string>>;

/** Lists what a comparison lets pass as the same; see the `compare` option. */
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
export const EMPTY_KINDS = [
	'missing',
	'null',
	'emptyString'
] as const satisfies readonly EmptyKind[];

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
			/** Keeps the moments on this weekday, 1 for Monday to 7 for Sunday. */
			weekday?: number;
			/** Keeps the moments in this hour of the day, 0–23. */
			hour?: number;
			except?: FilterValue[];
			contains?: string[];
			equals?: string[];
	  };

/** Holds a text for every language, or one text per culture: `{ "en": "Amount", "cs": "Částka" }`. */
export type Wording = string | Record<string, string>;

/** Holds a scatter plot's columns, and for a quadrant chart its quarters' names and where it splits. */
export interface ScatterOption {
	x: ColumnKey;
	y: ColumnKey;
	color?: ColumnKey;
	quadrants?: true | [string, string, string, string];
	split?: { x?: number; y?: number };
}

/** Matches a language tag of a wording's culture (`cs`, `cs-CZ`) in either case, for the reader and the schema. */
const CULTURE_PATTERN = `^${LANGUAGE_TAG.replaceAll('a-z', 'A-Za-z')}$`;
const CULTURE = new RegExp(CULTURE_PATTERN);

/** Reads a `label` or a value's wording: a text for every language, or an object of texts by culture. */
function wordingOf(v: unknown): Wording | undefined {
	if (typeof v === 'string') return v;
	if (
		!isPlainObject(v)
		|| !Object.entries(v).every(
			([lang, text]) => CULTURE.test(lang) && typeof text === 'string'
		)
	)
		return undefined;
	const out: Record<string, string> = {};
	for (const [lang, text] of Object.entries(v))
		setOwn(out, lang.toLowerCase(), text);
	return out;
}

const wordingRules = (): JsonSchema => ({
	anyOf: [
		{ type: 'string' },
		{
			type: 'object',
			propertyNames: { pattern: CULTURE_PATTERN },
			additionalProperties: { type: 'string' }
		}
	]
});

/** Reads a currency conversion: every key known and of its type, with a rate field or a table of rates. */
function parseConversion(o: unknown): Conversion | undefined {
	if (!isPlainObject(o)) return undefined;
	const c: Conversion = {};
	for (const [k, v] of Object.entries(o)) {
		if (k === 'to' && typeof v === 'string') c.to = v;
		else if (k === 'rate' && typeof v === 'string' && v) c.rate = v;
		else if (k === 'divide' && typeof v === 'boolean') c.divide = v;
		else if (
			k === 'rates'
			&& isPlainObject(v)
			&& Object.keys(v).length
			&& Object.values(v).every((r) => typeof r === 'number')
		)
			c.rates = v as Record<string, number>;
		else return undefined;
	}
	return c.rate || c.rates ? c : undefined;
}

/**
 * Parses `{ "x": "useful", "y": "cool" }`, with `"color"`, and for a quadrant chart `"quadrants"`
 * (`true`, or four names) and `"split": { "x": 3 }`.
 */
function parseScatter(v: unknown): ScatterOption | undefined {
	if (!isPlainObject(v)) return undefined;
	const { x, y, color, quadrants, split } = v;
	const known = ['x', 'y', 'color', 'quadrants', 'split'];
	if (
		typeof x !== 'string'
		|| typeof y !== 'string'
		|| !x
		|| !y
		|| !Object.keys(v).every((k) => known.includes(k))
		|| (color !== undefined && (typeof color !== 'string' || !color))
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
		...(color !== undefined && { color: columnKey(color) }),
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

/** Reads one column of a sort: `{ by, dir }`, ascending without `dir`. */
function parseSortKey(v: unknown): SortOption | undefined {
	if (
		!isPlainObject(v)
		|| typeof v.by !== 'string'
		|| !v.by
		|| !Object.keys(v).every((k) => k === 'by' || k === 'dir')
	)
		return undefined;
	if (v.dir !== undefined && !isOneOf(SORT_DIRS, v.dir)) return undefined;
	return { by: columnKey(v.by), dir: v.dir ?? 'asc' };
}

/**
 * Reads a sort: the columns in turn, each ordering the rows the ones before leave tied. One way to
 * write it, so Save view writes it as read. Refused whole where any column is.
 */
function parseSort(v: unknown): SortOption[] | undefined {
	if (!Array.isArray(v) || !v.length) return undefined;
	const keys = v.map(parseSortKey);
	return keys.every((k) => k !== undefined) ? keys : undefined;
}

/** Separates a measure's column from its currency in the measure's key: no field name holds it. */
const CURRENCY_OF_MEASURE = '\u0000';

/**
 * Names the measure of column `column`'s amounts in `currency` alone: a grouped chart offers one per
 * currency where the column holds several, as they don't add up.
 */
export const currencyMeasure = (column: string, currency: string) =>
	columnKey(`${column}${CURRENCY_OF_MEASURE}${currency}`);

/** Separates a measure's column from its unit, as CURRENCY_OF_MEASURE does its currency. */
const UNIT_OF_MEASURE = '\u0001';

/** Names the measure of column `column`'s numbers in `unit` alone, where fields beside them state several. */
export const unitMeasure = (column: string, unit: string) =>
	columnKey(`${column}${UNIT_OF_MEASURE}${unit}`);

/** Splits a measure's key into its column and, for the amounts in one currency or unit alone, which. */
export function measureParts(measure: string): {
	column: ColumnKey;
	currency?: string;
	unit?: string;
} {
	for (const [mark, name] of [
		[CURRENCY_OF_MEASURE, 'currency'],
		[UNIT_OF_MEASURE, 'unit']
	]) {
		const at = measure.indexOf(mark);
		if (at >= 0)
			return {
				column: columnKey(measure.slice(0, at)),
				[name]: measure.slice(at + 1)
			};
	}
	return { column: columnKey(measure) };
}

/** Reads `measure`: a column, or `{ column, currency }` or `{ column, unit }` for its amounts in that one alone. */
function parseMeasure(v: unknown): ColumnKey | undefined {
	if (typeof v === 'string') return v ? columnKey(v) : undefined;
	if (!isPlainObject(v) || Object.keys(v).length !== 2) return undefined;
	const { column, currency, unit } = v;
	if (typeof column !== 'string' || !column) return undefined;
	if (typeof currency === 'string' && currency)
		return currencyMeasure(column, currency);
	return typeof unit === 'string' && unit
		? unitMeasure(column, unit)
		: undefined;
}

export const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Matches a date filter's bound: a day, or a moment on it to the minute or second (`2026-11-24T08:10`). */
export const MOMENT = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/;
const FILTER_KEYS = [
	'min',
	'max',
	'from',
	'to',
	'weekday',
	'hour',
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
			&& new Set(kinds).size === kinds.length
			? { empty: kinds }
			: undefined;
	}
	if (v.contains !== undefined || v.equals !== undefined) {
		if (keys.length !== 1) return undefined;
		return isTextList(v.contains ?? v.equals) ? v : undefined;
	}
	const numbers = v.min !== undefined || v.max !== undefined;
	const days =
		v.from !== undefined
		|| v.to !== undefined
		|| v.weekday !== undefined
		|| v.hour !== undefined;
	if (numbers && days) return undefined;
	const number = (x: unknown) =>
		x === undefined || (typeof x === 'number' && Number.isFinite(x));
	const day = (x: unknown) =>
		x === undefined || (typeof x === 'string' && DAY.test(x));
	const moment = (x: unknown) =>
		x === undefined || (typeof x === 'string' && MOMENT.test(x));
	const whole = (x: unknown, min: number, max: number) =>
		x === undefined
		|| (typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max);
	if (
		!number(v.min)
		|| !number(v.max)
		|| !moment(v.from)
		|| !moment(v.to)
		|| !whole(v.weekday, 1, 7)
		|| !whole(v.hour, 0, 23)
	)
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

/** Reads `text`: one style or a list of them, each once, one heading level at most. */
function parseTextStyles(v: unknown): TextStyle[] | undefined {
	const list: unknown[] = Array.isArray(v) ? v : [v];
	return list.length > 0
		&& list.every((s): s is TextStyle => isOneOf(TEXT_STYLES, s))
		&& new Set(list).size === list.length
		&& list.filter((s) => s.startsWith('h')).length <= 1
		? list
		: undefined;
}

/** Reads `select`: a JSONPath query, trimmed; one that doesn't parse is refused with where it goes wrong. */
function parseSelect(v: unknown): string | Refusal | undefined {
	if (typeof v !== 'string' || !v.trim()) return undefined;
	const e = queryError(v.trim());
	return e
		? new Refusal(() =>
				t('aui.errorSelect', {
					message: e.message,
					at: e.position === undefined ? '?' : String(e.position + 1)
				})
			)
		: v.trim();
}

/** Reads a `link` option's formula; refuses one that can't run, saying why and where, as the formula box does. */
function parseLink(v: unknown): string | Refusal | undefined {
	if (typeof v !== 'string' || !v.trim()) return undefined;
	const formula = v.trim();
	const f = compileLink(formula);
	if (!('error' in f)) return formula;
	const { error } = f;
	return new Refusal((pattern) =>
		t('aui.errorLink', {
			pattern,
			message: errorText(error, ''),
			at: String(error.start + 1)
		})
	);
}

/** Reads a record whose every value `read` takes; undefined when one isn't. */
const recordOf =
	<T>(read: (v: unknown) => T | undefined) =>
	(v: unknown): Record<string, T> | undefined => {
		if (!isPlainObject(v)) return undefined;
		const out: Record<string, T> = {};
		for (const [k, x] of Object.entries(v)) {
			const r = read(x);
			if (r === undefined) return undefined;
			setOwn(out, k, r);
		}
		return out;
	};

/** Builds an option that maps any key to one of `values`: `{ "paid": "good" }`. */
const recordOfOneOf = <V extends string>(
	values: readonly V[],
	examples: Parameters<typeof custom>[2]
) =>
	custom(
		recordOf((v) => (isOneOf(values, v) ? v : undefined)),
		() => ({
			type: 'object',
			additionalProperties: { enum: [...values] }
		}),
		examples,
		{ formula: false }
	);

const isText = (v: unknown) => (typeof v === 'string' ? v : undefined);
const nonEmptyText = { type: 'string', minLength: 1 } as const;
const filterValueRules = {
	type: ['string', 'number', 'boolean', 'null']
} as const;
const textListRules = {
	type: 'array',
	items: { type: 'string' },
	minItems: 1
} as const;

/** Defines an option that holds a formula per column, by the column's name, each trimmed. */
function formulasByColumn() {
	return custom(
		(v) =>
			isPlainObject(v)
			&& Object.entries(v).every(
				([name, f]) => name !== '' && typeof f === 'string' && f.trim() !== ''
			)
				? Object.fromEntries(
						Object.entries(v as Record<string, string>).map(([name, f]) => [
							name,
							f.trim()
						])
					)
				: undefined,
		() => ({
			type: 'object',
			propertyNames: { minLength: 1 },
			additionalProperties: { type: 'string', pattern: '\\S' }
		}),
		{
			valid: [{ total: 'price * qty' }],
			invalid: [{ '': 'price' }, { total: '  ' }, { total: 5 }, ['price']]
		},
		{ formula: true }
	);
}

/**
 * Defines each option of the aui file: what it holds (FieldOptions), how readAui reads it, and the JSON
 * Schema rules the editor checks it against. Their words are aui-schema.ts's `OPTION_TEXTS`. The order
 * is the schema's, which the editor offers them in.
 */
export const OPTIONS = {
	/** Shows this name for the field or column instead of its key; in every language given. */
	label: custom(
		wordingOf,
		wordingRules,
		{
			valid: ['Amount', { en: 'Amount', cs: 'Částka' }, { 'cs-CZ': 'Částka' }],
			invalid: [5, { english: 'Amount' }, { en: 5 }]
		},
		{ formula: false }
	),
	/**
	 * Hides the field's name where it sits beside its value: in cards, a row's detail and an object's
	 * fields. Screen readers still hear it; a table column keeps its header.
	 */
	labelHidden: flag(),
	/**
	 * Sets the document's heading, big above everything, whatever the data holds; an exported page's
	 * title too. On the root `$` only.
	 */
	heading: text({ root: true }),
	/**
	 * Selects with a JSONPath query (RFC 9535): only what it finds shows, one match where it sits in the
	 * document, several as a list of them. On the root `$` only.
	 */
	select: custom(
		parseSelect,
		() => ({ type: 'string', pattern: '\\S' }),
		{
			valid: ['$.data.products', '$..orders[?@.total > 100]'],
			invalid: ['', '  ', 5],
			readerOnly: ['$[']
		},
		{ formula: false, root: true }
	),
	/** Picks the field that names these objects in summaries and detail labels, e.g. "method". */
	title: text(),
	/** Hides the field; a table column starts hidden and stays listed. `false` shows a rare column. */
	hidden: flag(),
	/** Keeps a table column at an edge while the table scrolls sideways. */
	pinned: oneOf(PINNED_EDGES),
	/**
	 * Shows a table column on a line of its own under each row, rather than as a column: in full, or with
	 * `"closed"` closed under its heading, a click away (a failed test's stack trace).
	 */
	detail: custom<boolean | 'closed'>(
		(v) => (typeof v === 'boolean' || v === 'closed' ? v : undefined),
		() => ({ anyOf: [{ type: 'boolean' }, { const: 'closed' }] }),
		{ valid: [true, false, 'closed'], invalid: ['open', 1] },
		{ formula: false }
	),
	/** On the table, puts every column below its row, each row a card; a column's own `detail` wins. */
	cards: flag(),
	/** With `cards`: lays at most this many cards side by side; a narrow pane fits fewer. Unset, as many as fit. */
	cardsPerRow: whole(1, MAX_CARDS_PER_ROW),
	/** Forces how a value is formatted. */
	format: oneOf<FormatKind>(formats),
	/**
	 * Makes each value a link to the address a formula gives for its item, e.g.
	 * `"'https://store.steampowered.com/app/' + appId"` or `"'/src/' + file + '#L' + line"`. Quoted text
	 * stays as written; values are encoded for where they land (formula/link.ts). Checked when it runs,
	 * as `compute`'s formulas are.
	 */
	link: custom(
		parseLink,
		() => ({ type: 'string', pattern: '\\S' }),
		{
			valid: ["'https://store.steampowered.com/app/' + appId", 'path'],
			invalid: ['', '  ', 5],
			readerOnly: ["'https://x/' +", 'nope(id)']
		},
		{ formula: true }
	),
	/**
	 * With `format: "code"`: names the code's language by its file's extension (`ts`, `css`), said rather
	 * than guessed. `icu` needs no format: the text stays text, its placeholders colored.
	 */
	language: text(),
	/**
	 * Sets a simple value as markdown would: `h1`–`h6` a heading (in an object, without its
	 * field's name), `bold`, `italic`, `underline`; several at once, one heading level at most.
	 */
	text: custom(
		parseTextStyles,
		() => ({
			anyOf: [
				{ enum: [...TEXT_STYLES] },
				{
					type: 'array',
					items: { enum: [...TEXT_STYLES] },
					minItems: 1,
					uniqueItems: true
				}
			]
		}),
		{
			valid: ['bold', ['h2', 'bold'], ['italic']],
			invalid: ['h7', [], ['bold', 'bold'], 5],
			readerOnly: [['h1', 'h2']]
		},
		{ formula: false }
	),
	/**
	 * Sets where a table cell's value too wide for its column loses characters: `middle` keeps its end
	 * (a path's file name, an ID's last characters), `end` its start, `none` wraps it whole.
	 * Unset, paths and IDs lose their middle and other text wraps.
	 */
	ellipsis: oneOf(ELLIPSES),
	/** Shows a number as money in this currency. */
	currency: text(),
	/** Says what a number counts: a duration's unit, a percentage's scale, or a unit of measure. */
	sourceUnit: {
		...sourceUnit,
		read: (v: unknown) =>
			sourceUnit.read(typeof v === 'string' ? v.replace('\u03bc', '\u00b5') : v)
	},
	/** Sets the digits shown after the decimal point. */
	decimals: whole(0, MAX_DECIMALS),
	/**
	 * Gives the digits after the decimal point every number is written with (`1004.40`: 2), which they
	 * keep; a CSV's or markdown table's column states it. `decimals` wins over it.
	 */
	sourceDecimals: whole(0, MAX_DECIMALS),
	/**
	 * Gives what separates the items of a list packed into one cell of a CSV's or markdown table's
	 * column (`gift;priority` with `;`): each cell reads as a list of its items (listColumns).
	 */
	separator: text(),
	/**
	 * Says whether a CSV's first line is its header, set on the document (`$`): `false` reads it as the
	 * first row, its columns numbered; `true` as column names. Unset, it is guessed (firstRowIsData).
	 */
	header: flag(),
	/**
	 * Multiply every number by this before showing it, for a column written in thousands or 万元
	 * (`10000` reads 1,234 as 12,340,000). The tooltip shows the value as written.
	 */
	multiplier: custom(
		(v) =>
			typeof v === 'number' && Number.isFinite(v) && v !== 0 ? v : undefined,
		() => ({ type: 'number', not: { const: 0 } }),
		{ valid: [10000, 0.001, -1], invalid: [0, '10'] },
		{ formula: false }
	),
	/** Forces how a structure is laid out. */
	view: oneOf<View>(views),
	/**
	 * Lists the table columns to show, in this order: a column, a field nested in one (`customer.name`)
	 * or a list's items' field joined (`items[].sku`). `REST` stands for the columns it doesn't name, in their
	 * own order; without it, they don't show.
	 */
	columns: custom(
		(v) =>
			// "…" is "..." as an editor that turns three dots into one character writes it.
			Array.isArray(v) && v.every((c) => typeof c === 'string')
				? v.map((c) => (c === '…' ? REST : columnKey(c)))
				: undefined,
		() => ({ type: 'array', items: { type: 'string' } }),
		{
			valid: [['id', '...', 'customer.name'], ['…'], []],
			invalid: [['id', 5], 'id']
		},
		{ formula: false }
	),
	/**
	 * Adds a table column per formula, by name: `{ "total": "price * qty" }`. The formulas are our own
	 * (`infer/formula/`), checked when the table works them out, not when the aui file is read.
	 */
	compute: formulasByColumn(),
	/**
	 * Gives, per column the table has, the formula that says what it should hold:
	 * `{ "total": "price * qty" }`. A cell that holds something else is flagged; an empty one shows
	 * what the formula gives (checkColumns).
	 */
	check: formulasByColumn(),
	/**
	 * Splits a table into the objects of its nested lists, one row each, beside what it sits under: the
	 * lists named in turn, `["departments", "projects"]` for a row per project of each department.
	 */
	unnest: custom(
		(v) =>
			Array.isArray(v)
			&& v.length > 0
			&& v.every((c): c is string => typeof c === 'string' && c !== '')
				? v
				: undefined,
		() => ({
			type: 'array',
			items: nonEmptyText,
			minItems: 1
		}),
		{
			valid: [['departments', 'projects']],
			invalid: [[], [''], 'departments']
		},
		{ formula: false }
	),
	/** Holds a table column's width in px, as dragging its edge sets it. */
	width: whole(1, MAX_WIDTH),
	/** Says what the field means, on hover over its name. */
	description: text(),
	/**
	 * On a comparison: the changes a reviewer expects, by each item's key and field, with why. A change
	 * that matches one exactly, from and to, isn't counted as a change; any other change to the value is.
	 */
	expected: custom(
		parseExpected,
		() => ({
			type: 'object',
			additionalProperties: {
				type: 'object',
				additionalProperties: {
					type: 'object',
					properties: {
						from: filterValueRules,
						to: filterValueRules,
						note: { type: 'string' }
					},
					required: ['from', 'to'],
					additionalProperties: false
				}
			}
		}),
		{
			valid: [
				{ E17: { salary: { from: 3000, to: 3300, note: 'Raise' } } },
				{ E1: { done: { from: null, to: true } } },
				{ E1: { id: { from: 12345678901234567890n, to: 1 } } }
			],
			invalid: [
				{ E1: { a: { from: { b: 1 }, to: 2 } } },
				{ E1: { a: { from: 1 } } },
				{ E1: { a: { from: 1, to: 2, why: 'x' } } },
				{ E1: 5 }
			]
		},
		{ formula: false }
	),
	/**
	 * On a list: notes on its items, by each item's key, the field its items are told apart by (see
	 * itemKeyField): a text for the item, or texts per field.
	 */
	notes: custom(
		recordOf<string | Record<string, string>>(
			(n) => isText(n) ?? recordOf(isText)(n)
		),
		() => ({
			type: 'object',
			additionalProperties: {
				oneOf: [
					{ type: 'string' },
					{ type: 'object', additionalProperties: { type: 'string' } }
				]
			}
		}),
		{
			valid: [{ E09: 'Left', E17: { salary: 'Raise' } }],
			invalid: [{ E09: 5 }, { E17: { salary: 5 } }, 'Left']
		},
		{ formula: false }
	),
	/** Sets how many items a table page holds. */
	pageSize: whole(PAGE_SIZES.min, PAGE_SIZES.max),
	/**
	 * Puts a table's page controls above it, below it or both, whatever the reader's display settings say;
	 * `none`: no pages, every row in one, only those on screen drawn; cards and tiles page anyway.
	 */
	pager: oneOf(PAGERS),
	/** Shows or hides the small chart under each column heading: shares of its values, or how they spread. */
	valueDistribution: flag(),
	/** Starts a section closed when true, or open when false. */
	collapsed: flag(),
	/** Sets how dates show: `relative` ("3 days ago"), `date`, `datetime`, `time`, `iso`, or `auto`. */
	dateFormat: oneOf(DATE_FORMATS),
	/** Says what a two-part clock counts: a flight's 2:15 is h:mm, a track's m:ss. */
	sourceClock: oneOf(CLOCK_READINGS),
	/** Names the IANA zone a date-time without an offset was written in: "UTC", "Europe/Prague". */
	sourceZone: custom(
		(v) => (isTimeZone(v) ? v : undefined),
		() => ({ type: 'string' }),
		{
			valid: ['UTC', 'Europe/Prague'],
			invalid: [5],
			readerOnly: ['Mars/Olympus', '']
		},
		{ formula: false }
	),
	/**
	 * Names the locale the file writes its numbers, dates and words in: "de-DE" for 1.234,50 and 15.03.2024. On
	 * the document (`$`). Never how they show: that is the reader's.
	 */
	sourceLocale: custom(
		(v) => (isLocale(v) ? v : undefined),
		() => ({ type: 'string', examples: knownLocales() }),
		{
			valid: ['de-DE', 'cs'],
			invalid: [5],
			readerOnly: ['german', '', 'bs-BA', 'de_DE']
		},
		{ formula: false, root: true }
	),
	/** Says which character a column writes before its decimals, over the file's locale: `1.420` is 1.42 with ".". */
	sourceDecimalSeparator: oneOf(DECIMAL_MARKS),
	/** Shows a total of a table column in the footer row. */
	aggregate: oneOf(AGGREGATES),
	/** Masks the value itself: shown, searched, copied and exported only as its mask. */
	mask: oneOf(MASKS),
	/** Colors a number column by value: shaded cells, a bar, or blue/red around zero. */
	scale: oneOf(SCALES),
	/** Gives the values the color scale runs between, low to high; unset, the column's own lowest and highest. */
	range: custom(
		(v): [number, number] | undefined =>
			Array.isArray(v)
			&& v.length === 2
			&& v.every((x) => typeof x === 'number' && Number.isFinite(x))
			&& (v[0] as number) < (v[1] as number)
				? [v[0] as number, v[1] as number]
				: undefined,
		() => ({
			type: 'array',
			items: { type: 'number' },
			minItems: 2,
			maxItems: 2
		}),
		{
			valid: [
				[1, 5],
				[-3, 3]
			],
			invalid: [[1], [0, '9'], [1, 2, 3]],
			readerOnly: [
				[5, 1],
				[3, 3]
			]
		},
		{ formula: false }
	),
	/** Convert a money column to one currency for totals, sorting and charts. */
	convert: custom(
		parseConversion,
		() => ({
			type: 'object',
			additionalProperties: false,
			properties: {
				to: { type: 'string' },
				rate: nonEmptyText,
				divide: { type: 'boolean' },
				rates: {
					type: 'object',
					additionalProperties: { type: 'number' },
					minProperties: 1
				}
			},
			anyOf: [{ required: ['rate'] }, { required: ['rates'] }]
		}),
		{
			valid: [
				{ to: 'EUR', rate: 'fx' },
				{ to: 'EUR', rates: { CZK: 0.04 } },
				{ rate: 'fx', divide: true }
			],
			invalid: [
				{ to: 'EUR' },
				{ rate: 'fx', bogus: 1 },
				{ rate: 'fx', to: 5 },
				{ rates: { CZK: '0.04' } },
				{ rate: '' },
				{ rates: {} },
				'EUR'
			]
		},
		{ formula: false }
	),
	/** With `view: "tiles"`: sets how big the tiles are; unset, medium. */
	tileSize: oneOf(TILE_SIZES),
	/** With `view: "tiles"`: names the field whose value, where a row has one, marks its tile with that value's icon (its `icons` option) and name (its `values` option) on hover: a folder that isn't there. */
	badge: text(),
	/** With `view: "tiles"`: picks the icon a row's tile shows for this column's value, e.g. { "folder": "folder" }. */
	icons: recordOfOneOf(TILE_ICONS, {
		valid: [{ folder: 'folder', json: 'file-json' }],
		invalid: [{ folder: 'rocket' }, 'folder']
	}),
	/** Gives a chip color per value, e.g. { "on hold": "warn" }. */
	tones: recordOfOneOf(NAMED_TONES, {
		valid: [{ 'on hold': 'warn', paid: 'good' }],
		invalid: [{ paid: 'green' }, { paid: 3 }]
	}),
	/**
	 * Draws a table's rows as dots: one number column across, another up, optionally colored by a
	 * third. With `quadrants`, split into four at the middle of each axis's scale (or at `split`),
	 * each dot named, the quarters named by the four names given (top right, top left, bottom left,
	 * bottom right, as Mermaid's quadrant charts number them) or not at all (`true`).
	 */
	scatter: custom(
		parseScatter,
		() => ({
			type: 'object',
			additionalProperties: false,
			required: ['x', 'y'],
			properties: {
				x: nonEmptyText,
				y: nonEmptyText,
				color: nonEmptyText,
				quadrants: {
					oneOf: [
						{ const: true },
						{
							type: 'array',
							items: { type: 'string' },
							minItems: 4,
							maxItems: 4
						}
					]
				},
				split: {
					type: 'object',
					additionalProperties: false,
					properties: { x: { type: 'number' }, y: { type: 'number' } }
				}
			}
		}),
		{
			valid: [
				{ x: 'useful', y: 'cool' },
				{ x: 'a', y: 'b', color: 'c', quadrants: true, split: { x: 3 } },
				{ x: 'a', y: 'b', quadrants: ['1', '2', '3', '4'] }
			],
			invalid: [
				{ x: '', y: 'b' },
				{ x: 'a', y: 'b', color: '' },
				{ x: 'a' },
				{ x: 'a', y: 'b', quadrants: ['1'] },
				{ x: 'a', y: 'b', z: 1 },
				{ x: 'a', y: 'b', split: { z: 1 } }
			]
		},
		{ formula: false }
	),
	/** Gives what a value reads as, e.g. { "P": "Paid" }, in every language given; the value itself shows on hover. */
	values: custom(
		recordOf(wordingOf),
		() => ({ type: 'object', additionalProperties: wordingRules() }),
		{
			valid: [{ P: 'Paid' }, { P: { en: 'Paid', cs: 'Zaplaceno' } }],
			invalid: [{ P: 5 }, 'Paid']
		},
		{ formula: false }
	),
	/** Shows above the table how this date column's moments fall on the week: a weekday × hour heatmap. */
	weekHours: column(),
	/** Groups the table by this column when it opens. */
	groupBy: column(),
	/**
	 * Nests table rows by this column's `/`-separated paths (`docs/setup.md`): each folder a line
	 * that opens and shuts, each row under it named by its last segment.
	 */
	tree: column(),
	/** Sets the period a date `groupBy` column's rows are grouped by; unset, one picked from the dates' span. */
	period: oneOf(PERIODS),
	/** Sorts the table when it opens, by its columns in turn. */
	sort: custom(
		parseSort,
		() => ({
			type: 'array',
			minItems: 1,
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['by'],
				properties: {
					by: nonEmptyText,
					dir: { enum: [...SORT_DIRS] }
				}
			}
		}),
		{
			valid: [
				[{ by: 'amount', dir: 'desc' }],
				[{ by: 'amount' }],
				[
					{ by: 'city', dir: 'asc' },
					{ by: 'amount', dir: 'desc' }
				]
			],
			invalid: [
				'amount',
				[],
				['amount'],
				{ by: 'amount', dir: 'desc' },
				[{ by: '' }],
				[{ dir: 'desc' }],
				[{ by: 'amount', dir: 'up' }],
				[{ by: 'amount', x: 1 }]
			]
		},
		{ formula: false }
	),
	/** Filters the column when the table opens (filterFromOption reads it against the column). */
	filter: custom(
		parseFilter,
		() => {
			const only = (properties: JsonSchema, required?: string[]) => ({
				type: 'object',
				additionalProperties: false,
				...(required ? { required } : { minProperties: 1 }),
				properties
			});
			const day = { type: 'string', pattern: MOMENT.source };
			return {
				anyOf: [
					{ type: 'array', items: filterValueRules },
					{ const: 'duplicates' },
					{ const: 'empty' },
					{ const: 'notEmpty' },
					only(
						{
							empty: {
								type: 'array',
								items: { enum: [...EMPTY_KINDS] },
								minItems: 1,
								uniqueItems: true
							}
						},
						['empty']
					),
					only({ contains: textListRules }, ['contains']),
					only({ equals: textListRules }, ['equals']),
					only({
						min: { type: 'number' },
						max: { type: 'number' },
						except: { type: 'array', items: { type: 'number' } }
					}),
					only({
						from: day,
						to: day,
						weekday: { type: 'integer', minimum: 1, maximum: 7 },
						hour: { type: 'integer', minimum: 0, maximum: 23 },
						except: { type: 'array', items: day }
					}),
					only({ except: { type: 'array', items: filterValueRules } }, [
						'except'
					])
				]
			};
		},
		{
			valid: [
				['paid', 'shipped'],
				[null, 1, true],
				'duplicates',
				'empty',
				'notEmpty',
				{ empty: ['null', 'emptyString'] },
				{ min: 1, max: 5 },
				{ min: 1, except: [3] },
				{ from: '2024-01-01', to: '2024-12-31' },
				{ from: '2024-01-01', except: ['2024-03-01'] },
				{ weekday: 1, hour: 3 },
				{ from: '2024-01-01', hour: 23 },
				{ except: ['cancelled', 1] },
				{ contains: ['a'] },
				{ equals: ['a', 'b'] }
			],
			invalid: [
				{ min: 1, from: '2024-01-01' },
				{ min: 1, hour: 3 },
				{ weekday: 0 },
				{ hour: 24 },
				{ hour: 3.5 },
				{ contains: ['a'], min: 1 },
				{ contains: ['a'], equals: ['b'] },
				{ empty: ['null'], min: 1 },
				{ from: '2024-01-01', except: [5] },
				{ min: 1, except: ['a'] },
				{ empty: ['null', 'null'] },
				{ empty: ['blank'] },
				{},
				{ contains: [] },
				{ from: '2024-1-1' },
				{ bogus: 1 },
				'all',
				[{ a: 1 }]
			]
		},
		{ formula: false }
	),
	/** Shows a chart above a grouped table. */
	chart: oneOf(CHARTS),
	/**
	 * Picks the number column the chart sums per group; a row count without one. A spread's number column.
	 * One currency's amounts alone are a key of its own (`currencyMeasure`), and so are those in one unit (`unitMeasure`).
	 */
	measure: custom(
		parseMeasure,
		() => ({
			anyOf: [
				nonEmptyText,
				{
					type: 'object',
					additionalProperties: false,
					required: ['column', 'currency'],
					properties: { column: nonEmptyText, currency: nonEmptyText }
				},
				{
					type: 'object',
					additionalProperties: false,
					required: ['column', 'unit'],
					properties: { column: nonEmptyText, unit: nonEmptyText }
				}
			]
		}),
		{
			valid: [
				'revenue',
				{ column: 'amount', currency: 'EUR' },
				{ column: 'weight', unit: 'kg' }
			],
			invalid: ['', { column: 'amount' }, { column: '', currency: 'EUR' }, 5]
		},
		{ formula: false }
	),
	/** Picks the column whose values stack within each bar. */
	split: column(),
	/**
	 * On translations compared: names the language the others' placeholders are held to, e.g. "en". Unset,
	 * sourceOf finds one.
	 */
	sourceLanguage: column(),
	/** With `view: "graph"`: names the column each row joins from, e.g. "origin". */
	from: column(),
	/** With `view: "graph"`: names the column each row joins to, e.g. "destination". */
	to: column(),
	/**
	 * Sets how a comparison (`view: "pivot"` or `"diff"`, files opened together) compares this and
	 * everything inside it; `false`: not compared, still shown. On the comparison itself, every value.
	 */
	compare: custom(
		parseCompare,
		() => ({
			oneOf: [
				{ const: false },
				{
					type: 'object',
					additionalProperties: false,
					properties: {
						unordered: { type: 'boolean' },
						by: nonEmptyText,
						tolerance: {
							oneOf: [
								{ type: 'number', minimum: 0 },
								{ type: 'string', pattern: '^\\s*\\d+([.,]\\d+)?\\s?%\\s*$' }
							]
						},
						ignoreCase: { type: 'boolean' },
						trim: { type: 'boolean' }
					}
				}
			]
		}),
		{
			valid: [
				false,
				{ unordered: true },
				{ by: 'sku', tolerance: 0.01 },
				{ tolerance: '1%' },
				{ tolerance: ' 1,5 %' },
				{ ignoreCase: true, trim: true }
			],
			invalid: [
				true,
				{ by: '' },
				{ tolerance: -1 },
				{ tolerance: '1' },
				{ unknown: 1 },
				{ trim: 'yes' }
			]
		},
		{ formula: false }
	)
};

/** Names an option of the aui file. */
export type OptionName = keyof typeof OPTIONS;

/** Tells whether a key in an aui file names one of its options. */
export const isOptionName = (name: string): name is OptionName =>
	Object.hasOwn(OPTIONS, name);

/** Holds one field's options as written in an aui file: its label and its values' words in every language given. */
export type WrittenOptions = {
	[K in OptionName]?: OptionValue<(typeof OPTIONS)[K]>;
};

/** Names what made the app settle an option: the column's name, or its values. */
export type SettledBy = 'name' | 'values';

/** Holds rendering options for one field, keyed in AuiOptions by field name or path pattern: its words in one language. */
export type FieldOptions = Omit<WrittenOptions, 'label' | 'values'> & {
	/**
	 * Says the column's texts that look like numbers don't read as the file writes them: they count as no
	 * number. `two-ways`: only those that could be two numbers don't, as nothing states how the file writes. Set by
	 * the reading of the text (typedRows, readStrings), never written in an aui file.
	 */
	unread?: true | 'two-ways';
	/**
	 * Says what a comma and a dot are in the amounts the column leaves as text, such as `$1,120`: as its table shows, or
	 * strictly as its file's locale writes. Set as `unread` is.
	 */
	marks?: Marks;
	/**
	 * Says how the column's texts were read, by the file's locale or a decimal separator of its own, so what names
	 * its values as written finds them (withWordsRead). Set as `unread` is.
	 */
	reading?: SourceWriting;
	/**
	 * Names the column a formula's column reads as: `total_cents` for `total_cents * 2`, whose name says its scale
	 * and its currency. Empty where its own name says nothing of what it holds. Set by formulas, never written.
	 */
	as?: string;
	/** Holds the most decimals a formula's amounts mean, in whole units: a division leaves more. Set by formulas. */
	maxDecimals?: number;
	/** Says a year alone among the column's dates is one (1998), its first day. Told by the values (columnType), never written. */
	years?: true;
	/**
	 * Says which of these options the app settled from the column, and by what: they are its reading, not a reader's
	 * pick. Told with them (settledOptions), never written.
	 */
	settledBy?: Partial<Record<keyof FieldOptions, SettledBy>>;
	/** Holds what the file's number format says that no option here does (NumberLook). Set as `unread` is. */
	look?: NumberLook;
	/** Holds how the cells of a sheet show, each its own way (CellLooks). Set as `unread` is, on the sheet. */
	cellLooks?: CellLooks;
	/** Holds the order of an object's keys in its file (key-order.ts). Set as `unread` is. */
	keyOrder?: string[];
	/** Shows this name for the field or column instead of its key. */
	label?: string;
	/** Gives what a value reads as, e.g. { "P": "Paid" }; the value itself shows on hover. */
	values?: Record<string, string>;
};
