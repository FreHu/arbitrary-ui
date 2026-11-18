import { DATE_BUCKETS, type DateBucket } from './buckets';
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
import { parseJson } from './json';
import { queryError } from './jsonpath';
import { t } from '../i18n/language.svelte';
import { fallbackChain, type PlainKey } from '../i18n/index';
import { structureViews, valueKinds } from '../plugins';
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
/** The formats a hint can name, before plugins add theirs. */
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
/** The formats a hint can name: the built-in ones and those installed plugins format on request. */
export const formats = (): FormatKind[] => [
	...FORMATS,
	...valueKinds()
		.filter((k) => k.hinted)
		.map((k) => k.kind)
];
/** As markdown names them: a heading level, and emphasis (markdown writes underline as `<u>`). */
const TEXT_STYLES = [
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

/** The heading level a field's `text` hint gives it, 1–6. */
export function headingLevel(hint: Hint | undefined): number | undefined {
	const h = hint?.text?.find((s) => s.startsWith('h'));
	return h && Number(h.slice(1));
}

const ELLIPSES = ['middle', 'end', 'none'] as const;
export type Ellipsis = (typeof ELLIPSES)[number];
/** What a duration's number counts: the data rarely says, and 180 is 3 minutes or 0.18 s. */
export const DURATION_UNITS = ['ms', 's', 'min', 'h'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];
/** What a percentage's number counts: 0.15 as a fraction and 15 as a percent are both 15%. */
export const PERCENT_SCALES = ['fraction', 'percent'] as const;
export type PercentScale = (typeof PERCENT_SCALES)[number];
/** What a bitrate's number counts: Subsonic's bitRate 320 is kbps, ffprobe's bit_rate bps. */
export const BITRATE_UNITS = ['bps', 'kbps', 'Mbps'] as const;
export type BitrateUnit = (typeof BITRATE_UNITS)[number];
/** What a basis point's number counts: 30 with `bp` is 30 bp, or 0.30%. */
export const BASIS_POINT_UNITS = ['bp'] as const;
export type BasisPointUnit = (typeof BASIS_POINT_UNITS)[number];
export type SourceUnit =
	DurationUnit | PercentScale | BitrateUnit | BasisPointUnit;
/** The views a hint can name, before plugins add theirs. */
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
	'diff'
] as const;
/** A built-in view, or one a plugin adds (see plugins.ts). */
export type View = (typeof VIEWS)[number] | (string & {});
/** The views a hint can name: the built-in ones and those installed plugins draw on request. */
export const views = (): View[] => [
	...VIEWS,
	...structureViews()
		.filter((v) => v.hinted)
		.map((v) => v.name)
];
const SCALES = ['shade', 'bar', 'diverge'] as const;
export type ColorScale = (typeof SCALES)[number];
/** How a value is masked (mask.ts): `redact` whole, `ends` but for its last characters, `prefix` a secret but for its kind, `email` but for its first letter and domain. */
export const MASKS = ['redact', 'ends', 'prefix', 'email'] as const;
export type Mask = (typeof MASKS)[number];
const CHARTS = ['bars', 'line', 'pie', 'spread'] as const;
export type ChartKind = (typeof CHARTS)[number];
/** What a date column's groups span: a calendar period, or each timestamp its own group. */
export const PERIODS = [...DATE_BUCKETS, 'exact'] as const;
export type GroupPeriod = DateBucket | 'exact';
export type NamedTone = Exclude<Tone, number>;

/** The rows a table page may hold, by the `pageSize` hint: parseHints and the schema take this. */
export const PAGE_SIZES = { min: 1, max: 1000 } as const;

/**
 * The hinted page size, if it's one a table can use. Hosts and sidecars hand hints over without
 * parseHints: 0 would make every page empty.
 */
export function pageSizeOf(hint: Hint | undefined): number | undefined {
	const n = hint?.pageSize;
	return typeof n === 'number' && Number.isFinite(n)
		? Math.min(Math.max(Math.trunc(n), PAGE_SIZES.min), PAGE_SIZES.max)
		: undefined;
}

/** Rendering hints for one field, keyed in {@link Hints} by field name or path pattern. */
export interface Hint {
	label?: string;
	/**
	 * The document's heading, big above everything, whatever the data holds; an exported page's
	 * title too. On the root `$` only.
	 */
	heading?: string;
	/**
	 * A JSONPath query (RFC 9535): only what it finds shows, one match where it sits in the
	 * document, several as a list of them. On the root `$` only.
	 */
	select?: string;
	/** How dates show: `relative` ("3 days ago"), `date`, `datetime`, `time`, `iso`, or `auto`. */
	dateFormat?: DateFormat;
	/** The IANA zone a date-time without an offset was written in: "UTC", "Europe/Prague". */
	sourceZone?: string;
	/** What a two-part clock counts: a flight's 2:15 is h:mm, a track's m:ss. */
	sourceClock?: ClockReading;
	/** Field that names these objects in summaries and detail labels, e.g. "method". */
	title?: string;
	/** Not shown; a table column starts hidden and stays listed. `false` shows a rare column. */
	hidden?: boolean;
	/** Masked in the value itself: shown, searched, copied and exported only as its mask. */
	mask?: Mask;
	/** Table column kept at an edge while the table scrolls sideways; `true` is the left. */
	pinned?: boolean | 'left' | 'right';
	/** Table column shown in full on a line of its own under each row, rather than as a column. */
	detail?: boolean;
	format?: FormatKind;
	/**
	 * Make each value a link: `{value}` is the value as written, encoded, in an http(s) template,
	 * e.g. "https://store.steampowered.com/app/{value}". A template without the token is ignored.
	 */
	linkTemplate?: string;
	/**
	 * A simple value as markdown would set it: `h1`–`h6` a heading (in an object, without its
	 * field's name), `bold`, `italic`, `underline`; several at once, one heading level at most.
	 */
	text?: TextStyle[];
	/**
	 * Where a table cell's value too wide for its column loses characters: `middle` keeps its end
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
	/** What a number counts: a duration's unit, or a percentage's scale. */
	sourceUnit?: SourceUnit;
	decimals?: number;
	/**
	 * The digits after the decimal point every number is written with (`1004.40`: 2), which they
	 * keep; a CSV's or markdown table's column states it. `decimals` wins over it.
	 */
	sourceDecimals?: number;
	view?: View;
	/** Table columns to show, in this order. */
	columns?: ColumnKey[];
	/** Nested fields pulled up as table columns, beside the field they come from; the rest still show. */
	add?: ColumnKey[];
	/** A table column's width in px, as dragging its edge sets it. */
	width?: number;
	pageSize?: number;
	collapsed?: boolean;
	/** Table column total shown in the footer row. */
	aggregate?: Aggregate;
	/** Number column coloured by value: shaded cells, a bar, or blue/red around zero. */
	scale?: ColorScale;
	/** The values the colour scale runs between, low to high; unset, the column's own lowest and highest. */
	range?: [number, number];
	/** Convert a money column to one currency for totals, sorting and charts. */
	convert?: Conversion;
	/** Table grouped by this column when it opens. */
	groupBy?: ColumnKey;
	/** The period a date `groupBy` column's rows are grouped by; unset, one picked from the dates' span. */
	period?: GroupPeriod;
	/** Chart shown above a grouped table. */
	chart?: ChartKind;
	/** Number column the chart sums per group; a row count without one. A spread's number column. */
	measure?: ColumnKey;
	/** Column whose values stack within each bar. */
	split?: ColumnKey;
	/** With `view: "graph"`: the columns each row joins, e.g. "origin" and "destination". */
	from?: ColumnKey;
	to?: ColumnKey;
	/** Chip colour per value, e.g. { "on hold": "warn" }. */
	tones?: Record<string, NamedTone>;
	/** What a value reads as, e.g. { "P": "Paid" }; the value itself shows on hover. */
	values?: Record<string, string>;
	/** What the field means, on hover over its name. */
	description?: string;
	/** Table columns first, in this order; columns it doesn't name follow, unlike `columns`. */
	order?: ColumnKey[];
	/** A table's rows as dots: one number column across, another up, optionally coloured by a third. */
	scatter?: { x: ColumnKey; y: ColumnKey; color?: ColumnKey };
	/** The table's sort when it opens. */
	sort?: SortHint;
	/** The column's filter when the table opens (filterFromHint reads it against the column). */
	filter?: FilterHint;
	/**
	 * How a comparison (`view: "pivot"` or `"diff"`, files opened together) compares this and
	 * everything inside it; `false`: not compared, still shown. On the comparison itself, every value.
	 */
	compare?: false | CompareHint;
}

