import type { Extension, HtmlExtension } from 'micromark-util-types';
import { addMessages } from './i18n/index';
import { folderPrefix } from './infer/guards';
import type { Hint } from './infer/hints';
import type { Formatted, FormatOptions } from './infer/values';

/** Where a value sits, for a plugin deciding what it is. */
export interface ValueContext {
	/** The key's words, lowercased: `trackAudioUrl` → track, audio, url. */
	words: string[];
	/** The object holding the value. */
	parent: unknown;
	o: FormatOptions;
	hint: Hint | undefined;
}

/**
 * A kind of value a plugin recognises. What it returns may be a kind of its own, which the
 * viewer shows with the component the plugin gives for it, or a built-in one ('plain', 'number'…).
 */
export interface ValueKind {
	/** The kind's name: what a `format` hint asks for it by (with `hinted`), and its component's key. */
	kind: string;
	/** Claims a non-empty string, after markdown and images, before dates, durations and links. */
	string?(s: string, c: ValueContext): Formatted | undefined;
	/** Claims a finite number, after money, units, bitrates, counts and percentages. */
	number?(n: number, c: ValueContext): Formatted | undefined;
	/** The value under `"format": kind`; undefined shows it as guessed. */
	hinted?(value: unknown, c: ValueContext): Formatted | undefined;
	/** For the hints schema: what `"format": kind` does. */
	description?: string;
	/** Too big for a table's column: a glimpse in the cell, all of it in the row below. */
	opensBelow?: boolean;
}

/** Where a structure sits, for a plugin deciding whether to draw it. */
export interface StructureContext {
	key: string | undefined;
	/** The object or list holding it. */
	parent: unknown;
	hint: Hint | undefined;
}

/**
 * A way to draw a structure (a list, an object): a piano roll of notes, a playlist of rows.
 * What it recognises (its model) goes to the component the plugin gives under `name`.
 */
export interface StructureView<Model = unknown> {
	/** Its component's key, and what a `view` hint asks for it by (with `hinted`). */
	name: string;
	/** Recognised in data whose hints ask for no view. */
	detect?(value: unknown, c: StructureContext): Model | undefined;
	/** Under `"view": name`; undefined shows the structure as detected. */
	hinted?(value: unknown, c: StructureContext): Model | undefined;
	/** For the hints editor: what `"view": name` does. */
	description?: string;
	/** Drawn above the data, which stays below it, or in place of it. */
	placement: 'above' | 'instead';
}

/**
 * A kind of file the app opens. A text one opens as its text, unparsed, for the plugin's own
 * value kinds to recognise; one with `document` opens as what its bytes say about it.
 */
export interface FileType {
	/** Lowercase, with the dot: `.lrc`. */
	extensions: string[];
	/** What an open dialog offers them under: `text/plain`, `audio/*`. */
	mime: string;
	/**
	 * Read from its bytes, never as text (a 150 MB FLAC never passes through the editor): the
	 * document it opens as. It is never saved back. Naming the file itself in the document lets
	 * the viewer read it again (ViewerHost.localFile). With `reads`, a file larger than it asks
	 * for comes as its start, `end` holding its last bytes and its size.
	 */
	document?(
		name: string,
		bytes: Uint8Array,
		end?: { tail: Uint8Array; size: number }
	): Record<string, unknown> | Promise<Record<string, unknown>>;
	/**
	 * Read no more than these bytes from its start and its end: a video's headers sit at either,
	 * and the gigabytes between are the player's, streamed from the file.
	 */
	reads?: { head: number; tail: number };
	/**
	 * Whether a file's first bytes (SNIFF_BYTES of them) are this kind. On opening, the bytes
	 * decide: among the types a name claims (a `.webm` that's a song or a video), else among all
	 * that sniff (a `.mp3` that's a PNG). A folder's listing goes by the name alone.
	 */
	sniff?(head: Uint8Array): boolean;
	/** A file of the same name beside it (`song.lrc` by `song.mp3`), whose text joins its document. */
	companion?: {
		extension: string;
		join(doc: Record<string, unknown>, text: string): Record<string, unknown>;
	};
	/**
	 * Several of it opened together, and nothing else: a list in name order (a playlist). A
	 * folder holding two or more offers to open them so, with their companions.
	 */
	together?: {
		/** At the list's root. */
		hints: Hint;
		/** The folder's button, for screen readers: 'Play the songs in “{folder}”'. */
		label(folder: string): string;
		/** Its tooltip. */
		title(): string;
		/** What it makes, in a word, as a folder's mode beside Details and Tree: "Playlist". */
		name?(): string;
		/** Its icon, by a name the plugin's viewer half gives one for (ViewerPlugin.icons). */
		icon?: string;
	};
}

