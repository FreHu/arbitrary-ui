import { createContext } from 'svelte';
import type { SvelteMap } from 'svelte/reactivity';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import {
	layered,
	resolveHint,
	type Hint,
	type Hints,
	type Path
} from '@arbitrary-ui/core/infer/hints';
import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import type { PinSide } from './table-columns';
import type { MenuItem } from './menu';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import {
	missingColumnText,
	missingFieldsText,
	schemaErrorText
} from '@arbitrary-ui/core/infer/schema-errors';
import {
	pathKey,
	type SchemaErrors,
	type SchemaVariants,
	type VariantAt
} from './schema-index';

/** Where a table puts its page controls: above it, below it, or both. */
export const PAGER_PLACES = ['top', 'bottom', 'both'] as const;
export type PagerPlace = (typeof PAGER_PLACES)[number];

/** How the reader wants tables paged: how many rows a page starts with, and where the controls sit. */
export interface Paging {
	/** Rows per page for a table whose hints don't say; unset, the table's own default. */
	readonly pageSize?: number;
	readonly controls: PagerPlace;
}

/** Settings every render component reads. Getters, so components react when they change. */
export interface RenderSettings {
	readonly hints: Hints;
	readonly format: FormatOptions;
	/** The whole document, for `$ref` pointers to resolve against. */
	readonly root: unknown;
	/** .NET `$id` → object (see normalizeRefs); empty for other documents. */
	readonly ids: Map<string, unknown>;
	/**
	 * What the user changed about each table's columns, by table position (see layoutKey). A table
	 * opened inside a row is made anew each time; this is how it keeps its added columns.
	 */
	readonly layouts: Map<string, TableLayout>;
	/** A path to bring into view: sections open, tables page to its row, lists show it. */
	readonly reveal?: Reveal;
	/** What the document's JSON Schema says (see schemaHints), under the reader's hints. */
	readonly schemaHints?: Hints;
	/** Where the document breaks its JSON Schema, by pathKey; unset until checked, or without a schema. */
	readonly schemaErrors?: SchemaErrors;
	/** The values under a `oneOf`, with the branches they match, by pathKey; unset like schemaErrors. */
	readonly schemaVariants?: SchemaVariants;
	/** Values carry their path (`data-path`), for a host that maps them to its text and back. */
	readonly markPaths: boolean;
	/** Read as a log: no column starts hidden for being rare (see rareColumns). */
	readonly log?: boolean;
	/** A file in the data's opened folder by its path from the data (see ViewerHost.localFile). */
	readonly localFile?: LocalFile;
	/** Whether images and sounds load from the web unasked (see WebMedia); unset, each asks. */
	readonly webMedia?: WebMedia;
	/** How the reader wants tables paged (see Paging); unset, each starts with its own default and both controls. */
	readonly paging?: Paging;
	/**
	 * What the reader changed in each table against the hints, as edits to them, by table: for a
	 * host that can write the hints (Save view). Unset, tables don't work it out.
	 */
	readonly viewEdits?: SvelteMap<object, readonly HintEdit[]>;
	/**
	 * The text the shown document was read from, while it shows the text's values unchanged
	 * (nothing masked or selected): what `view: "code"` shows of a value.
	 */
	readonly text?: DocumentText;
	/** Values the reader switched to code (`code: true`) or back, by pathKey. Unset, nothing offers the switch. */
	readonly codeViews?: SvelteMap<string, CodeView>;
	/** The host's own actions on a table's row, first in its menu (see RowActions). */
	readonly rowActions?: RowActions;
}

/**
 * What a host can do with the row at `path` (`[3]`, `["orders", 3]`), beyond what the viewer
 * does: rename the file a row names. None, nothing is added.
 */
export type RowActions = (path: Path) => MenuItem[];

export interface CodeView {
	readonly path: Path;
	readonly code: boolean;
}

export interface DocumentText {
	readonly text: string;
	readonly format: TextFormat;
}

/** Reads a file beside the data: undefined when there's no folder or no such file. */
export type LocalFile = (path: string) => Promise<Blob | undefined>;

/**
 * The reader's choice to load images and sounds from the web, which the host keeps. Loading one
 * tells its site the reader's IP address and that the file was opened, so it's off until the
 * reader turns it on. Never part of a document: an exported page asks its own reader.
 */