/** What a comparison lets pass as the same; see {@link Hint.compare}. */
export interface CompareHint {
	/** A list compared as a set: the same items in any order. */
	unordered?: boolean;
	/** A list's items matched by this field, in any order; on the list itself, not inherited. */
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

/** `false`, or an object of {@link CompareHint}'s options, each of its type. */
export function parseCompare(v: unknown): false | CompareHint | undefined {
	if (v === false) return false;
	if (!isPlainObject(v)) return undefined;
	const out: CompareHint = {};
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

export interface SortHint {
	by: ColumnKey;
	dir: SortDir;
}

/**
 * How a cell is empty, as the table shows it: no such field (—), `null`, or `""`. An API may
 * mean different things by them (not sent, cleared, typed blank); a CSV can only have `""`.
 */
export type EmptyKind = 'missing' | 'null' | 'emptyString';
export const EMPTY_KINDS: readonly EmptyKind[] = [
	'missing',
	'null',
	'emptyString'
];

/** A value a filter names: as the data holds it, `null` for an empty cell. */
export type FilterValue = string | number | boolean | null;

/**
 * A column's filter as a hints file writes it: the values to keep (`["paid", "shipped"]`),
 * `"duplicates"`, or one object: a number range (`min`, `max`), a day range (`from`, `to`, as
 * `yyyy-mm-dd`), either with values left out (`except`), or `except` alone, or terms the value
 * contains (`contains`) or equals (`equals`), or `"empty"`, `"notEmpty"`, or `empty` with the kinds
 * of empty cell to keep (`{ "empty": ["null"] }`).
 */
export type FilterHint =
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

export type Hints = Record<string, Hint>;
export type Path = readonly (string | number)[];

/** The widest a column's `width` hint may set it, in px. */
const MAX_WIDTH = 4000;

/** Path segment for "every row" when resolving a table column's hint. Matches only `*`. */
export const EACH = internalKey('*');

interface Rule {
	/** Undefined for a bare field name, which matches at any depth. */
	segments?: string[];
	specificity: number;
	hint: Hint;
}

/** A JSONPath segment: `['a.b']` or `["a.b"]` (a key with dots), `[2]`, `[*]`, `[]`, or `.name`. */
const SEGMENT =
	/\[(['"])((?:\\.|(?!\1)[^\\])*)\1\]|\[(\d*|\*)\]|\.?([^.[\]]+)/y;

/**
 * `$.orders[].amount`, `orders.*.amount`, `orders[2].id` → segments; `amount` → name rule.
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
			segments.push(
				m[1] === '"'
					? (JSON.parse(`"${m[2]}"`) as string)
					: m[2].replace(/\\(.)/g, '$1')
			);
		} else if (m[3] !== undefined) segments.push(m[3] === '' ? '*' : m[3]);
		else segments.push(m[4]);
	}
	return segments.length === 1 && !s.startsWith('$') && !bracketed
		? undefined
		: segments;
}

/**
 * A path as a pattern that matches it alone: `["orders", 0, "a.b"]` → `$.orders[0]["a.b"]`;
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

/** A path segment for every item of a list, `[*]` in a hint key. */
export const EVERY = Symbol('every item');
export type EverySegment = string | number | typeof EVERY;

/** The hint key of a path that may say every item of a list: `$.orders[*].amount`. */
export const everyPattern = (path: EverySegment[]): string =>
	`$${path.map((s) => (s === EVERY ? '[*]' : pathPattern([s]).slice(1))).join('')}`;

const compiled = new WeakMap<
	Hints,
	{ names: Map<string, Hint>; paths: Rule[] }
>();

function compile(hints: Hints) {
	let c = compiled.get(hints);
	if (c) return c;
	const names = new Map<string, Hint>();
	const paths: Rule[] = [];
	for (const [pattern, hint] of Object.entries(hints)) {
		const segments = parsePattern(pattern);
		if (segments === undefined) names.set(pattern.trim(), hint);
		else
			paths.push({
				segments,
				hint,
				specificity: segments.filter((s) => s !== '*').length
			});
	}
	paths.sort((a, b) => a.specificity - b.specificity);
	c = { names, paths };
	compiled.set(hints, c);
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

/** Merges every hint that applies to `path`: name rules first, then path rules, most specific last. */
export function resolveHint(
	hints: Hints | undefined,
	path: Path
): Hint | undefined {
	if (!hints || path.length === 0) return undefined;
	const { names, paths } = compile(hints);
	const last = path[path.length - 1];
	const byName =
		typeof last === 'string' && last !== EACH ? names.get(last) : undefined;
	let out: Hint | undefined = byName ? { ...byName } : undefined;
	for (const r of paths)
		if (matches(r.segments!, path)) out = { ...out, ...r.hint };
	return out;
}

/** One hint over another, option by option: the reader's over a schema's. `values` merge. */
export function layered(under: Hint | undefined, over: Hint | undefined) {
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

/** The keys whose hints apply to `path`, as resolveHint finds them; `"$"` for the root. */
export function matchingKeys(hints: Hints, path: Path): string[] {
	if (path.length === 0) return '$' in hints ? ['$'] : [];
	const last = path[path.length - 1];
	return Object.keys(hints).filter((pattern) => {
		const segments = parsePattern(pattern);
		if (segments) return matches(segments, path);
		return typeof last === 'string' && last !== EACH && pattern.trim() === last;
	});
}

export interface ParsedHints {
	hints: Hints;
	errors: string[];
	/** The text isn't JSON at all, so callers can keep the last good hints while it's being typed. */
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

/** `"amount"` (ascending) or `{ "by": "amount", "dir": "desc" }`. */
function parseSort(v: unknown): SortHint | undefined {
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

const DAY = /^\d{4}-\d{2}-\d{2}$/;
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
const isTextList = (x: unknown): x is string[] =>
	Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'string');

/** A filter hint as FilterHint describes it; one kind of filter per object, never two mixed. */
function parseFilter(v: unknown): FilterHint | undefined {
	if (v === 'duplicates' || v === 'empty' || v === 'notEmpty') return v;
	if (Array.isArray(v)) return v.every(isFilterValue) ? v : undefined;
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
		if (!Array.isArray(v.except) || !v.except.every(isFilterValue))
			return undefined;
		if (numbers && !v.except.every((x) => typeof x === 'number'))
			return undefined;
		if (days && !v.except.every(day)) return undefined;
	}
	return v;
}

/**
 * Whether two hints texts say the same: the same text, or both read to the same hints however
 * written (`{}` and nothing, keys in another order, other spacing). Text that doesn't read is
 * the same only as itself.
 */
export function sameHints(a: string, b: string): boolean {
	if (a === b) return true;
	const [x, y] = [parseHints(a), parseHints(b)];
	if (x.invalid || y.invalid) return false;
	return canonical(x.hints) === canonical(y.hints);
}

/** JSON with every object's keys sorted. */
function canonical(value: unknown): string {
	return JSON.stringify(value, (_, v: unknown) =>
		isPlainObject(v)
			? Object.fromEntries(Object.entries(v).sort(([p], [q]) => order(p, q)))
			: v
	);
}

/**
 * A hints or labels file's text as the object it has to hold, else what's wrong with it: empty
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

/** Parses the hints editor text. Bad entries are dropped and reported, the rest still apply. */
export function parseHints(text: string): ParsedHints {
	const read = objectIn(text, 'hints.errorNotObject');
	if (!('object' in read)) return { hints: {}, ...read };
	const raw = read.object;

	const hints: Hints = {};
	const errors: string[] = [];
	for (const [pattern, h] of Object.entries(raw)) {
		if (!isPlainObject(h)) {
			errors.push(t('hints.errorEntryNotObject', { pattern }));
			continue;
		}
		const hint: Hint = {};
		for (const [name, v] of Object.entries(h)) {
			if (!Object.hasOwn(HINT_PROPERTIES, name)) {
				errors.push(t('hints.errorUnknownHint', { pattern, hint: name }));
				continue;
			}
			// Every option of Hint has its case: one without fails to compile at `default`.
			const k = name as keyof Hint;
			const bad = () =>
				errors.push(
					t('hints.errorUnsupportedValue', {
						pattern,
						hint: k,
						value: JSON.stringify(v)
					})
				);
			switch (k) {
				case 'heading':
					if (pattern !== '$')
						errors.push(t('hints.errorRootOnly', { pattern, hint: k }));
					else if (typeof v === 'string') hint.heading = v;
					else bad();
					break;
				case 'select': {
					if (pattern !== '$') {
						errors.push(t('hints.errorRootOnly', { pattern, hint: k }));
						break;
					}
					if (typeof v !== 'string' || !v.trim()) {
						bad();
						break;
					}
					const e = queryError(v.trim());
					if (e)
						errors.push(
							t('hints.errorSelect', {
								message: e.message,
								at: e.position === undefined ? '?' : String(e.position + 1)
							})
						);
					else hint.select = v.trim();
					break;
				}
				case 'label':
				case 'title':
				case 'currency':
				case 'description':
					if (typeof v === 'string') hint[k] = v;
					else bad();
					break;
				// Hints name columns by their keys.
				case 'groupBy':
				case 'measure':
				case 'split':
				case 'from':
				case 'to':
					if (typeof v === 'string') hint[k] = columnKey(v);
					else bad();
					break;
				case 'chart':
					if (isOneOf(CHARTS, v)) hint.chart = v;
					else bad();
					break;
				case 'period':
					if (isOneOf(PERIODS, v)) hint.period = v;
					else bad();
					break;
				case 'pinned':
					if (typeof v === 'boolean' || v === 'left' || v === 'right')
						hint.pinned = v;
					else bad();
					break;
				case 'hidden':
				case 'detail':
				case 'collapsed':
					if (typeof v === 'boolean') hint[k] = v;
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
						hint[k] = v;
					else bad();
					break;
				case 'multiplier':
					if (typeof v === 'number' && Number.isFinite(v) && v !== 0)
						hint.multiplier = v;
					else bad();
					break;
				case 'width':
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= 1
						&& v <= MAX_WIDTH
					)
						hint[k] = v;
					else bad();
					break;
				case 'pageSize':
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= PAGE_SIZES.min
						&& v <= PAGE_SIZES.max
					)
						hint[k] = v;
					else bad();
					break;
				case 'format':
					if (typeof v === 'string' && formats().includes(v)) hint.format = v;
					else bad();
					break;
				case 'linkTemplate':
					if (isLinkTemplate(v)) hint.linkTemplate = v;
					else bad();
					break;
				case 'text': {
					const list: unknown[] = Array.isArray(v) ? v : [v];
					if (
						list.length > 0
						&& list.every((s): s is TextStyle => isOneOf(TEXT_STYLES, s))
						&& list.filter((s) => s.startsWith('h')).length <= 1
					)
						hint.text = list;
					else bad();
					break;
				}
				case 'ellipsis':
					if (isOneOf(ELLIPSES, v)) hint.ellipsis = v;
					else bad();
					break;
				case 'sourceUnit':
					if (
						isOneOf(DURATION_UNITS, v)
						|| isOneOf(PERCENT_SCALES, v)
						|| isOneOf(BITRATE_UNITS, v)
						|| isOneOf(BASIS_POINT_UNITS, v)
					)
						hint.sourceUnit = v;
					else bad();
					break;
				case 'view':
					if (typeof v === 'string' && views().includes(v)) hint.view = v;
					else bad();
					break;
				case 'aggregate':
					if (isOneOf(AGGREGATES, v)) hint.aggregate = v;
					else bad();
					break;
				case 'scale':
					if (isOneOf(SCALES, v)) hint.scale = v;
					else bad();
					break;
				case 'mask':
					if (isOneOf(MASKS, v)) hint.mask = v;
					else bad();
					break;
				case 'range':
					if (
						Array.isArray(v)
						&& v.length === 2
						&& v.every((x) => typeof x === 'number' && Number.isFinite(x))
						&& (v[0] as number) < (v[1] as number)
					)
						hint.range = [v[0] as number, v[1] as number];
					else bad();
					break;
				case 'dateFormat':
					if (isOneOf(DATE_FORMATS, v)) hint.dateFormat = v;
					else bad();
					break;
				case 'sourceZone':
					if (isTimeZone(v)) hint.sourceZone = v;
					else bad();
					break;
				case 'sourceClock':
					if (isOneOf(CLOCK_READINGS, v)) hint.sourceClock = v;
					else bad();
					break;
				case 'convert': {
					const c = parseConversion(v);
					if (c) hint.convert = c;
					else bad();
					break;
				}
				case 'columns':
				case 'order':
				case 'add':
					if (Array.isArray(v) && v.every((c) => typeof c === 'string'))
						hint[k] = v.map(columnKey);
					else bad();
					break;
				case 'tones':
					if (
						isPlainObject(v)
						&& Object.values(v).every((t) => isOneOf(NAMED_TONES, t))
					)
						hint.tones = v as Record<string, NamedTone>;
					else bad();
					break;
				case 'values':
					if (isTextMap(v)) hint.values = v;
					else bad();
					break;
				case 'scatter':
					if (
						isTextMap(v)
						&& v.x
						&& v.y
						&& Object.keys(v).every((k) => ['x', 'y', 'color'].includes(k))
					)
						hint.scatter = {
							x: columnKey(v.x),
							y: columnKey(v.y),
							...(v.color && { color: columnKey(v.color) })
						};
					else bad();
					break;
				case 'sort': {
					const s = parseSort(v);
					if (s) hint.sort = s;
					else bad();
					break;
				}
				case 'compare': {
					const c = parseCompare(v);
					if (c !== undefined) hint.compare = c;
					else bad();
					break;
				}
				case 'filter': {
					const f = parseFilter(v);
					if (f) hint.filter = f;
					else bad();
					break;
				}
				default:
					k satisfies never;
			}
		}
		hints[pattern] = hint;
	}
	return { hints, errors };
}

const isTextMap = (v: unknown): v is Record<string, string> =>
	isPlainObject(v) && Object.values(v).every((t) => typeof t === 'string');

/**
 * A labels file: one language's wording for the data, keyed like hints. A field's label alone
 * (`"amount": "Částka"`), or with what its values read as
 * (`"status": { "label": "Stav", "values": { "paid": "Zaplaceno" } }`).
 */
export function parseLabels(text: string): ParsedHints {
	const read = objectIn(text, 'hints.errorLabelsNotObject');
	if (!('object' in read)) return { hints: {}, ...read };
	const raw = read.object;
	const hints: Hints = {};
	const errors: string[] = [];
	for (const [pattern, v] of Object.entries(raw)) {
		const hint = labelHint(v);
		if (hint) hints[pattern] = hint;
		else errors.push(t('hints.errorBadLabel', { pattern }));
	}
	return { hints, errors };
}

/** One field's wording in one language: its label, or `{ "label", "values" }`. */
function labelHint(v: unknown): Hint | undefined {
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
	/** Each language's wording, as one language's labels file would give it. */
	byLanguage: Record<string, Hints>;
	errors: string[];
	invalid?: boolean;
}

/**
 * Labels in every language: each key's wording by language, as one language's file words it
 * (`"status": { "en": "Status", "cs": { "label": "Stav", "values": { "paid": "zaplaceno" } } }`).
 * A data file's own (`orders.labels.json`) is keyed like hints; a folder's (`labels.json`) by
 * field name, as it words every file in the folder: `keys: 'name'` reports a path among them.
 */
export function parseAllLanguages(
	text: string,
	keys: 'pattern' | 'name' = 'pattern'
): ParsedAllLanguages {
	const byLanguage: Record<string, Hints> = {};
	const read = objectIn(text, 'hints.errorLabelsNotObject');
	if (!('object' in read)) return { byLanguage, ...read };
	const raw = read.object;
	const errors: string[] = [];
	for (const [pattern, entry] of Object.entries(raw)) {
		if (keys === 'name' && parsePattern(pattern) !== undefined) {
			errors.push(t('hints.errorLabelsFieldName', { pattern }));
			continue;
		}
		if (
			!isPlainObject(entry)
			|| !Object.keys(entry).every((l) => LANGUAGE_ONLY.test(l))
		) {
			errors.push(t('hints.errorLabelsByLanguage', { pattern }));
			continue;
		}
		for (const [lang, v] of Object.entries(entry)) {
			const hint = labelHint(v);
			if (hint) (byLanguage[lang] ??= {})[pattern] = hint;
			else errors.push(t('hints.errorBadLabelIn', { pattern, lang }));
		}
	}
	return { byLanguage, errors };
}

/** Where a document's labels come from, as each file's text. */
export interface LabelTexts {
	/** One language's files beside the data (`orders.cs.labels.json`), by language. */
	byLanguage?: Record<string, string>;
	/** The data's own file in every language: `orders.labels.json`. */
	own?: string;
	/** The `labels.json` of the data's folder and of those above it, nearest first. */
	folders?: string[];
}

/**
 * The wording in the reader's language, from every labels file there is. The closest language
 * wins (cs-CZ, then cs, then English); within one language, the narrower file: a folder's
 * `labels.json` under one nearer to the data, under the data's own file in every language, under
 * its file in that one language.
 */
export function labelsFor(files: LabelTexts, language: string): Hints {
	const layers: Record<string, Hints>[] = [
		...[...(files.folders ?? [])]
			.reverse()
			.map((f) => parseAllLanguages(f, 'name').byLanguage),
		...(files.own === undefined
			? []
			: [parseAllLanguages(files.own).byLanguage]),
		Object.fromEntries(
			Object.entries(files.byLanguage ?? {}).map(([l, text]) => [
				l,
				parseLabels(text).hints
			])
		)
	];
	let out: Hints = {};
	for (const lang of [...fallbackChain(language)].reverse())
		for (const layer of layers)
			for (const [l, hints] of Object.entries(layer))
				if (l.toLowerCase() === lang.toLowerCase())
					out = withLabels(out, hints);
	return out;
}

/** One field of the document as a shared `labels.json` words it, and which file that is. */
export interface SharedLabel {
	field: string;
	/** Its name in the reader's language; undefined when the file words only its values. */
	label?: string;
	/** The file's path, e.g. `01-tables/labels.json`. */
	from: string;
}

/**
 * The fields of the document that a folder's `labels.json` words in the reader's language, the
 * nearest file winning, with the file each comes from. Fields `own` already words are left out:
 * the Labels tab shows those in its editor.
 */
export function sharedLabels(
	folders: { name: string; text: string }[],
	language: string,
	fields: Iterable<string>,
	own: Hints
): SharedLabel[] {
	const files = folders.map((f) => ({
		from: f.name,
		hints: labelsFor({ folders: [f.text] }, language)
	}));
	const out: SharedLabel[] = [];
	for (const field of fields) {
		if (own[field]) continue;
		const file = files.find((f) => f.hints[field]);
		if (file)
			out.push({
				field,
				label: file.hints[field].label,
				from: file.from
			});
	}
	return out;
}

/** Most items of a list looked at for its fields: a big table's rows share them. */
const FIELD_SAMPLE = 200;

/** The field names in a document, in the order first met; a list's first items stand for the rest. */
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

/** The labels file in the reader's language, the nearest there is (cs-CZ, then cs), parsed. */
export function labelsIn(
	texts: Record<string, string>,
	language: string
): (ParsedHints & { lang: string }) | undefined {
	const keys = Object.keys(texts);
	const lang = fallbackChain(language)
		.map((l) => keys.find((k) => k.toLowerCase() === l.toLowerCase()))
		.find((k) => k !== undefined);
	return lang === undefined ? undefined : { lang, ...parseLabels(texts[lang]) };
}

/** Hints with a labels file's wording laid over them; a value's own words merge with the hints'. */
export function withLabels(hints: Hints, labels: Hints): Hints {
	const out: Hints = { ...hints };
	for (const [pattern, l] of Object.entries(labels)) {
		const h = out[pattern];
		out[pattern] = {
			...h,
			...(l.label !== undefined && { label: l.label }),
			...((h?.values || l.values) && { values: { ...h?.values, ...l.values } })
		};
	}
	return out;
}

/** One value of an option with fixed values, and what it does, in markdown. */
type Choice = readonly [value: string | boolean, text: string];

const plainText = (markdown: string) => markdown.replaceAll('`', '');

/**
 * An option with fixed values, each explained: the editor shows a suggested value's own line
 * beside it, and a written one's on hover. `description` lists them all, for tools that read
 * only that.
 */
function choices(intro: string, values: readonly Choice[]) {
	const shown = (v: Choice[0]) => JSON.stringify(v);
	return {
		enum: values.map(([v]) => v),
		description: [
			plainText(intro),
			...values.map(([v, t]) => `${shown(v)}: ${plainText(t)}`)
		].join('; '),
		markdownDescription: [
			intro,
			'',
			...values.map(([v, t]) => `- \`${shown(v)}\`: ${t}`)
		].join('\n'),
		enumDescriptions: values.map(([, t]) => plainText(t)),
		markdownEnumDescriptions: values.map(([, t]) => t)
	};
}

/** Quoted names and JSON in a description as code: `"amount"`, `{ "by": "amount" }`. */
const QUOTED = /[{[][^{}[\]]*"[^{}[\]]*[}\]]|"[^"\n]*"/g;
const codeSpans = (text: string) => text.replace(QUOTED, (m) => `\`${m}\``);

/**
 * The schema with each description also as markdown, its quoted names and JSON as code, where
 * it has none of its own. Read when asked, so the plugins' formats and views are in it.
 */
function withMarkdown<T>(schema: T): T {
	if (Array.isArray(schema)) return schema.map(withMarkdown) as T;
	if (!isPlainObject(schema)) return schema;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(schema))
		out[k] = k === 'enum' || k.endsWith('escriptions') ? v : withMarkdown(v);
	if (typeof out.description === 'string' && !out.markdownDescription)
		out.markdownDescription = codeSpans(out.description);
	return out as T;
}

const TEXT_STYLE_CHOICES: Choice[] = [
	...TEXT_STYLES.filter((s) => /^h\d$/.test(s)).map((s): Choice => [
		s,
		`A heading, level ${s[1]}`
	]),
	['bold', 'Bold'],
	['italic', 'Italic'],
	['underline', 'Underlined']
];
const textStyles = () => {
	const {
		enum: values,
		enumDescriptions,
		markdownEnumDescriptions
	} = choices('', TEXT_STYLE_CHOICES);
	return {
		enum: values,
		enumDescriptions,
		markdownEnumDescriptions
	};
};

/** Each option of Hint, as the schema describes it: a missing or extra one is a type error. */
const HINT_PROPERTIES = {
	label: {
		type: 'string',
		description:
			'The name shown for the field or column instead of its key, which shows humanized otherwise ("orderNumber" as "Order Number")'
	},
	heading: {
		type: 'string',
		description:
			'On "$" only: the document\'s heading, big above everything, and an exported page\'s title (in the app, its file name too; the command line\'s --title overrides it). Not the same as "title"'
	},
	select: {
		type: 'string',
		description:
			'On "$" only: a JSONPath query (RFC 9535), and only what it finds shows, e.g. "$.data.products" or "$..orders[?@.total > 100]". One match shows as that value, still at its place in the document: other hints name it by its paths in the document ("$.data.products[].price"). Several show as a list of them, a document of its own, which other hints name from "$" ("$[*].price"); field names apply either way. Nothing found, or a query that isn\'t JSONPath, says so in place of the document. Exports carry the whole document and select again when opened; the command line\'s --select (or this hint, there) carries only the selection'
	},
	title: {
		type: 'string',
		description:
			'The field whose value names these objects in one-line summaries, e.g. "method" for payments: on a field holding them, its collapsed section\'s summary; on a column holding them, its cells; on the table, its rows in a scatter plot or graph. Unset, a name-like field wins (name, displayName…), then a code (orderNumber, sku), then an id, then a category'
	},
	hidden: {
		type: 'boolean',
		description:
			'true: do not show this field; an exported page still carries it (see "mask"). A table column starts hidden and stays in the column list, so the reader can show it. In a table of 50 rows or more, a column fewer than 1 in 20 rows fill starts hidden; false shows it'
	},
	pinned: choices(
		'On a column: keep it at an edge while the table scrolls sideways. A `"detail"` column is never pinned',
		[
			[true, 'At the left edge'],
			['left', 'At the left edge'],
			['right', 'At the right edge'],
			[
				false,
				"Not pinned, also a column pinned by default (a comparison's key column)"
			]
		]
	),
	detail: {
		type: 'boolean',
		description:
			'On a column: show it in full on a line of its own under each row, across the table, instead of as a column (a description, a message). Search, sort and filters still use it'
	},
	get format() {
		return choices(
			"Force how a value is formatted, in place of what its key and value suggest; ignored for a value that can't be shown that way, and for an empty one",
			[
				[
					'text',
					'As written, wrapping, nothing detected: JSON in a string stays a string'
				],
				['plain', 'As written in the code font on one line: an ID, a code'],
				['number', 'Grouped digits'],
				[
					'money',
					'With the `"currency"` hint, else the row\'s currency field, else a code the key ends in (`priceUsd`)'
				],
				['percent', '`0.15` and `15` both show as 15%'],
				['bytes', 'A number of bytes as KB, MB…'],
				[
					'duration',
					'A number in the unit `"sourceUnit"` names, else as milliseconds, or an ISO 8601 duration string (`PT3M`)'
				],
				[
					'date',
					'A date string, or a number as Unix seconds or milliseconds; shown as `"dateFormat"` says'
				],
				['chip', 'A coloured label (see `"tones"`)'],
				[
					'bool',
					'A yes/no mark: `false`, `0`, `no`, `off` and `""` read no, anything else yes'
				],
				['url', 'An http(s) link'],
				[
					'image',
					'Base64, a data URI, or an http(s) URL, which shows as a link until the reader turns on web media'
				],
				['email', 'A mailto link'],
				['color', 'A CSS colour with its swatch'],
				['json', 'A string holding JSON, shown as the structure'],
				['markdown', 'A string rendered as markdown'],
				[
					'code',
					'In the code font; CSS, HTML, XML, SQL and other known languages as a laid-out block'
				],
				...valueKinds()
					.filter((k) => k.hinted)
					.map((k): Choice => [k.kind, k.description ?? ''])
			]
		);
	},
	linkTemplate: {
		type: 'string',
		pattern: '^https?://.*[{]value[}]',
		description:
			'Make each value the key matches a link: {value} is the value as written, encoded, e.g. "https://store.steampowered.com/app/{value}". The value still shows as it would; null, an empty string and structures get no link, and neither does a value shown as a chip or an image. Only an http(s) URL counts, a template without {value} is ignored, and nothing is fetched until the link is clicked'
	},
	text: {
		anyOf: [
			textStyles(),
			{
				type: 'array',
				items: textStyles(),
				minItems: 1
			}
		],
		description:
			'Set a simple value as markdown would: h1–h6 a heading (in an object, it takes the field\'s row without its name; in a table cell it only looks like one), bold, italic, underline; a list combines them, one heading level at most, e.g. ["h2", "bold"]. Chips keep their own size'
	},
	ellipsis: choices(
		'Where a table cell too narrow for its value puts the "…". Unset, paths and IDs get `"middle"` and other text wraps',
		[
			['middle', 'Keeps the end: a file name, an ID (`3f2a8c4e-…41ab07`)'],
			['end', 'Keeps the start'],
			['none', 'Wraps the whole value']
		] satisfies [Ellipsis, string][]
	),
	currency: {
		type: 'string',
		description:
			'ISO 4217 code for money, e.g. "EUR". A number with it shows as money. It wins over a currency field in the row (currency, currencyCode, currency_code, curr, ccy), so leave it out when rows name their own'
	},
	sourceUnit: choices(
		'What a number counts, which the data rarely says. Without it, a number under a key that only says `duration`, a percentage of 1 or less, or a bare bitrate shows as written, its column heading marked',
		[
			['ms', 'A duration in milliseconds'],
			['s', 'A duration in seconds: `90` reads 1:30'],
			['min', 'A duration in minutes'],
			['h', 'A duration in hours'],
			['fraction', 'A percentage as a fraction: `0.15` reads 15%'],
			['percent', 'A percentage as written: `15` reads 15%'],
			['bps', "A bitrate in bits per second, as ffprobe's `bit_rate` gives it"],
			[
				'kbps',
				"A bitrate in kilobits per second, as Subsonic's `bitRate` gives it: `320` reads 320 kb/s"
			],
			['Mbps', 'A bitrate in megabits per second'],
			[
				'bp',
				'Basis points: `30` reads 30 bp, with 0.30% on hover. Without it, a bare `bp` key may be base pairs, so it shows bp without the percent'
			]
		] satisfies [SourceUnit, string][]
	),
	decimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description:
			'Fixed digits after the decimal point for numbers, money and percentages; not bytes or durations'
	},
	sourceDecimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description:
			"The digits after the decimal point the numbers are written with (1004.40 has 2), which they keep, and so do their totals and chart labels. A CSV's or markdown table's column whose numbers all have the same digits after the point states it. Money and prices keep at least the digits they would anyway (a price 12.5 still reads 12.50); percentages, bytes and durations go by their own rules; decimals wins over it"
	},
	multiplier: {
		type: 'number',
		description:
			'Multiply every number by this before showing it, for a column written in thousands or 万元: 10000 reads 1,234 as 12,340,000. The tooltip keeps the value as the data has it, and totals scale with it'
	},
	get view() {
		return choices(
			"Force how a structure is laid out; one that can't be laid out that way shows as detected",
			[
				['auto', 'As detected'],
				['table', 'One row per item or key'],
				[
					'pivot',
					'`{ a: {…}, b: {…} }` as one row per inner key with a column for each of `a`, `b`, differences highlighted'
				],
				['list', "A list's items one under another"],
				['object', 'Fields and their values'],
				['chips', 'A list of simple values as chips'],
				[
					'json',
					"Written out as JSON, coloured, with Copy, whatever the file's format"
				],
				[
					'code',
					'As the file writes it, comments and spacing kept, coloured, with Copy: a markdown table as its pipes. A masked or selected document shows JSON instead'
				],
				[
					'graph',
					'Draws a table\'s rows as links between its `"from"` and `"to"` columns, above the table'
				],
				[
					'diff',
					'On an object of exactly two lists of rows (`{ "before": […], "after": […] }`): one table of what was added, removed and changed, rows matched by a key column'
				],
				...structureViews()
					.filter((v) => v.hinted)
					.map((v): Choice => [v.name, v.description ?? ''])
			] satisfies Choice[]
		);
	},
	columns: {
		type: 'array',
		items: { type: 'string' },
		description:
			'On the table: the only columns it has, in this order; the others are gone, from the column list too (to keep them, use "order"; to start one hidden, "hidden" on it). A dotted path ("customer.name") pulls a nested field up as a column. With it, "order" is ignored'
	},
	add: {
		type: 'array',
		items: { type: 'string' },
		description:
			'On the table: nested fields to pull up as columns, e.g. "customer.name", each beside the field it comes from; unlike "columns", the others still show'
	},
	width: {
		type: 'integer',
		minimum: 1,
		maximum: MAX_WIDTH,
		description:
			'On a column: its width in pixels, as dragging its edge sets it'
	},
	order: {
		type: 'array',
		items: { type: 'string' },
		description:
			'On the table: the columns to lead with, in this order; the ones it leaves out follow instead of going, unlike "columns"'
	},
	description: {
		type: 'string',
		description:
			"What the field means, on hover over its name or its column's heading"
	},
	pageSize: {
		type: 'integer',
		minimum: PAGE_SIZES.min,
		maximum: PAGE_SIZES.max,
		description: 'On the table: rows per page. Unset, 25'
	},
	collapsed: {
		type: 'boolean',
		description:
			"On a field holding a list or object: true starts its section closed, false open. Unset, the document's top two levels start open and deeper ones closed"
	},
	dateFormat: choices("How dates show. Unset, as the reader's settings say", [
		['auto', 'The date, and its time when the value has one'],
		['date', 'The date only'],
		['datetime', 'The date and the time'],
		['time', 'The time only'],
		['relative', '"3 days ago", the exact date on hover'],
		['iso', 'As ISO 8601: `2024-03-05T14:30:00Z`']
	] satisfies [DateFormat, string][]),
	sourceClock: choices(
		'What a two-part clock under a duration counts. Without it, such a clock shows as written, unless a clock with hours in its column (`1:00:00` beside `45:00`) shows the column is `m:ss`',
		[
			['h:mm', "Hours and minutes: a flight's `2:15`, a timesheet's `7:30`"],
			['m:ss', "Minutes and seconds: a track's `3:45`"]
		] satisfies [ClockReading, string][]
	),
	sourceZone: {
		type: 'string',
		description:
			'The IANA time zone a date-time without an offset was written in, e.g. "UTC" for Python\'s utcnow() or "Europe/Prague" for a local MySQL DATETIME. With it, such a time shows in the reader\'s zone and can read "3 hours ago"; without it, it shows as written, as its moment is unknown'
	},
	aggregate: choices('On a column: the total in the footer row', [
		['count', 'How many rows hold a value'],
		['distinct', 'How many different values'],
		['sum', 'The sum'],
		['avg', 'The average'],
		['min', 'The lowest, in the order the column sorts in: dates and text too'],
		['max', 'The highest, in the order the column sorts in: dates and text too']
	] satisfies [Aggregate, string][]),
	mask: choices(
		'Hide the value itself, in the data and not only on screen: search, copies, charts and exported pages get only the mask. A list or object is redacted whole',
		[
			['redact', 'A fixed-length `••••••••`, however long the value was'],
			[
				'ends',
				'The last letters and digits, a quarter of them and at most 4, separators kept: `•••• •••• •••• 4242`'
			],
			['prefix', "A secret's kind and first few characters: `sk_live_51Hx…`"],
			[
				'email',
				"The first letter and the domain: `j•••@example.com`; a value that isn't an email is redacted"
			]
		] satisfies [Mask, string][]
	),
	scale: choices('On a number column: colour it by value', [
		['shade', 'Light to dark, low to high'],
		['bar', 'A bar behind the value, from zero'],
		['diverge', 'Red below zero, blue above']
	] satisfies [ColorScale, string][]),
	range: {
		type: 'array',
		items: { type: 'number' },
		minItems: 2,
		maxItems: 2,
		description:
			"On a number column: the values its colour scale runs between, low to high: [1, 5] for a rating. Unset, the column's lowest and highest"
	},
	convert: {
		type: 'object',
		description:
			'On a money column whose rows use different currencies: adds a column beside it in one currency (key "<column>_<to>", e.g. "amount_EUR") that totals, sorts and charts; the original stays, and its "aggregate" moves to the new column. Needs "rate" or "rates". Rows already in "to" need no rate; rows that can\'t be converted are left out of totals',
		additionalProperties: false,
		properties: {
			to: {
				type: 'string',
				description: 'The ISO 4217 currency to convert to, e.g. "EUR"'
			},
			rate: {
				type: 'string',
				description:
					'The field on each row holding its exchange rate; the amount is multiplied by it'
			},
			divide: {
				type: 'boolean',
				description:
					'With "rate": divide by it instead, for a rate given as units per "to" currency'
			},
			rates: {
				type: 'object',
				additionalProperties: { type: 'number' },
				description:
					'A fixed table keyed by the currency the row\'s currency field names (currency, currencyCode, currency_code, curr, ccy): 1 unit of it is this many units of "to", e.g. { "CZK": 0.04 }'
			}
		}
	},
	tones: {
		type: 'object',
		additionalProperties: choices('The colour of the chips with this value', [
			['good', 'Good news: paid, done'],
			['bad', 'Bad news: failed, cancelled'],
			['warn', 'Needs a look: on hold, overdue'],
			['neutral', 'Neither: a draft, unknown']
		] satisfies [NamedTone, string][]),
		description:
			'The colour per value of a value shown as a chip or a yes/no mark, e.g. { "on hold": "warn" }; on other values it does nothing, so add "format": "chip"'
	},
	scatter: {
		type: 'object',
		additionalProperties: false,
		required: ['x', 'y'],
		properties: {
			x: { type: 'string', description: 'Number column across' },
			y: { type: 'string', description: 'Number column up' },
			color: {
				type: 'string',
				description: 'Column the dots are coloured by'
			}
		},
		description:
			'On the table: its rows as dots above it, one number column against another'
	},
	values: {
		type: 'object',
		additionalProperties: { type: 'string' },
		description:
			'What a value reads as, e.g. { "P": "Paid" }; the value itself shows on hover, and "tones" and CSS still match it'
	},
	groupBy: {
		type: 'string',
		description:
			'On the table: the column it opens grouped by, one row per value. "chart", "measure" and "split" need it'
	},
	period: choices(
		'With `"groupBy"` naming a date column: the period each group spans, in the time zone the dates are shown in; the chart above draws one bar or point per period, in time order. Unset, the period that gives a handful to a few dozen groups over the dates\' span (day up to 45 days, week up to 26 weeks, month up to 4 years, quarter up to 12, then year). Ignored unless the grouped column holds dates',
		[
			['day', 'A calendar day'],
			['week', 'An ISO week, starting on Monday'],
			['month', 'A calendar month'],
			['quarter', 'A quarter of the year'],
			['year', 'A calendar year'],
			[
				'exact',
				'Each distinct value its own group, as a column of text groups; the chart\'s bars sorted by size, and `"line"` draws as bars'
			]
		] satisfies [GroupPeriod, string][]
	),
	sort: {
		anyOf: [
			{ type: 'string', minLength: 1 },
			{
				type: 'object',
				additionalProperties: false,
				required: ['by'],
				properties: {
					by: {
						type: 'string',
						minLength: 1,
						description: 'The column'
					},
					dir: choices('Ascending unless `"desc"`', [
						['asc', 'Ascending: A to Z, low to high, oldest first'],
						['desc', 'Descending: Z to A, high to low, newest first']
					])
				}
			}
		],
		description:
			'On the table: the column it opens sorted by, "amount" (ascending), or { "by": "amount", "dir": "desc" }'
	},
	filter: {
		anyOf: [
			{
				type: 'array',
				items: { type: ['string', 'number', 'boolean', 'null'] },
				description: 'The values to keep; null keeps empty cells'
			},
			{ const: 'duplicates', description: 'Rows whose value repeats' },
			{
				const: 'empty',
				description: 'Empty cells: no such field, null or ""'
			},
			{ const: 'notEmpty', description: 'Cells that hold a value' },
			{
				type: 'object',
				additionalProperties: false,
				minProperties: 1,
				properties: {
					min: { type: 'number', description: 'Numbers from' },
					max: { type: 'number', description: 'Numbers up to' },
					from: {
						type: 'string',
						pattern: DAY.source,
						description: 'Days from, as yyyy-mm-dd'
					},
					to: {
						type: 'string',
						pattern: DAY.source,
						description: 'Days up to, as yyyy-mm-dd'
					},
					except: {
						type: 'array',
						items: { type: ['string', 'number', 'boolean', 'null'] },
						description: 'Values, numbers or days to leave out'
					},
					contains: {
						type: 'array',
						items: { type: 'string' },
						minItems: 1,
						description: 'Keep values containing any of these, ignoring case'
					},
					equals: {
						type: 'array',
						items: { type: 'string' },
						minItems: 1,
						description: 'Keep values equal to any of these, ignoring case'
					},
					empty: {
						type: 'array',
						items: choices('A kind of empty cell', [
							['missing', 'No such field'],
							['null', '`null`'],
							['emptyString', 'An empty string, `""`']
						] satisfies [(typeof EMPTY_KINDS)[number], string][]),
						minItems: 1,
						uniqueItems: true,
						description: 'Keep empty cells of these kinds'
					}
				}
			}
		],
		description:
			'On a column: what the table opens filtered to; the reader can change or clear it. Values to keep (["paid", "shipped"]), { "min", "max" }, { "from", "to" }, { "except": [...] }, { "contains": [...] }, { "equals": [...] }, "duplicates", "empty" (an empty cell of any kind), "notEmpty", or { "empty": [...] } with the kinds of empty to keep: "missing" (no such field), "null", "emptyString" (""). "contains" and "equals" stand alone; "except" stands alone or with a number or day range'
	},
	chart: choices('On the table, with `"groupBy"`: the chart above the groups', [
		['bars', 'Bars, as columns when grouped by date'],
		['line', 'A line, when grouped by date; otherwise bars'],
		['pie', "Each group's share of the whole"],
		['spread', 'Each group\'s values as a box plot: the `"measure"` column\'s']
	] satisfies [ChartKind, string][]),
	measure: {
		type: 'string',
		description:
			'On the table, with "groupBy": the number column whose sum per group the chart shows, whether or not the table totals it; unset, the chart counts rows. For "spread", the number column whose values it spreads'
	},
	split: {
		type: 'string',
		description:
			'On the table, with "groupBy" and a bars or line chart: the column whose values stack each bar or split the line, one with 2 to 12 values'
	},
	from: {
		type: 'string',
		description:
			'On the table, with "view": "graph" and "to": the column holding one end of each row\'s link, e.g. "origin"'
	},
	to: {
		type: 'string',
		description:
			'On the table, with "view": "graph" and "from": the column holding the other end, e.g. "destination"'
	},
	compare: {
		description:
			'How files opened together, or a "pivot" or "diff" view, compare what this key matches and everything inside it. false: not compared; it still shows, marked as not compared, and never counts as a difference (a timestamp, a request id). On the comparison itself ("$" for files opened together), it applies to every value; on a field name ("updatedAt") or a path, to that field and what it holds, its options over the comparison\'s. A path starts at the comparison, with * for the compared side and [] for every row: "$.*.meta" in files opened together, "$.*[].price" in a diff of two lists',
		oneOf: [
			{ const: false },
			{
				type: 'object',
				additionalProperties: false,
				properties: {
					unordered: {
						type: 'boolean',
						description:
							'true: a list holds the same items in any order. Lists of objects are matched by their id field where they have one, else by their values'
					},
					by: {
						type: 'string',
						description:
							'On a list of objects: the field its items are matched by, in any order (e.g. "sku"). On a diff of two lists: the column its rows are matched by. Applies to this list only, not to lists inside it'
					},
					tolerance: {
						type: 'number',
						minimum: 0,
						description:
							'Numbers at most this far apart are the same: 0.01 lets 9.999 and 10 pass'
					},
					relative: {
						type: 'number',
						minimum: 0,
						description:
							'Numbers apart by at most this fraction of the larger are the same: 0.01 is 1%. With "tolerance", passing either is enough'
					},
					ignoreCase: {
						type: 'boolean',
						description:
							'true: text that differs only in letter case is the same ("Shipped", "SHIPPED")'
					},
					trim: {
						type: 'boolean',
						description:
							'true: text that differs only in spaces, tabs or line breaks at its ends is the same'
					}
				}
			}
		]
	}
} satisfies Record<keyof Hint, object>;

/**
 * JSON Schema for the hints editor, so Monaco can validate and autocomplete. It names what the
 * plugins installed when it is made offer: make it after installing them.
 */
export const hintsSchema = () =>
	withMarkdown({
		type: 'object',
		description:
			'Keys are a field name ("amount", at any depth) or a path from the root ("$.orders[].amount", "orders.*.amount", "orders[2].amount" for the third item only, $.labels["app.kubernetes.io/name"] for a key with dots). "$" alone is the root. Where an option goes: options marked "on the table" go on the list\'s own key ("$" when the document is the list, "orders" or "$.orders" for { "orders": [...] }); options marked "on a column" go on the field name ("amount") or a path through every row ("$.orders[].amount"); a path with an index is ignored inside a table. When several keys match, they merge: field names first, then paths, the most specific last.',
		additionalProperties: {
			type: 'object',
			description:
				'How to show what the key matches: a value, a field, a table or its columns',
			additionalProperties: false,
			properties: HINT_PROPERTIES
		}
	});