/** What a build adds to the app: kinds of value, ways to draw structures, kinds of file. */
export interface Plugin {
	/** Unique: installing a name twice keeps the first. */
	name: string;
	values?: ValueKind[];
	files?: FileType[];
	/**
	 * Its words, by language (`en`, `cs`…), each key starting with its name (`music.play`). English
	 * has every one; another language's missing ones show in English.
	 */
	messages?: Record<string, Record<string, string>>;
	// Each plugin's own model type: the viewer hands it back to the plugin's component unread.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	views?: StructureView<any>[];
	/** What it reads in markdown beyond CommonMark and GFM (`$x^2$`). */
	markdown?: MarkdownSyntax;
}

/**
 * Syntax a plugin adds to markdown, as micromark extensions. Its HTML goes through the viewer's
 * sanitizer like the rest; a viewer plugin draws what it marks (`ViewerPlugin.fences`).
 */
export interface MarkdownSyntax {
	syntax: () => Extension;
	html: () => HtmlExtension;
	/** Its tokens that render as one element each at the top of a text, as a paragraph does. */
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

export const valueKinds = (): ValueKind[] =>
	installed.flatMap((p) => p.values ?? []);

export const structureViews = (): StructureView[] =>
	installed.flatMap((p) => p.views ?? []);

export const fileTypes = (): FileType[] =>
	installed.flatMap((p) => p.files ?? []);

export const markdownSyntaxes = (): MarkdownSyntax[] =>
	installed.flatMap((p) => (p.markdown ? [p.markdown] : []));

/** The installed file type a file's name says it is. */
export function fileTypeOf(name: string): FileType | undefined {
	return fileTypesNamed(name)[0];
}

/** Every installed file type the name's extension claims, in install order. */
const fileTypesNamed = (name: string): FileType[] => {
	const lower = name.toLowerCase();
	return fileTypes().filter((f) => f.extensions.some((e) => lower.endsWith(e)));
};

/** What a file type's `sniff` is shown of a file: enough for any container's headers. */
export const SNIFF_BYTES = 64 * 1024;

/**
 * The file type a file's first bytes say it is, the name proposing: of the types it claims, the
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
	const other = fileTypes().find((t) => !named.includes(t) && t.sniff?.(head));
	if (other) return { type: other, misnamed: true };
	return { type: named[0], misnamed: false };
}

/**
 * The files right in `dir` ('' for the top) that open together, by type: two or more of a type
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

/** What the installed file types add to an open dialog's choices: extensions by MIME type. */
export function acceptedFiles(): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const f of fileTypes()) (out[f.mime] ??= []).push(...f.extensions);
	return out;
}

/**
 * The first installed view that draws the structure: the one its `view` hint names, or, with no
 * hint asking for a view, one that recognises it.
 */
export function structureViewOf(
	value: unknown,
	c: StructureContext
): { view: StructureView; model: unknown } | undefined {
	const asked = c.hint?.view;
	const asIs = !asked || asked === 'auto';
	for (const view of structureViews()) {
		if (!asIs && asked !== view.name) continue;
		const model = asIs ? view.detect?.(value, c) : view.hinted?.(value, c);
		if (model !== undefined) return { view, model };
	}
	return undefined;
}