export interface WebMedia {
	/** Images show and sounds play from the web without asking. */
	readonly on: boolean;
	/** Turns it on for every document: the dialog's "Always" answer. */
	turnOn(): void;
}

export interface Reveal {
	path: Path;
	/** Counts requests, so asking for the same path again reveals it again. */
	seq: number;
}

/**
 * A value's schema errors as its tooltip, one per line; undefined where it breaks nothing. The
 * element it goes on takes `au-invalid` (hooks.css draws the flag).
 */
export function invalidTitle(
	s: RenderSettings,
	path: Path
): string | undefined {
	// A masked value isn't itself any more: what the schema says of it would only mislead.
	if (hintAt(s, path)?.mask) return undefined;
	const errors = s.schemaErrors?.at.get(pathKey(path));
	return errors?.map(schemaErrorText).join('\n');
}

/**
 * What an object's title says about it: its own schema errors, and the required fields it
 * leaves out, which have no element of their own to flag.
 */
export function objectInvalidTitle(
	s: RenderSettings,
	path: Path
): string | undefined {
	return (
		[invalidTitle(s, path), missingTitle(s, path)].filter(Boolean).join('\n')
		|| undefined
	);
}

/** The forms the schema offers the value at `path` (`oneOf`), and which it takes; undefined where it offers no choice. */
export function variantAt(
	s: RenderSettings,
	path: Path
): VariantAt | undefined {
	if (hintAt(s, path)?.mask) return undefined;
	return s.schemaVariants?.get(pathKey(path));
}

/** The required fields the object at `path` leaves out, worded; undefined when none. */
export function missingTitle(
	s: RenderSettings,
	path: Path
): string | undefined {
	const missing = s.schemaErrors?.missing.get(pathKey(path));
	return missing && missingFieldsText(missing.keys);
}

/**
 * A table's required columns that no shown column holds, with how many rows leave each out:
 * one line each, for the table's header. Undefined when there are none.
 */
export function missingColumnsTitle(
	s: RenderSettings,
	tablePath: Path,
	shown: Iterable<string>
): string | undefined {
	const missing = s.schemaErrors?.missing;
	if (!missing?.size) return undefined;
	const columns = new Set(shown);
	const rows = new Map<string, number>();
	for (const { parent, keys } of missing.values()) {
		if (
			parent.length !== tablePath.length + 1
			|| !pathStartsWith(parent, tablePath)
		)
			continue;
		for (const k of keys)
			if (!columns.has(k)) rows.set(k, (rows.get(k) ?? 0) + 1);
	}
	return rows.size
		? [...rows].map(([k, n]) => missingColumnText(k, n)).join('\n')
		: undefined;
}

/**
 * Whether `path` runs through `prefix`. Segments compare as text: a list index is a number in
 * one place and a string in another.
 */
export const pathStartsWith = (path: Path, prefix: Path) =>
	prefix.length <= path.length
	&& prefix.every((p, i) => String(p) === String(path[i]));

/** Whether two paths name the same place (see pathStartsWith). */
export const samePath = (a: Path, b: Path) =>
	a.length === b.length && pathStartsWith(a, b);

/** A `data-path` value: the path as JSON when the page marks paths, else nothing. */
export const pathAttr = (s: RenderSettings, path: Path) =>
	s.markPaths ? JSON.stringify(path) : undefined;

/** What of the path to reveal lies below `at`, when it runs through it. */
export function revealBelow(
	reveal: Reveal | undefined,
	at: Path
): Path | undefined {
	if (!reveal || !pathStartsWith(reveal.path, at)) return undefined;
	return reveal.path.slice(at.length);
}

export interface TableLayout {
	/** Columns added from the menu: nested fields, list joins and sums, time spans. */
	projections: string[];
	/** Columns hidden (`true`) or shown from the menu, over the hints and the rare-column rule. */
	hidden: [string, boolean][];
	pins: [string, PinSide | false][];
	/** Columns shown on a line under each row, or back in their column, from the menu. */
	details?: [string, boolean][];
	/** Column widths in px, dragged at the heading's edge. */
	widths?: [string, number | null][];
}

/**
 * A table's position with row numbers as `*`: every order's history is one table to the user,
 * so a column added to one shows in all of them.
 */
export const layoutKey = (path: Path, part = '') =>
	[...path.map((p) => (typeof p === 'number' ? '*' : p)), part].join('\u0000');

