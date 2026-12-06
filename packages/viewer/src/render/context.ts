import { stringify } from '@arbitrary-ui/core/infer/json';
import { createContext, type Snippet } from 'svelte';
import type { SvelteMap } from 'svelte/reactivity';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	layered,
	resolveOptions,
	type FieldOptions,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import type { PinSide } from './table/table-columns';
import type {
	GroupCommands,
	PickedCommands,
	RowCommands
} from './table/row-commands';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import {
	missingColumnText,
	missingFieldsText,
	schemaErrorText
} from '@arbitrary-ui/core/infer/schema/schema-errors';
import {
	pathKey,
	type SchemaErrors,
	type SchemaVariants,
	type VariantAt
} from './schema-index';

import type { PagerPlace } from '@arbitrary-ui/core/infer/aui';

export { PAGER_PLACES, type PagerPlace } from '@arbitrary-ui/core/infer/aui';

/** Holds how the reader wants tables paged: how many rows a page starts with, and where the controls sit. */
export interface Paging {
	/** Holds the rows per page for a table whose options don't say; unset, the table's own default. */
	readonly pageSize?: number;
	readonly controls: PagerPlace;
}

/** Holds the settings every render component reads. Getters, so components react when they change. */
/** Names the aui file a comparison's rules come from, and how many `compare` options it holds. */
export interface RulesFrom {
	name: string;
	count: number;
}

export interface RenderSettings {
	readonly auiOptions: AuiOptions;
	/** Holds where a comparison's rules come from: they hide differences, so the comparison says so. */
	readonly rulesFrom?: RulesFrom;
	readonly format: FormatOptions;
	/** Holds the whole document, for `$ref` pointers to resolve against. */
	readonly root: unknown;
	/** Maps .NET `$id` to object (see normalizeRefs); empty for other documents. */
	readonly ids: Map<string, unknown>;
	/**
	 * Holds what the user changed about each table's columns, by table position (see layoutKey). A table
	 * opened inside a row is made anew each time; this is how it keeps its added columns.
	 */
	readonly layouts: Map<string, TableLayout>;
	/** Holds a path to bring into view: sections open, tables page to its row, lists show it. */
	readonly reveal?: Reveal;
	/** Holds what the document's JSON Schema says (see schemaOptions), under the reader's options. */
	readonly schemaOptions?: AuiOptions;
	/** Holds where the document breaks its JSON Schema, by pathKey; unset until checked, or without a schema. */
	readonly schemaErrors?: SchemaErrors;
	/** Holds the marks beside keys, by their pathKey: that the text writes one more than once, or a host's note. */
	readonly keyMarks?: ReadonlyMap<string, KeyMark>;
	/** Holds the values under a `oneOf`, with the branches they match, by pathKey; unset like schemaErrors. */
	readonly schemaVariants?: SchemaVariants;
	/** Values carry their path (`data-path`), for a host that maps them to its text and back. */
	readonly markPaths: boolean;
	/** Marks a document read as a log: no column starts hidden for being rare (see hiddenAtStart). */
	readonly log?: boolean;
	/** Reads a file in the data's opened folder by its path from the data (see ViewerHost.localFile). */
	readonly localFile?: LocalFile;
	/** Tells whether media load from the web unasked (see WebMedia); unset, each asks. */
	readonly webMedia?: WebMedia;
	/** Holds how the reader wants tables paged (see Paging); unset, each starts with its own default and both controls. */
	readonly paging?: Paging;
	/**
	 * Holds the host's own layout buttons for the document's top table, shown in its toolbar in
	 * place of Table, Cards and Code (the web app's folder: tree, flat, icon sizes). Unset, those.
	 */
	readonly tableTools?: Snippet;
	/** Names the item the host has open beside the document's top table, by its key: the table marks it (`.au-open`). */
	readonly openRow?: string;
	/** Starts the document's top table with its tree open, when it is small (a folder's listing). */
	readonly treeOpen?: boolean;
	/**
	 * Tells which tiles are the host's actions rather than items (the web app's home page: Open
	 * folder, Open files…): shown on a line of their own after the items, never picked.
	 */
	readonly actionTiles?: (row: Record<string, unknown>) => boolean;
	/**
	 * Holds what the reader changed in each table against the options, as edits to them, by table: for a
	 * host that can write the options (Save view). Unset, tables don't work it out.
	 */
	readonly viewEdits?: SvelteMap<object, readonly AuiEdit[]>;
	/**
	 * Holds the text the shown document was read from, while it shows the text's values unchanged
	 * (nothing masked or selected): what `view: "code"` shows of a value.
	 */
	readonly text?: DocumentText;
	/** Holds the values the reader switched to code (`code: true`) or back, by pathKey. Unset, nothing offers the switch. */
	readonly codeViews?: SvelteMap<string, CodeView>;
	/** Holds the lists the reader split each table along ("Split into rows"), by pathKey; none, back to the table as it was. Unset, nothing offers it. */
	readonly splits?: SvelteMap<string, SplitChoice>;
	/**
	 * Holds the field options the reader set in a column's menu (a mask, a format), by fieldChoiceKey.
	 * Unset, nothing offers them.
	 */
	readonly fieldChoices?: SvelteMap<string, FieldChoice>;
	/**
	 * Opens the menu of a field that is no column (an object's), right-clicked at `at`: its settings for
	 * every item of the list it is in. Unset where nothing can save them.
	 */
	readonly fieldMenu?: (at: { x: number; y: number }, path: Path) => void;
	/** Reads a value as the file writes it, before any mask, by its path; undefined where that can't be told. */
	readonly unmasked?: (path: Path) => unknown;
	/** Holds the host's commands on a table's or tiles' row: first in its menu, on their keys, on its link (see row-commands.ts). */
	readonly rowCommands?: RowCommands;
	/** Holds the host's commands on several rows picked at once, in the selection bar and on their keys. */
	readonly pickedCommands?: PickedCommands;
	/** Holds the host's commands on a group line of a table shown as a tree, first in its menu. */
	readonly groupCommands?: GroupCommands;
}

