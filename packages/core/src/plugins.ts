import type { Extension, HtmlExtension } from 'micromark-util-types';
import { addMessages, type PluginMessages } from './i18n/messages';
import { bomEncoding } from './input/bom';
import { folderPrefix } from './infer/guards';
import type { FieldOptions, AuiOptions } from './infer/aui';
import { own } from './infer/record';
import type { Formatted, FormatOptions } from './infer/values';

/** Says where a value sits, for a plugin deciding what it is. */
export interface ValueContext {
	/** Holds the key's words, lowercased: `trackAudioUrl` → track, audio, url. */
	words: readonly string[];
	/** Points to the object holding the value. */
	parent: unknown;
	o: FormatOptions;
	fieldOptions: FieldOptions | undefined;
}

/**
 * Describes a kind of value a plugin recognizes. What it returns may be a kind of its own, which the
 * viewer shows with the component the plugin gives for it, or a built-in one ('plain', 'number'…).
 */
export interface ValueKind {
	/** Names the kind: what a `format` option asks for it by (with `fromOptions`), and its component's key. */
	kind: string;
	/** Claims a non-empty string, after markdown and images, before dates, durations and links. */
	string?(s: string, c: ValueContext): Formatted | undefined;
	/** Claims a finite number, after money, units, bitrates, counts and percentages. */
	number?(n: number, c: ValueContext): Formatted | undefined;
	/** Names the kind in the reader's language, where a column's menu offers it as a format. */
	label?(): string;
	/** Formats the value under `"format": kind`; undefined shows it as guessed. */
	fromOptions?(value: unknown, c: ValueContext): Formatted | undefined;
	/** Says, for the options schema, what `"format": kind` does. */
	description?: string;
	/** Marks a value too big for a table's column: a glimpse in the cell, all of it in the row below. */
	opensBelow?: boolean;
}

/** Says where a structure sits, for a plugin deciding whether to draw it. */
export interface PluginViewContext {
	key: string | undefined;
	/** Points to the object or list holding it. */
	parent: unknown;
	fieldOptions: FieldOptions | undefined;
}

/**
 * Describes a way to draw a structure (a list, an object): a piano roll of notes, a playlist of rows.
 * What it recognizes (its model) goes to the component the plugin gives under `name`.
 */
export interface PluginView<Model = unknown> {
	/** Names its component's key, and what a `view` option asks for it by (with `fromOptions`). */
	name: string;
	/** Recognizes a structure in data whose options ask for no view. */
	detect?(value: unknown, c: PluginViewContext): Model | undefined;
	/** Recognizes a structure under `"view": name`; undefined shows the structure as detected. */
	fromOptions?(value: unknown, c: PluginViewContext): Model | undefined;
	/** Says, for the options editor, what `"view": name` does. */
	description?: string;
	/** Says whether it is drawn above the data, which stays below it, or in place of it. */
	placement: 'above' | 'instead';
}

/** Holds what the file system says of an opened file, beside its bytes. */
export interface FileFacts {
	/** Says when it last changed, in ms since 1970; unset where the host doesn't know. */
	modified?: number;
	/**
	 * Asks for every item, however big the file: the reader chose Read all, or the host has no
	 * page to show a part on (the command line). Unset, a type may read only the start (inPart).
	 */
	whole?: boolean;
}

/**
 * Describes a kind of file the app opens. A text one opens as its text, unparsed, for the plugin's own
 * value kinds to recognize; one with `document` opens as what its bytes say about it.
 */
