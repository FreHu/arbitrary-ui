import type { Conversion } from './convert';
import { internalKey, isOneOf, isPlainObject } from './guards';
import { parseJson } from './json';
import { t } from '../i18n/language.svelte';
import { fallbackChain } from '../i18n/index';
import { structureViews, valueKinds } from '../plugins';
import { columnKey, type ColumnKey } from './shape';
import { AGGREGATES, type Aggregate, type SortDir } from './table';
import {
	DATE_FORMATS,
	MAX_DECIMALS,
	NAMED_TONES,
	type DateFormat,
	type Kind,
	type Tone
} from './values';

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
/** The views a hint can name, before plugins add theirs. */
const VIEWS = [
	'auto',
	'table',
	'pivot',
	'list',
	'object',
	'chips',
	'json',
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
	/** How dates show: `relative` ("3 days ago"), `date`, `datetime`, `time`, `iso`, or `auto`. */
	dateFormat?: DateFormat;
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
	decimals?: number;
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
}

export interface SortHint {
	by: ColumnKey;
	dir: SortDir;
}

/** A value a filter names: as the data holds it, `null` for an empty cell. */
export type FilterValue = string | number | boolean | null;

/**
 * A column's filter as a hints file writes it: the values to keep (`["paid", "shipped"]`),
 * `"duplicates"`, or one object: a number range (`min`, `max`), a day range (`from`, `to`, as
 * `yyyy-mm-dd`), either with values left out (`except`), or `except` alone, or terms the value
 * contains (`contains`) or equals (`equals`).
 */
export type FilterHint =
	| FilterValue[]
	| 'duplicates'
	| {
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

/** Hints for the document root, written as `"$"`. */
export function rootHint(hints: Hints | undefined): Hint | undefined {
	return hints?.['$'];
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
	'equals'
];
const isFilterValue = (x: unknown): x is FilterValue =>
	x === null || ['string', 'number', 'boolean'].includes(typeof x);
const isTextList = (x: unknown): x is string[] =>
	Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'string');