/** Names a field choice by its option and the pattern it is written at, for RenderSettings.fieldChoices. */
export const fieldChoiceKey = (pattern: string, option: keyof FieldOptions) =>
	`${option} ${pattern}`;

export interface CodeView {
	readonly path: Path;
	readonly code: boolean;
	/** Holds the mode picked above the code to come back in: cards, or rows; unset, as it was. */
	readonly cards?: boolean;
}

/**
 * Holds an option the reader set on a field in a column's menu, at a path every row's value shares;
 * `null` turns it off.
 */
export interface FieldChoice<
	O extends keyof FieldOptions = keyof FieldOptions
> {
	readonly path: Path;
	readonly option: O;
	readonly value: FieldOptions[O] | null;
}

/** Holds the lists a table was split along, as an `unnest` option names them: none takes the option off. */
export interface SplitChoice {
	readonly path: Path;
	readonly lists: readonly string[];
}

export interface DocumentText {
	readonly text: string;
	readonly format: TextFormat;
}

/** Reads a file beside the data: undefined when there's no folder or no such file. */
export type LocalFile = (path: string) => Promise<Blob | undefined>;

/**
 * Holds the reader's choice to load media from the web, which the host keeps. Loading one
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
	/**
	 * Holds which occurrence of the find's words in the value to bring into view and mark, for a find's
	 * step. Unset, the value itself is flashed.
	 */
	occurrence?: number;
}

/**
 * Words a value's schema errors as its tooltip, one per line; returns undefined where it breaks nothing. The
 * element it goes on takes `au-invalid` (hooks.css draws the flag).
 */
export function invalidTitle(
	s: RenderSettings,
	path: Path
): string | undefined {
	// A masked value isn't itself any more: what the schema says of it would only mislead.
	if (optionsAt(s, path)?.mask) return undefined;
	const errors = s.schemaErrors?.at.get(pathKey(path));
	return errors?.map(schemaErrorText).join('\n');
}

/**
 * Holds a mark beside a key, `text` shown on hover: `repeated` where the text writes the key more than
 * once in its object (class `au-repeated`), `note` for what a host points out about it, such as a
 * page's two titles (class `au-key-note`). hooks.css draws each.
 */
export interface KeyMark {
	text: string;
	kind: 'repeated' | 'note';
}

/** Finds the mark on the key at `path`; undefined where it has none. */
export const keyMarkAt = (s: RenderSettings, path: Path) =>
	s.keyMarks?.get(pathKey(path));

/** Names the class a key's mark gives its label or cell. */
export const keyMarkClass = (mark: KeyMark | undefined) =>
	mark && (mark.kind === 'repeated' ? 'au-repeated' : 'au-key-note');