export interface FileType {
	/** Lists the extensions, lowercase, with the dot: `.lrc`. */
	extensions: string[];
	/** Holds what an open dialog offers them under: `text/plain`, `audio/*`. */
	mime: string;
	/**
	 * Reads from its bytes, never as text (a 150 MB FLAC never passes through the editor), and
	 * returns the document it opens as. It is never saved back. Naming the file itself in the document lets
	 * the viewer read it again (ViewerHost.localFile). With `reads`, a file larger than it asks
	 * for comes as its start, `end` holding its last bytes and its size. `file` says when the file
	 * last changed, in ms, where the host knows (FileFacts).
	 */
	document?(
		name: string,
		bytes: Uint8Array,
		end?: { tail: Uint8Array; size: number },
		file?: FileFacts
	): OpenedDocument | Promise<OpenedDocument>;
	/**
	 * Reads no more than these bytes from its start and its end: a video's headers sit at either,
	 * and the gigabytes between are the player's, streamed from the file.
	 */
	reads?: { head: number; tail: number };
	/**
	 * Tells whether a file's first bytes (SNIFF_BYTES of them) are this kind. On opening, the bytes
	 * decide: among the types a name claims (a `.webm` that's a song or a video), else among all
	 * that sniff (a `.mp3` that's a PNG). A folder's listing goes by the name alone.
	 */
	sniff?(head: Uint8Array): boolean;
	/** Describes a file of the same name beside it (`song.lrc` by `song.mp3`), whose text joins its document. */
	companion?: {
		extension: string;
		join(doc: Record<string, unknown>, text: string): Record<string, unknown>;
	};
	/**
	 * Opens several of it together, and nothing else: a list in name order (a playlist). A
	 * folder holding two or more offers to open them so, with their companions.
	 */
	together?: {
		/** Holds the options at the list's root. */
		rootOptions: FieldOptions;
		/** Gives the folder's button, for screen readers: 'Play the songs in “{folder}”'. */
		label(folder: string): string;
		/** Gives its tooltip. */
		title(): string;
		/** Names what it makes, in a word, as a folder's mode beside Tree, Flat and the icons: "Playlist". */
		name?(): string;
		/** Names its icon, by a name the plugin's viewer half gives one for (ViewerPlugin.icons). */
		icon?: string;
	};
	/**
	 * Adds columns to a folder's table for files of this kind (an image's dimensions, a song's
	 * length), hidden until the reader shows one: only then are the files read, those on show.
	 */
	columns?: FileColumns;
	/**
	 * Shows a file of this kind in place when a markdown file embeds it (`[Trips](trips.parquet
	 * "embed")`), its document read as opening it reads it. Set for a table's data, not for media,
	 * which markdown shows its own way (`![]()`).
	 */
	embeds?: true;
	/**
	 * Limits the size of an embedded file of this kind, in bytes, where its reader costs more per byte
	 * than text (a workbook is zipped XML, read whole on the page's thread). Unset, EMBED_MAX_BYTES.
	 */
	embedMaxBytes?: number;
}

const WITH_OPTIONS = Symbol('document with options');

/**
 * Says a document holds only the first items of its file: `shown` of `total`. A host offers to
 * read the rest (FileFacts.whole).
 */
export interface DocumentPart {
	shown: number;
	total: number;
}

/** Names a sheet of a workbook the document doesn't show, and what is on it instead of a table. */
export interface LeftOutSheet {
	name: string;
	kind: 'chart' | 'charts' | 'pictures' | 'text' | 'pivot' | 'noTable';
}

/** Says what of a workbook the document doesn't show, and what its sender hid, which it does. */
export interface NotShown {
	/** Lists the sheets left out whole. */
	sheets: LeftOutSheet[];
	/** Counts what lies on the sheets that are shown. */
	charts?: number;
	pictures?: number;
	textBoxes?: number;
	comments?: number;
	hidden?: { sheets?: number; columns?: number; rows?: number };
	/** Counts the formulas saved without a result, which show in its place. */
	formulas?: number;
}

/** Holds what FileType.document returns beside the document: its file's options, whether it's a part, and what it leaves out. */
interface OpenedFacts {
	auiOptions?: AuiOptions;
	part?: DocumentPart;
	leftOut?: NotShown;
}

/** Holds a document read from a file's bytes, with what its file states (withOptions, inPart). */
export interface DocumentWithOptions {
	readonly [WITH_OPTIONS]: OpenedFacts & { document: Record<string, unknown> };
}

/** Holds what FileType.document returns: the document, or the document with its file's facts. */
export type OpenedDocument = Record<string, unknown> | DocumentWithOptions;

/**
 * Gives a document the options its file states about it: a workbook's number formats. They sit under
 * the reader's own options and the schema's, which win; they're never written to the aui file.
 */
export const withOptions = (
	opened: OpenedDocument,
	auiOptions: AuiOptions
): DocumentWithOptions => {
	const parts = openedParts(opened);
	return { [WITH_OPTIONS]: { ...parts, auiOptions } };
};