/** A filter hint as FilterHint describes it; one kind of filter per object, never two mixed. */
function parseFilter(v: unknown): FilterHint | undefined {
	if (v === 'duplicates') return v;
	if (Array.isArray(v)) return v.every(isFilterValue) ? v : undefined;
	if (!isPlainObject(v)) return undefined;
	const keys = Object.keys(v);
	if (!keys.length || !keys.every((k) => FILTER_KEYS.includes(k)))
		return undefined;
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

/** Parses the hints editor text. Bad entries are dropped and reported, the rest still apply. */
export function parseHints(text: string): ParsedHints {
	if (!text.trim()) return { hints: {}, errors: [] };
	let raw: unknown;
	try {
		raw = parseJson(text);
	} catch (e) {
		return { hints: {}, errors: [(e as Error).message], invalid: true };
	}
	if (!isPlainObject(raw))
		return {
			hints: {},
			errors: [t('hints.errorNotObject')]
		};

	const hints: Hints = {};
	const errors: string[] = [];
	for (const [pattern, h] of Object.entries(raw)) {
		if (!isPlainObject(h)) {
			errors.push(t('hints.errorEntryNotObject', { pattern }));
			continue;
		}
		const hint: Hint = {};
		for (const [k, v] of Object.entries(h)) {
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
					if (
						typeof v === 'number'
						&& Number.isInteger(v)
						&& v >= 0
						&& v <= MAX_DECIMALS
					)
						hint[k] = v;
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
				case 'filter': {
					const f = parseFilter(v);
					if (f) hint.filter = f;
					else bad();
					break;
				}
				default:
					errors.push(t('hints.errorUnknownHint', { pattern, hint: k }));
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
	if (!text.trim()) return { hints: {}, errors: [] };
	let raw: unknown;
	try {
		raw = parseJson(text);
	} catch (e) {
		return { hints: {}, errors: [(e as Error).message], invalid: true };
	}
	if (!isPlainObject(raw))
		return {
			hints: {},
			errors: [t('hints.errorLabelsNotObject')]
		};
	const hints: Hints = {};
	const errors: string[] = [];
	for (const [pattern, v] of Object.entries(raw)) {
		if (typeof v === 'string') hints[pattern] = { label: v };
		else if (
			isPlainObject(v)
			&& Object.keys(v).every((k) => k === 'label' || k === 'values')
			&& (v.label === undefined || typeof v.label === 'string')
			&& (v.values === undefined || isTextMap(v.values))
		)
			hints[pattern] = v;
		else errors.push(t('hints.errorBadLabel', { pattern }));
	}
	return { hints, errors };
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

/** Each option of Hint, as the schema describes it: a missing or extra one is a type error. */
const HINT_PROPERTIES = {
	label: {
		type: 'string',
		description: 'Display name instead of the humanized key'
	},
	heading: {
		type: 'string',
		description:
			'On "$" only: the document\'s heading, big above everything, and an exported page\'s title'
	},
	title: {
		type: 'string',
		description:
			'Field that names these objects in summaries, e.g. "method" for payments'
	},
	hidden: {
		type: 'boolean',
		description:
			'Do not show this field. A table column starts hidden and stays in the column list; false shows a column few rows fill, which starts hidden otherwise'
	},
	pinned: {
		enum: [true, false, 'left', 'right'],
		description:
			'Keep this table column at an edge while the table scrolls sideways: true or "left" for the left, "right" for the right'
	},
	detail: {
		type: 'boolean',
		description:
			'Show this table column in full on a line of its own under each row, across the table'
	},
	format: {
		get enum() {
			return formats();
		},
		description: 'Force how a value is formatted'
	},
	text: {
		anyOf: [
			{ enum: [...TEXT_STYLES] },
			{ type: 'array', items: { enum: [...TEXT_STYLES] }, minItems: 1 }
		],
		description:
			'Set a simple value as markdown would: h1–h6 a heading (in an object, without the field\'s name), bold, italic, underline; a list combines them, e.g. ["h2", "bold"]'
	},
	ellipsis: {
		enum: [...ELLIPSES],
		description:
			'Where a table cell too narrow for its value puts the "…": middle keeps the end (a file name, an ID), end keeps the start, none wraps the whole value'
	},
	currency: {
		type: 'string',
		description: 'ISO 4217 code for money, e.g. "EUR"'
	},
	decimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description: 'Fraction digits for numbers and money'
	},
	view: {
		get enum() {
			return views();
		},
		get description() {
			return [
				'Force how a structure is laid out',
				'"graph" draws a table\'s rows as links between its "from" and "to" columns',
				'"diff" compares two lists of rows, matched by a key column',
				...structureViews()
					.filter((v) => v.hinted && v.description)
					.map((v) => `"${v.name}" ${v.description}`)
			].join('; ');
		}
	},
	columns: {
		type: 'array',
		items: { type: 'string' },
		description: 'Table columns to show, in order'
	},
	add: {
		type: 'array',
		items: { type: 'string' },
		description:
			'Nested fields to pull up as table columns, e.g. "customer.name", beside the field they come from; unlike columns, the others still show'
	},
	width: {
		type: 'integer',
		minimum: 1,
		maximum: MAX_WIDTH,
		description:
			"A table column's width in pixels, as dragging its edge sets it"
	},
	order: {
		type: 'array',
		items: { type: 'string' },
		description:
			'Table columns first, in this order; the ones it leaves out follow instead of hiding'
	},
	description: {
		type: 'string',
		description: 'What the field means, on hover over its name'
	},
	pageSize: {
		type: 'integer',
		minimum: PAGE_SIZES.min,
		maximum: PAGE_SIZES.max,
		description: 'Rows per table page'
	},
	collapsed: {
		type: 'boolean',
		description: 'Start this section collapsed'
	},
	dateFormat: {
		enum: [...DATE_FORMATS],
		description:
			'How dates show: relative ("3 days ago"), date, datetime, time, iso, auto'
	},
	aggregate: {
		enum: [...AGGREGATES],
		description: 'Table column total in the footer row'
	},
	mask: {
		enum: [...MASKS],
		description:
			"Hide the value itself, also in search, copies and exported pages: redact shows a fixed-length ••••••••, ends the last few characters (•••• 4242), prefix a secret's kind and first few (sk_live_51Hx…), email the first letter and the domain (j•••@example.com)"
	},
	scale: {
		enum: [...SCALES],
		description:
			'Colour a number column by value: shade (light to dark blue), bar (a bar behind the value), diverge (red below zero, blue above)'
	},
	range: {
		type: 'array',
		items: { type: 'number' },
		minItems: 2,
		maxItems: 2,
		description:
			"The values a colour scale runs between, low to high: [1, 5] for a rating. Unset, the column's lowest and highest"
	},
	convert: {
		type: 'object',
		description:
			'Convert money to one currency for totals, sorting and charts. Use a per-row rate field or a fixed rates table.',
		additionalProperties: false,
		properties: {
			to: {
				type: 'string',
				description: 'Target ISO currency, e.g. "EUR"'
			},
			rate: {
				type: 'string',
				description: 'Field on each row holding its exchange rate'
			},
			divide: {
				type: 'boolean',
				description:
					'Divide by the rate instead of multiplying (rate = units per target)'
			},
			rates: {
				type: 'object',
				additionalProperties: { type: 'number' },
				description:
					'1 unit of each currency = this many units of "to", e.g. { "CZK": 0.04 }'
			}
		}
	},
	tones: {
		type: 'object',
		additionalProperties: { enum: [...NAMED_TONES] },
		description: 'Chip colour per value'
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
		description: "A table's rows as dots: one number column against another"
	},
	values: {
		type: 'object',
		additionalProperties: { type: 'string' },
		description:
			'What a value reads as, e.g. { "P": "Paid" }; the value itself shows on hover'
	},
	groupBy: {
		type: 'string',
		description: 'Open this table grouped by a column'
	},
	sort: {
		anyOf: [
			{ type: 'string', minLength: 1 },
			{
				type: 'object',
				additionalProperties: false,
				required: ['by'],
				properties: {
					by: { type: 'string', minLength: 1, description: 'The column' },
					dir: { enum: ['asc', 'desc'], description: 'Ascending unless "desc"' }
				}
			}
		],
		description:
			'Open this table sorted by a column: "amount", or { "by": "amount", "dir": "desc" }'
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
					}
				}
			}
		],
		description:
			'Open this table filtered on this column: values to keep (["paid", "shipped"]), { "min", "max" }, { "from", "to" }, { "except": [...] }, { "contains": [...] }, { "equals": [...] } or "duplicates"'
	},
	chart: {
		enum: [...CHARTS],
		description:
			"Chart above a grouped table: bars (columns when grouped by date), line (grouped by date), pie, or spread (each group's values as a box plot)"
	},
	measure: {
		type: 'string',
		description:
			'Number column whose sum per group the chart shows, whether or not the table totals it; unset, the chart counts rows. For "spread", the number column whose values it spreads'
	},
	split: {
		type: 'string',
		description: "Stack each bar by this column's values"
	},
	from: {
		type: 'string',
		description:
			'With "view": "graph": the column holding one end of each row\'s link, e.g. "origin"'
	},
	to: {
		type: 'string',
		description:
			'With "view": "graph": the column holding the other end, e.g. "destination"'
	}
} satisfies Record<keyof Hint, object>;

/**
 * JSON Schema for the hints editor, so Monaco can validate and autocomplete. It names what the
 * plugins installed when it is read offer: read it after installing them.
 */
export const HINTS_SCHEMA = {
	type: 'object',
	description:
		'Keys are a field name ("amount", any depth) or a path from the root ("$.orders[].amount", "orders.*.amount"). "$" alone is the root.',
	additionalProperties: {
		type: 'object',
		additionalProperties: false,
		properties: HINT_PROPERTIES
	}
};
