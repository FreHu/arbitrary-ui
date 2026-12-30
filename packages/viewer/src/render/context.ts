import type { OwnKeys } from '@arbitrary-ui/core/infer/column-names';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { TablePart } from '@arbitrary-ui/core/infer/table-parts';
import { createContext, type Snippet } from 'svelte';
import type { SvelteMap } from 'svelte/reactivity';
import type { RulesFrom } from '@arbitrary-ui/core/input/open-together';
import type { ViewChoices } from '../document/view-choices.svelte';
import type { CellChoices } from '../document/cell-choices';
import type { HiddenIn } from './hidden-fields';
import {
	layered,
	resolveOptions,
	type FieldOptions,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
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

import type { Pager } from '@arbitrary-ui/core/infer/aui';
import type { WebSites } from '@arbitrary-ui/core/infer/web-sites';
import type { EmbeddedFiles } from './find/embedded-files.svelte';
import type { HiddenMatches } from './find/hidden-matches.svelte';

export { PAGERS, type Pager } from '@arbitrary-ui/core/infer/aui';

/** Holds how the reader wants tables paged: how many rows a page starts with, and where the controls sit. */
export interface Paging {
	/** Holds the rows per page for a table whose options don't say; unset, the table's own default. */
	readonly pageSize?: number;
	readonly controls: Pager;
}

/** Names the aui files a comparison's rules come from (openTogether). */
export type { RulesFrom };

/**
 * Tells what of the document could be changed, while Edit is off: for a view to say where that is, and only
 * where turning it on would help. It has nothing to write with.
 */
export type EditableParts = Pick<ValueEditing, 'refused' | 'prose'>;

/** Describes how a view edits a value of the document in place, while Edit is on. */
export interface ValueEditing {
	/** Says editing is still on: what holds this past its end writes nothing. */
	readonly on: boolean;
	/**
	 * Gives the value at `path` (as the page shows it) as written in the text, for a field to start
	 * from; empty for a value the text leaves out. Undefined where it can't be changed.
	 */
	written(path: Path): string | undefined;
	/**
	 * Says why the value at `path`, which the page shows as `shown`, can't be changed: this format isn't
	 * written, or the text holds no such value there by itself. Undefined where it can.
	 */
	refused(path: Path, shown: unknown): string | undefined;
	/** Writes `to` there; resolves to what went wrong, said under the field, or undefined once done. */
	write(path: Path, to: string): Promise<string | undefined>;
	/**
	 * Lists the columns of the table at `table` as the text names them, where its rows and columns can
	 * be changed (a CSV's, a markdown table's). Undefined for any other table.
	 */
	table(table: Path): string[] | undefined;
	/**
	 * Names the field whose value an item added to the table at `table` starts with: a table with columns to change
	 * (`table`), or a JSON file's list of objects. Undefined where no item can be added.
	 */
	newItemField(table: Path): string | undefined;
	/**
	 * Tells whether the item at `item` can be deleted from the text, or why it can't be. Undefined where what is
	 * there is no item of a table or of a list of objects.
	 */
	item(item: Path): { refused?: string } | undefined;
	/** Adds an item that holds `value` in `field`, as the table's last. Resolves as `write` does, and so do the rest. */
	addItem(
		table: Path,
		field: string,
		value: string
	): Promise<string | undefined>;
	/** Deletes the item at `item`: the table's path, then the item's place in it. */
	deleteItem(item: Path): Promise<string | undefined>;
	/** Adds an empty column named `name` after column `after`. */
	addColumn(
		table: Path,
		name: string,
		after: string
	): Promise<string | undefined>;
	deleteColumn(table: Path, column: string): Promise<string | undefined>;
	/** Renames a column: its heading in the text. Options that name it by its old name no longer reach it. */
	renameColumn(
		table: Path,
		column: string,
		to: string
	): Promise<string | undefined>;
	/**
	 * Names a markdown file's fenced block of data at `block` (`['blocks', 3, 'value']`): its fence's
	 * name (` ```csv #sales `), which options reach it by; empty takes the name off.
	 */
	nameBlock(block: Path, name: string): Promise<string | undefined>;
	/**
	 * Gives a markdown file's element of text at `part` (`['blocks', 0, 'text', 2]`: a paragraph, a
	 * heading, a list), or a list's item (`['blocks', 0, 'text', 2, 1]`), as written, its markdown.
	 * Undefined where it can't be changed.
	 */
	prose(part: Path): string | undefined;
	/** Writes the markdown `to` in place of that element; resolves as `write` does. */
	writeProse(part: Path, to: string): Promise<string | undefined>;
	/**
	 * Puts the markdown `to` down as new elements after `after`: an element of text
	 * (`['blocks', 0, 'text', 2]`), a block (`['blocks', 3, 'value']`), or the start of an empty file
	 * (`[]`). Resolves as `write` does.
	 */
	insertProse(after: Path, to: string): Promise<string | undefined>;
	/**
	 * Holds the table writing markdown just put down (`['blocks', 3, 'rows']`): its first cell opens
	 * once it shows, then `landed` clears it.
	 */
	readonly landing: Path | undefined;
	landed(): void;
	/** Ticks the `n`th task's box in that element, or clears it; resolves as `write` does. */
	toggleTask(part: Path, n: number): Promise<string | undefined>;
	/**
	 * Gives the editing of the document as it is now, for a field or a menu that writes later: its paths
	 * mean the text of now, whatever shows by then. What it writes goes where that place went in the text
	 * since; where that isn't certain, nothing is written, and it says the text changed.
	 */
	started(): ValueEditing;
	/**
	 * Tells where the page shows what `path` named when this editing started: a value, an element of
	 * text, a table. Undefined where it can't be told: it changed too, or was removed.
	 */
	now(path: Path): Path | undefined;
	/**
	 * Gives the values of the column the one at `path` is in that `fits`, each with how the text writes it, read as it
	 * is asked for.
	 * What a cell can't tell by itself its column does: which way round its dates are, how an empty one is written.
	 */
	columnSamples(
		path: Path,
		fits: (value: unknown) => boolean
	): Iterable<{ value: unknown; written: string }>;
	/** Tells whether `to` written there turns a number into text, which what reads the file may not take. */
	turnsToText(path: Path, to: string): boolean;
	/** Says what is typed goes into the text as the reader pauses (`typed`), as the host's document is the reader's draft. */
	readonly asTyped: boolean;
	/**
	 * Makes a change with `make` that holds what is typed so far: it takes the place of the last one made so by this
	 * editing, and so does the change that closes the field, made without this.
	 */
	typed(make: () => Promise<string | undefined>): Promise<string | undefined>;
	/** Takes back what `typed` put into the text, as if nothing had been typed; `open`, the field stays open. */
	takeBack(open?: boolean): Promise<void>;
	/** Has what `typed` put into the text stay, whatever this editing makes of it next. */
	keep(): Promise<void>;
	/** Says the reader's own last change isn't on the page yet. */
	readonly behind: boolean;
	/** Finds the element of markdown on the page that holds the place `offset` characters into the text this editing wrote. */
	proseWritten(offset: number): { at: Path; offset: number } | undefined;
	/** Says a field is open on the document, whose text may not be written yet. */
	readonly typing: boolean;
	/**
	 * Notes a field as open until the function returned is called. `finish` writes what is typed in it and
	 * closes it; it resolves to whether it did: refused, the field stays open and says why.
	 */
	opened(finish: () => Promise<boolean>): () => void;
	/** Writes what is typed in the open field and closes it; resolves to whether nothing is left open. */
	finish(): Promise<boolean>;
}

export interface RenderSettings {
	readonly auiOptions: AuiOptions;
	/** Holds where a comparison's rules come from: they hide differences, so the comparison says so. */
	readonly rulesFrom?: RulesFrom;
	/** Lists the options the document's own aui file sets: what one names that isn't here is said. Unset where nobody can fix it. */
	readonly ownKeys?: OwnKeys;
	readonly format: FormatOptions;
	/** Names the document, for the table or the tiles it shows as (viewLabel). */
	readonly name?: string;
	/** Holds the whole document, for `$ref` pointers to resolve against. */
	readonly root: unknown;
	/** Holds the values of the file an embed shows, in the embed: `root` is the document's around it. */
	readonly embeddedData?: unknown;
	/** Maps .NET `$id` to object (see normalizeRefs); empty for other documents. */
	readonly ids: Map<string, unknown>;
	/** Holds the options as the files write them, before the reader's choices (`auiOptions` shows those). */
	readonly fileOptions?: AuiOptions;
	/** Holds a path to bring into view: sections open, tables page to its row, lists show it. */
	readonly reveal?: Reveal;
	/** Holds the tables whose filter or search hides rows at the moment, for a find to mark its matches in them. */
	readonly hiding?: HiddenMatches;
	/** Holds the files a markdown document's embeds show at the moment, for a find to search them with it. */
	readonly embedded?: EmbeddedFiles;
	/** Holds what the document's JSON Schema says (see schemaOptions), under the reader's options. */
	readonly schemaOptions?: AuiOptions;
	/** Holds where the document breaks its JSON Schema, by pathKey; unset until checked, or without a schema. */
	readonly schemaErrors?: SchemaErrors;
	/** Holds the marks beside keys, by their pathKey: that one is written more than once in the text, or a host's note. */
	readonly keyMarks?: ReadonlyMap<string, KeyMark>;
	/** Holds the values under a `oneOf`, with the branches they match, by pathKey; unset like schemaErrors. */
	readonly schemaVariants?: SchemaVariants;
	/** Values carry their path (`data-path`), for a host that maps them to its text and back. */
	readonly markPaths: boolean;
	/** Marks a document read as a log: no column starts hidden for being rare (see hiddenAtStart). */
	readonly log?: boolean;
	/**
	 * Lists where a CSV's tables are (Parsed.tables): several show as tabs, each opens as a table, and
	 * the file's own totals show as its footer.
	 */
	readonly tables?: readonly TablePart[];
	/** Reads a file in the data's opened folder by its path from the data (see ViewerHost.localFile). */
	readonly localFile?: LocalFile;
	/** Lists the files beside the data a markdown file can show in place (see ViewerHost.filesBeside). */
	readonly filesBeside?: FilesBeside;
	/** Tells whether media load from the web unasked (see WebMedia); unset, each asks. */
	readonly webMedia?: WebMedia;
	/** Holds how the reader wants tables paged (see Paging); unset, each starts with its own default and both controls. */
	readonly paging?: Paging;
	/**
	 * Holds the host's own layout buttons for the document's top table, shown in its toolbar in
	 * place of Table, Cards and Code (the web app's folder: tree, flat, icon sizes). Unset, those.
	 */
	readonly tableTools?: Snippet;
	/**
	 * Offers a table's tools for reading data: formulas, Summarize columns, Show as code. False for a
	 * host's own listing (the web app's folder), whose rows are files to open, not data to sum up.
	 */
	readonly dataTools?: boolean;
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
	 * Holds the text the shown document was read from, while it shows the text's values unchanged
	 * (nothing masked or selected): what `view: "code"` shows of a value.
	 */
	readonly text?: DocumentText;
	/** Reads the text again for how its numbers are spelled (`16.90`), for what writes the values shown out as text. */
	readonly spellNumbers?: () => void;
	/**
	 * Edits a value in place (ValueEditing), where the page shows the text's values, some masked. There only while
	 * Edit is on: whatever changes the document goes through it, so with it off there is nothing to write with.
	 */
	readonly edit?: ValueEditing;
	/** Tells what of the document can be changed here, Edit on or off; unset where the host can't write it. */
	readonly canEdit?: EditableParts;
	/** Tells whether masks cover any value of the document: a search says that it sees only their masks. */
	readonly masks?: boolean;
	/** Tells whether a mask hides the value at a path, or part of it: it can't be changed. Unset, none does. */
	readonly maskedAt?: (path: Path) => boolean;
	/**
	 * Holds what the reader chose in the view (see ViewChoices): `auiOptions` already shows them, so a
	 * view reads its options there and sets a choice here. Unset, nothing offers a choice that needs it
	 * (Show as code, Split into rows).
	 */
	readonly choices?: ViewChoices;
	/**
	 * Holds what the reader can choose of how the text's cells are read (cellChoices): its first line as
	 * the header, a cell split into a list. Unset where the host doesn't read the text by the choices.
	 */
	readonly cells?: CellChoices;
	/** Tells whether the host can write the choices into the aui file (Save view): the field menus are offered only then. */
	readonly savesView?: boolean;
	/** Holds the mode picked above a value shown as code or as tiles (cards or not), by pathKey: its table opens in it once. */
	readonly codeCards?: SvelteMap<string, boolean>;
	/**
	 * Opens the menu of a field that is no column (an object's), right-clicked at `at`: its settings for
	 * every item of the list it is in. Unset where nothing can save them.
	 */
	readonly fieldMenu?: (
		path: Path,
		about: FieldMenuAbout,
		at: { x: number; y: number }
	) => void;
	/**
	 * Shows only the value at a path of the document (Show only this: the select option, as a choice
	 * of the view). Unset where it can't: a markdown file, a list of several matches.
	 */
	readonly showOnly?: (path: Path) => void;
	/** Reads a value as written in the file, before any mask, by its path; undefined where that can't be told. */
	readonly unmasked?: (path: Path) => unknown;
	/** Holds the host's commands on a table's or tiles' row: first in its menu, on their keys, on its link (see row-commands.ts). */
	readonly rowCommands?: RowCommands;
	/** Holds the host's commands on several rows picked at once, in the selection bar and on their keys. */
	readonly pickedCommands?: PickedCommands;
	/** Holds the host's commands on a group line of a table shown as a tree, first in its menu. */
	readonly groupCommands?: GroupCommands;
}

/** Says what a field's menu is opened on, beside its path. */
export interface FieldMenuAbout {
	/** Says the field's name shows beside its value, so it can be turned off (`labelHidden`): not a section's. */
	beside?: boolean;
	/** Marks the menu of an object itself, right-clicked beside its fields: it only brings hidden ones back. */
	object?: boolean;
	/** Lists the hidden fields the menu offers to show again: the object's the field holds, then those beside the field. */
	hidden: readonly HiddenIn[];
}

export interface DocumentText {
	readonly text: string;
	readonly format: TextFormat;
}

/** Reads a file beside the data: undefined when there's no folder or no such file. */
export type LocalFile = (path: string) => Promise<Blob | undefined>;

/** Lists the files at and below the data's folder the viewer reads, by their paths from it (core's filesBelow). */
export type FilesBeside = () => Promise<string[]>;

/**
 * Holds the reader's choice to load media from the web, which the host keeps. Loading one
 * tells its site the reader's IP address and that the file was opened, so it's off until the
 * reader turns it on. Never part of a document: an exported page asks its own reader.
 */
export interface WebMedia {
	/** Lists the sites images show and sounds play from without asking (WebSites); `*` is every site. */
	readonly sites: WebSites;
	/**
	 * Keeps entries in the list: the question's "Always from …". Unset where the host keeps nothing,
	 * or asks in its own window (`ask`).
	 */
	allow?(entries: string[]): void;
	/**
	 * Asks the reader in the host's own window rather than the page, and keeps what they allow there:
	 * VS Code's, so nothing in the preview can widen the list. With `onPage`, the reader asked about the
	 * site's images waiting on the page, that many, and "once" means those. Resolves true to load.
	 */
	ask?(url: string, onPage?: number): Promise<boolean>;
	/** Says the host's frame loads nothing from the web, whatever the reader answers (Orca's): nothing is offered. */
	readonly blocked?: boolean;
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
 * Holds a mark beside a key, `text` shown on hover: `repeated` where the key is written more than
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

/** Lists a CSV's tables right under `path` (RenderSettings.tables), when there are two or more: tabs. */
export function tablesUnder(
	s: RenderSettings,
	path: Path
): readonly TablePart[] | undefined {
	const under = (s.tables ?? []).filter(
		(p) => p.at.length === path.length + 1 && pathStartsWith(p.at, path)
	);
	return under.length >= 2 ? under : undefined;
}

/** Finds the CSV table whose rows are at `path` (RenderSettings.tables). */
export const tableOfRows = (s: RenderSettings, path: Path) =>
	s.tables?.find((p) => p.rows && samePath(p.rows, path));

/** Tells whether `path` holds a CSV table's totals, which its footer shows (RenderSettings.tables). */
export const isTableTotals = (s: RenderSettings, path: Path) =>
	!!s.tables?.some((p) => p.totals && samePath(p.totals, path));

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

const [getTableScope, setTableScope, hasTableScope] = createContext<string>();
/**
 * Marks what renders below as inside a table whose choices are kept apart (a group's items, a pivot's
 * cells): a table opened in one of its cells isn't the document's to write either.
 */
export const markTableScope = (scope: string) => setTableScope(scope);
/** Names the scope of the table this renders inside, where its choices are kept apart (see ViewChoices). */
export const tableScope = (): string | undefined =>
	contextOr<string | undefined>(getTableScope, hasTableScope, () => undefined);

/**
 * Says why values below aren't changed one by one in the text: `why`, for a click to say, where the text doesn't
 * hold them by themselves (JSON inside a string, a file a markdown one embeds); `compared`, they are laid side by
 * side, by a path that isn't theirs; `whole`, a click opens what holds them as written (a markdown file's front
 * matter).
 */
export type NotInPlace = { why: () => string } | 'compared' | 'whole';
/** Tells whether a click on values there has something to do: to open a field, or to say why it can't. */
export const answersClicks = (at: NotInPlace | undefined) =>
	typeof at !== 'string';
const [getNotInPlace, setNotInPlace, hasNotInPlace] =
	createContext<NotInPlace>();
export const markNotInPlace = (why: NotInPlace) => setNotInPlace(why);
/** Tells whether what renders here has no place of its own in the text (see NotInPlace). */
export const notInPlace = (): NotInPlace | undefined =>
	contextOr<NotInPlace | undefined>(
		getNotInPlace,
		hasNotInPlace,
		() => undefined
	);

const [getOpenApi, setOpenApi, hasOpenApi] = createContext<() => boolean>();
/**
 * Marks what renders below as one document, OpenAPI or not (see isOpenApi): the page's, and
 * JSON in a string, which is a document of its own.
 */
export const markOpenApi = (is: () => boolean) => setOpenApi(is);
/** Tells whether this renders inside an OpenAPI document, whose descriptions are markdown. */
export const inOpenApi = (): (() => boolean) =>
	contextOr(getOpenApi, hasOpenApi, () => () => false);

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
export const rootOptionsOf = (
	s: Pick<RenderSettings, 'auiOptions' | 'schemaOptions'>
) => layered(s.schemaOptions?.['$'], s.auiOptions['$']);