/** Marks a document as holding only the first items of its file (DocumentPart). */
export const inPart = (
	opened: OpenedDocument,
	part: DocumentPart
): DocumentWithOptions => {
	const parts = openedParts(opened);
	return { [WITH_OPTIONS]: { ...parts, part } };
};

/** Says what of a workbook a document leaves out, which every host then tells; undefined leaves it as it is. */
export const leavingOut = (
	opened: OpenedDocument,
	leftOut: NotShown | undefined
): OpenedDocument =>
	leftOut ? { [WITH_OPTIONS]: { ...openedParts(opened), leftOut } } : opened;

/** Splits what FileType.document returned into the document and the facts that came with it. */
export function openedParts(
	opened: OpenedDocument
): OpenedFacts & { document: Record<string, unknown> } {
	return WITH_OPTIONS in opened ? opened[WITH_OPTIONS] : { document: opened };
}

/** Describes columns a kind of file adds to a folder's table, and how they're read from the file. */
export interface FileColumns {
	/** Lists them, in order; a key shared with another kind of file is one column (`width`). */
	columns: FileColumn[];
	/**
	 * Reads their values from the file, by key, from as few of its bytes as tell them (`file.slice`):
	 * a folder of songs mustn't be read whole for their lengths.
	 */
	read(file: Blob): Promise<Record<string, unknown>>;
}

export interface FileColumn {
	/** Names the field the column shows, apart from a folder table's own (path, type, size…). */
	key: string;
	/** Gives its heading, in the reader's language. */
	label(): string;
	/** Holds how its values show: `{ "format": "duration", "sourceUnit": "s" }`. */
	fieldOptions?: FieldOptions;
}

/** Describes what a build adds to the app: kinds of value, ways to draw structures, kinds of file. */
export interface Plugin {
	/** Names the plugin, which is unique: installing a name twice keeps the first. */
	name: string;
	values?: ValueKind[];
	files?: FileType[];
	/**
	 * Holds its words, by language (`en`, `cs`…), each key starting with its name (`music.play`). English
	 * has every one and is given whole; another language comes as a loader, run when the UI first
	 * needs it, and its missing ones show in English.
	 */
	messages?: PluginMessages;
	// Each plugin's own model type: the viewer hands it back to the plugin's component unread.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	views?: PluginView<any>[];
	/** Adds what it reads in markdown beyond CommonMark and GFM (`$x^2$`). */
	markdown?: MarkdownSyntax;
	/**
	 * Lists the files a fenced block is drawn from, by the language its fence names: the songs a `music` block
	 * lists. An export carries them; one a plugin reads and doesn't name here stays behind.
	 */
	fenceFiles?: Record<string, (code: string) => string[]>;
}

/**
 * Holds the syntax a plugin adds to markdown, as micromark extensions. Its HTML goes through the viewer's
 * sanitizer like the rest; a viewer plugin draws what it marks (`ViewerPlugin.fences`).
 */
export interface MarkdownSyntax {
	syntax: () => Extension;
	html: () => HtmlExtension;
	/** Lists its tokens that render as one element each at the top of a text, as a paragraph does. */
	blocks?: string[];
}

const installed: Plugin[] = [];

/** Turns plugins on for everything on the page; a host calls it once, before showing anything. */
export function install(...plugins: Plugin[]) {
	for (const p of plugins) {
		if (installed.some((q) => q.name === p.name)) continue;
		if (p.messages) addMessages(p.name, p.messages);
		installed.push(p);
	}
}

/** Turns a plugin off again: for specs that check the app without it. */
export function uninstall(name: string) {
	const i = installed.findIndex((p) => p.name === name);
	if (i >= 0) installed.splice(i, 1);
}

export const plugins = (): readonly Plugin[] => installed;

/**
 * Tells whether an installed plugin draws a fenced block in `lang` (a viewer plugin's `fences`, which
 * core doesn't type) rather than showing its code.
 */
export const drawsFence = (lang: string) =>
	installed.some((p) => {
		const fences = (p as { fences?: object }).fences;
		return !!fences && Object.hasOwn(fences, lang);
	});