/**
 * Words what an object's title says about it: its own schema errors, and the required fields it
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

/** Finds the forms the schema offers the value at `path` (`oneOf`), and which it takes; returns undefined where it offers no choice. */
export function variantAt(
	s: RenderSettings,
	path: Path
): VariantAt | undefined {
	if (optionsAt(s, path)?.mask) return undefined;
	return s.schemaVariants?.get(pathKey(path));
}

/** Lists the required fields the object at `path` leaves out, worded; returns undefined when none. */
export function missingTitle(
	s: RenderSettings,
	path: Path
): string | undefined {
	const missing = s.schemaErrors?.missing.get(pathKey(path));
	return missing && missingFieldsText(missing.keys);
}

/**
 * Lists a table's required columns that no shown column holds, with how many rows leave each out:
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
 * Tells whether `path` runs through `prefix`. Segments compare as text: a list index is a number in
 * one place and a string in another.
 */
export const pathStartsWith = (path: Path, prefix: Path) =>
	prefix.length <= path.length
	&& prefix.every((p, i) => String(p) === String(path[i]));

/** Tells whether two paths name the same place (see pathStartsWith). */
export const samePath = (a: Path, b: Path) =>
	a.length === b.length && pathStartsWith(a, b);

/** Gives a `data-path` value: the path as JSON when the page marks paths, else nothing. */
export const pathAttr = (s: RenderSettings, path: Path) =>
	s.markPaths ? stringify(path) : undefined;

/** Finds what of the path to reveal lies below `at`, when it runs through it. */
export function revealBelow(
	reveal: Reveal | undefined,
	at: Path
): Path | undefined {
	if (!reveal || !pathStartsWith(reveal.path, at)) return undefined;
	return reveal.path.slice(at.length);
}

export interface TableLayout {
	/** Holds columns added from the menu: nested fields, list joins and sums, time spans. */
	addedColumns: string[];
	/** Marks columns hidden (`true`) or shown from the menu, over the options and the rare-column rule. */
	hidden: [string, boolean][];
	pins: [string, PinSide | false][];
	/** Marks columns shown on a line under each row, or back in their column, from the menu. */
	details?: [string, boolean][];
	/** Holds column widths in px, dragged at the heading's edge. */
	widths?: [string, number | null][];
	/** Holds how many cards the reader set side by side. */
	cardsPerRow?: number;
	/** Holds the reader's formulas by column name, over the `compute` option's; `null` removes one of its. */
	compute?: [string, string | null][];
	/** Holds the order the reader dragged the columns into, by key (see inReaderOrder). */
	order?: string[];
}

/**
 * Builds a table's position with row numbers as `*`: every order's history is one table to the user,
 * so a column added to one shows in all of them.
 */
export const layoutKey = (path: Path, part = '') =>
	[...path.map((p) => (typeof p === 'number' ? '*' : p)), part].join('\u0000');

/** Is not reactive on purpose: tables read it once when made and write it when they change. */
export const newLayouts = () => new Map<string, TableLayout>();

const [getSettings, setSettings, hasSettings] = createContext<RenderSettings>();
export { setSettings };

/**
 * Gives `parent`'s settings with a document of its own for `$ref`s to resolve in (`root`, `ids`):
 * a markdown page's block of data, read as its file would be. The rest stays `parent`'s, read through.
 */
export function withOwnDocument(
	parent: RenderSettings,
	doc: () => { value: unknown; ids: Map<string, unknown> }
): RenderSettings {
	return Object.create(parent, {
		root: { get: () => doc().value },
		ids: { get: () => doc().ids }
	}) as RenderSettings;
}

/**
 * Gets a context's value, or `fallback()`'s when no component above set it, when it is unset, or
 * outside a component (where Svelte throws). Asks `has` first: `get` on a context nobody set throws
 * too, and the error's stack trace cost about a third of rendering a table's page when every cell did it.
 */
function contextOr<T>(
	get: () => T | undefined,
	has: () => boolean,
	fallback: () => T
): T {
	try {
		return (has() ? get() : undefined) ?? fallback();
	} catch {
		return fallback();
	}
}

const [getInTable, setInTable, hasInTable] = createContext<true>();
/** Marks what renders below as inside a table: an opened cell's nested tables. */
export const markInTable = () => setInTable(true);
/** Tells whether this renders inside another table's row, where the outer table does the scrolling. */
export const inTable = (): boolean =>
	contextOr(getInTable, hasInTable, () => false);