/** Not reactive on purpose: tables read it once when made and write it when they change. */
export const newLayouts = () => new Map<string, TableLayout>();

export const [getSettings, setSettings] = createContext<RenderSettings>();

/** A context's value, or `fallback()`'s outside it (where getting it throws) or when it is unset. */
function contextOr<T>(get: () => T | undefined, fallback: () => T): T {
	try {
		return get() ?? fallback();
	} catch {
		return fallback();
	}
}

const [getInTable, setInTable] = createContext<true>();
/** Marks what renders below as inside a table: an opened cell's nested tables. */
export const markInTable = () => setInTable(true);
/** Whether this renders inside another table's row, where the outer table does the scrolling. */
export const inTable = (): boolean => contextOr(getInTable, () => false);

const [getOpenApi, setOpenApi] = createContext<() => boolean>();
/**
 * Marks what renders below as one document, OpenAPI or not (see isOpenApi): the page's, and
 * JSON in a string, which is a document of its own.
 */
export const markOpenApi = (is: () => boolean) => setOpenApi(is);
/** Whether this renders inside an OpenAPI document, whose descriptions are markdown. */
export const inOpenApi = (): (() => boolean) =>
	contextOr(getOpenApi, () => () => false);

type Markup = Record<string, Record<string, string>>;
const [getCellMarkup, setCellMarkup] = createContext<() => Markup>();
/** Marks what renders below as a markdown table: its cells written with markup (see MarkdownBlock). */
export const markCellMarkup = (markup: () => Markup) => setCellMarkup(markup);
/** The markdown a cell was written as, by its column and the text it shows; outside a markdown table, none. */
export function cellMarkup(): (
	key: string | undefined,
	value: unknown
) => string | undefined {
	const markup = contextOr<(() => Markup) | undefined>(
		getCellMarkup,
		() => undefined
	);
	return markup
		? (key, value) =>
				key === undefined ? undefined : markup()[key]?.[String(value)]
		: () => undefined;
}

const [getCutAt, setCutAt] = createContext<() => Path | undefined>();
/** Marks what renders below as JSON cut short: the path of the value the cut fell inside. */
export const markCutAt = (at: () => Path | undefined) => setCutAt(at);
/** The path of the value a cut fell inside, in cut-short JSON rendering above; outside one, none. */
export const cutAt = (): (() => Path | undefined) =>
	contextOr(getCutAt, () => () => undefined);

/** Whether an image is what its document is about, by the key, the object holding it and its path. */
export type ShownLarge = (
	key: string | undefined,
	parent: unknown,
	path: Path | undefined
) => boolean;
const [getShownLarge, setShownLarge] = createContext<ShownLarge>();
/**
 * Marks which images below are what the document is about (an opened picture file's picture),
 * for a plugin's object layout: shown fitted to the pane, not as a thumbnail.
 */
export const markShownLarge = (is: ShownLarge) => setShownLarge(is);
/** Whether an image is shown large (see markShownLarge); with no plugin marking any, none is. */
export const shownLarge = (): ShownLarge =>
	contextOr(getShownLarge, () => () => false);

/** Settings, or defaults when a component renders outside the page (e.g. in tests). */
export const settings = (): RenderSettings =>
	contextOr(getSettings, () => ({
		hints: {},
		format: {},
		root: undefined,
		ids: new Map(),
		layouts: newLayouts(),
		markPaths: false
	}));

/** Counts in the reader's chosen locale; call during component setup, like settings(). */
export function countFormatter(): (n: number) => string {
	const s = settings();
	return (n) => formatCount(n, s.format.locale);
}

/** A heatmap's numbers, its axes' and its cells': up to six decimals. */
export const gridNumberFormat = (locale: string | undefined) =>
	numberFormat(locale, { maximumFractionDigits: 6 });

/** The hint for `path`: the schema's, with the reader's own over it. */
export function hintAt(
	s: Pick<RenderSettings, 'hints' | 'schemaHints'>,
	path: Path
): Hint | undefined {
	return layered(resolveHint(s.schemaHints, path), resolveHint(s.hints, path));
}

/** The document root's hint, layered the same way. */
export const rootHintOf = (s: RenderSettings) =>
	layered(s.schemaHints?.['$'], s.hints['$']);