/** Lists the files installed plugins draw a fenced block in `lang` from (Plugin.fenceFiles). */
export const fenceFiles = (lang: string, code: string): string[] =>
	installed.flatMap((p) => own(p.fenceFiles ?? {}, lang)?.(code) ?? []);

export const valueKinds = (): ValueKind[] =>
	installed.flatMap((p) => p.values ?? []);

export const pluginViews = (): PluginView[] =>
	installed.flatMap((p) => p.views ?? []);

export const fileTypes = (): FileType[] =>
	installed.flatMap((p) => p.files ?? []);

/** Lists the columns installed kinds of file add to a folder's table, each key once. */
export function fileColumns(): FileColumn[] {
	const out = new Map<string, FileColumn>();
	for (const t of fileTypes())
		for (const c of t.columns?.columns ?? [])
			if (!out.has(c.key)) out.set(c.key, c);
	return [...out.values()];
}

export const markdownSyntaxes = (): MarkdownSyntax[] =>
	installed.flatMap((p) => (p.markdown ? [p.markdown] : []));

/** Finds the installed file type a file's name says it is. */
export function fileTypeOf(name: string): FileType | undefined {
	return fileTypesNamed(name)[0];
}

/** Lists every installed file type the name's extension claims, in install order. */
const fileTypesNamed = (name: string): FileType[] => {
	const lower = name.toLowerCase();
	return fileTypes().filter((f) => f.extensions.some((e) => lower.endsWith(e)));
};

/** Sets how much of a file a file type's `sniff` is shown: enough for any container's headers. */
export const SNIFF_BYTES = 64 * 1024;

/**
 * Finds the file type a file's first bytes say it is, the name proposing: of the types it claims, the
 * first whose sniff agrees (or that doesn't sniff); else another type whose sniff agrees, the
 * name being wrong; else the name's first. `misnamed`: the bytes overrode the name.
 */
export function fileTypeOfBytes(
	name: string,
	head: Uint8Array
): { type?: FileType; misnamed: boolean } {
	const named = fileTypesNamed(name);
	const agrees = named.find((t) => !t.sniff || t.sniff(head));
	if (agrees) return { type: agrees, misnamed: false };
	// A byte-order mark says it is text, whatever else its first bytes might be: UTF-16's reads as
	// an MPEG audio frame's header.
	const other = bomEncoding(head)
		? undefined
		: fileTypes().find((t) => !named.includes(t) && t.sniff?.(head));
	if (other) return { type: other, misnamed: true };
	return { type: named[0], misnamed: false };
}

/**
 * Lists the files right in `dir` ('' for the top) that open together, by type: two or more of a type
 * with `together`, and the companions beside them.
 */
export function togetherIn<F extends { path: string }>(
	files: F[],
	dir: string
): { type: FileType; files: F[] }[] {
	const inDir = files.filter(
		(f) => folderPrefix(f.path) === (dir ? `${dir}/` : '')
	);
	const out: { type: FileType; files: F[] }[] = [];
	for (const type of fileTypes()) {
		if (!type.together) continue;
		const of = inDir.filter((f) => fileTypeOf(f.path) === type);
		if (of.length < 2) continue;
		const companion = type.companion?.extension;
		const beside = companion
			? inDir.filter((f) => f.path.toLowerCase().endsWith(companion))
			: [];
		out.push({ type, files: [...of, ...beside] });
	}
	return out;
}

/** Lists what the installed file types add to an open dialog's choices: extensions by MIME type. */
export function acceptedFiles(): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const f of fileTypes()) (out[f.mime] ??= []).push(...f.extensions);
	return out;
}

/**
 * Finds the installed views that draw the structure, in the order they were installed: the one its
 * `view` option names, or, with no option asking for a view, each that recognizes it. `viewsOf` puts them
 * among the viewer's own.
 */
export function pluginViewsOf(
	value: unknown,
	c: PluginViewContext
): { view: PluginView; model: unknown }[] {
	const asked = c.fieldOptions?.view;
	const asIs = !asked || asked === 'auto';
	const out: { view: PluginView; model: unknown }[] = [];
	for (const view of pluginViews()) {
		if (!asIs && asked !== view.name) continue;
		const model = asIs ? view.detect?.(value, c) : view.fromOptions?.(value, c);
		if (model !== undefined) out.push({ view, model });
	}
	return out;
}