const [getOpenApi, setOpenApi, hasOpenApi] = createContext<() => boolean>();
/**
 * Marks what renders below as one document, OpenAPI or not (see isOpenApi): the page's, and
 * JSON in a string, which is a document of its own.
 */
export const markOpenApi = (is: () => boolean) => setOpenApi(is);
/** Tells whether this renders inside an OpenAPI document, whose descriptions are markdown. */
export const inOpenApi = (): (() => boolean) =>
	contextOr(getOpenApi, hasOpenApi, () => () => false);

type Markup = Record<string, Record<string, string>>;
const [getCellMarkup, setCellMarkup, hasCellMarkup] =
	createContext<() => Markup>();
/** Marks what renders below as a markdown table: its cells written with markup (see MarkdownBlock). */
export const markCellMarkup = (markup: () => Markup) => setCellMarkup(markup);
/** Finds the markdown a cell was written as, by its column and the text it shows; outside a markdown table, none. */
export function cellMarkup(): (
	key: string | undefined,
	value: unknown
) => string | undefined {
	const markup = contextOr<(() => Markup) | undefined>(
		getCellMarkup,
		hasCellMarkup,
		() => undefined
	);
	return markup
		? (key, value) =>
				key === undefined ? undefined : markup()[key]?.[String(value)]
		: () => undefined;
}

const [getCutAt, setCutAt, hasCutAt] = createContext<() => Path | undefined>();
/** Marks what renders below as JSON cut short: the path of the value the cut fell inside. */
export const markCutAt = (at: () => Path | undefined) => setCutAt(at);
/** Finds the path of the value a cut fell inside, in cut-short JSON rendering above; outside one, none. */
export const cutAt = (): (() => Path | undefined) =>
	contextOr(getCutAt, hasCutAt, () => () => undefined);

/** Tells whether an image is what its document is about, by the key, the object holding it and its path. */
export type ShownLarge = (
	key: string | undefined,
	parent: unknown,
	path: Path | undefined
) => boolean;
const [getShownLarge, setShownLarge, hasShownLarge] =
	createContext<ShownLarge>();
/**
 * Marks which images below are what the document is about (an opened image file's image),
 * for a plugin's object layout: shown fitted to the pane, not as a thumbnail.
 */
export const markShownLarge = (is: ShownLarge) => setShownLarge(is);
/** Tells whether an image is shown large (see markShownLarge); with no plugin marking any, none is. */
export const shownLarge = (): ShownLarge =>
	contextOr(getShownLarge, hasShownLarge, () => () => false);

/** Returns the settings, or defaults when a component renders outside the page (e.g. in tests). */
export const settings = (): RenderSettings =>
	contextOr(getSettings, hasSettings, () => ({
		auiOptions: {},
		format: {},
		root: undefined,
		ids: new Map(),
		layouts: newLayouts(),
		markPaths: false
	}));

/** Formats counts in the reader's chosen locale; call during component setup, like settings(). */
export function countFormatter(): (n: number) => string {
	const s = settings();
	return (n) => formatCount(n, s.format.locale);
}

/** Formats a heatmap's numbers, its axes' and its cells', to up to six decimals. */
export const gridNumberFormat = (locale: string | undefined) =>
	numberFormat(locale, { maximumFractionDigits: 6 });

/** Finds the option for `path`: the schema's, with the reader's own over it. */
export function optionsAt(
	s: Pick<RenderSettings, 'auiOptions' | 'schemaOptions'>,
	path: Path
): FieldOptions | undefined {
	return layered(
		resolveOptions(s.schemaOptions, path),
		resolveOptions(s.auiOptions, path)
	);
}

/**
 * Makes the lookup for what a pivot at `path` says of a key: the description its options give in one
 * column compared, under the key's segments. For core's `withNotes` and a group line's tooltip.
 */
export const keyNoteAt =
	(s: Pick<RenderSettings, 'auiOptions' | 'schemaOptions'>, path: Path) =>
	(column: string, segments: Path) =>
		optionsAt(s, [...path, column, ...segments])?.description;

/** Finds the document root's option, layered the same way. */
export const rootOptionsOf = (s: RenderSettings) =>
	layered(s.schemaOptions?.['$'], s.auiOptions['$']);
