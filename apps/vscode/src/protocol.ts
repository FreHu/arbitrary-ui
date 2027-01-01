// Describes what the extension host and the preview webview say to each other.
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { TogetherFile } from '@arbitrary-ui/core/input/open-together';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import type { RenamedLine } from '@arbitrary-ui/core/infer/waiting-renames';
import type { FileProblem } from '@arbitrary-ui/core/input/sidecar-options';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { SchemaLoad } from '@arbitrary-ui/core/input/schema-note';
import type { LinkPlace } from '@arbitrary-ui/core/input/follow-link';
import type { LinePlace } from '@arbitrary-ui/core/infer/text-shift';
import type { Saved } from '@arbitrary-ui/viewer/render/download';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';

/**
 * Describes what a preview shows, as kept in the webview's state (setState): VS Code hands it back to the
 * extension after a restart, to show the same again.
 */
export type PanelState =
	| { kind: 'follow'; uri: string }
	| { kind: 'compare'; uris: string[]; title: string; inOrder?: boolean };

/** Tells whether a value is a state VS Code hands back, from whichever version of the extension saved it. */
export function isPanelState(v: unknown): v is PanelState {
	if (typeof v !== 'object' || v === null) return false;
	const s = v as Record<string, unknown>;
	return (
		Object.hasOwn(PANEL_STATES, s.kind as string)
		&& PANEL_STATES[s.kind as PanelState['kind']](s)
	);
}

/**
 * Lists each kind of state and what it must hold. Keyed by PanelState's kinds: a new kind doesn't
 * compile until it's here, and a field added to one belongs in its check.
 */
const PANEL_STATES: {
	[K in PanelState['kind']]: (s: Record<string, unknown>) => boolean;
} = {
	follow: (s) => typeof s.uri === 'string',
	compare: (s) =>
		typeof s.title === 'string'
		&& Array.isArray(s.uris)
		&& s.uris.every((u) => typeof u === 'string')
		&& (s.inOrder === undefined || typeof s.inOrder === 'boolean')
};

/** Carries, host → webview, one data file's text and what lies beside it, whenever any of it changes. */
export interface DocMessage {
	type: 'doc';
	/**
	 * Holds the saved file's bytes, UTF-8, decoded in the webview: VS Code sends bytes as they are but
	 * JSON-escapes a string, seconds for a 200 MB file. An open editor's text with unsaved changes,
	 * an untitled one's among them, is a string.
	 */
	text: string | Uint8Array<ArrayBuffer>;
	/** Holds the file's name: a `.md` file reads as markdown by it. */
	name: string;
	/** Says the text isn't a file's to write: an earlier version from Git, the old side of a diff. */
	readOnly?: true;
	/** Says the file is changed as the reader types (`writeText`'s `live`): its own tab, whose document is their draft. */
	asTyped?: true;
	/** Says a change is written into the file itself, over what is added to it meanwhile (ViewerDoc's `savesOver`). */
	savesOver?: true;
	/** Says when the file last changed, in ms; 0 where unknown (an untitled one). An image's document shows it. */
	modified: number;
	/** Holds its aui file beside it, `name.aui.json`, if there is one. */
	auiText?: string;
	/** Holds the `.css` beside the data, if there is one. */
	css?: string;
	/** Holds its JSON Schema: the one it names, beside it or loaded from the web, else `name.schema.json`. */
	schema?: string;
	/** Names where the schema was read, by path from the data's folder or by address: what its problems are named by. */
	schemaPath?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder (core's schemaFiles). */
	schemaFiles?: Record<string, string>;
	/** Says what became of each schema the file goes by that is on the web, by address. */
	schemaLoads?: Record<string, SchemaLoad>;
	/** Holds the `aui.json` of its folder, in its workspace folder. */
	folderAui?: FolderAui[];
	/** Holds the file of its name that its type joins to its document, as text: `song.lrc` beside `song.mp3`. */
	companion?: string;
	/** Holds the built-in theme picked in the settings (`paper`, `nord`…), empty for none. */
	theme: string;
	/** Holds VS Code's display language: `en`, `cs`, `pt-br`. */
	language: string;
	/** Tells whether table changes go into the options at once (the setting), for a file the options can go beside. */
	savesView: boolean;
	/** Lists the sites media load from without asking (the settings), `*` for every site; the rest ask. */
	webMediaSites: string[];
	/** Holds what the webview keeps for the next session. */
	state: PanelState;
}

/** Carries, host → webview, files to compare, opened together there (see openTogether), whenever one changes. */
export interface FilesMessage {
	type: 'files';
	/**
	 * Holds the files compared, then the rules file picked for them and the data files' own aui files
	 * beside them, each with its path in the workspace folder where it has one.
	 */
	files: (TogetherFile & {
		/**
		 * Marks one read from its bytes (a workbook, an image): it has no text to select in. Unset for an aui
		 * file, and for one whose text is an editor's.
		 */
		fromBytes?: boolean;
		/** Says when a compared file last changed, in ms, as it was read: read again, it gives the same document. */
		modified?: number;
	})[];
	/** Keeps the files in the order sent instead of by name: a diff's old side, then its new one. */
	inOrder?: boolean;
	/** Holds the `aui.json` in the compared files' folders, in their workspace folder. */
	folderAui?: FolderAui[];
	/** Tells whether table changes go into the rules file at once: the setting, and a rules file known. */
	savesView?: boolean;
	/** Names the aui file that keeps the comparison's rules; unset, Save view asks for one. */
	auiName?: string;
	theme: string;
	language: string;
	/** Lists the sites media load from without asking (the settings), `*` for every site; the rest ask. */
	webMediaSites: string[];
	/** Holds what the webview keeps for the next session. */
	state: PanelState;
}

/** Tells, host → webview, that the editor's cursor moved, in the shown file's saved text. */
export interface CursorMessage {
	type: 'cursor';
	offset: number;
}

/** Carries, host → webview, a file beside the shown one that the webview asked for (`readBeside`); none when it isn't there. */
export interface BesideMessage {
	type: 'beside';
	id: number;
	bytes?: Uint8Array<ArrayBuffer>;
}

/** Carries, host → webview, the files beside the shown one the webview asked for (`listBeside`), by their paths from its folder. */
export interface FilesBesideMessage {
	type: 'filesBeside';
	id: number;
	files: string[];
}

/**
 * Describes what became of a link to a path (the viewer's LinkOpened): `canCreate`, the file is missing and
 * the host can make it, which the webview asks for with `openLink`'s `create`.
 */
export type LinkAnswer =
	| Exclude<LinkOpened, { missing: true }>
	| { missing: true; canCreate?: boolean }
	/** Says why following or making the file failed, in VS Code's words. */
	| { failed: true; reason: string };

/** Carries, host → webview, what became of the link the webview sent (`openLink`), answered by `id`. */
export interface LinkOpenedMessage {
	type: 'linkOpened';
	id: number;
	result: LinkAnswer;
}

/** Carries, host → webview, what the links the webview asked about lead to (`linkPlaces`), in their order; none for a file in no folder. */
export interface LinkPlacesMessage {
	type: 'linkPlaces';
	id: number;
	places?: readonly LinkPlace[];
}

/** Tells, host → webview, that a link opened the shown file at this heading (`install`): bring it into view. */
export interface HeadingMessage {
	type: 'heading';
	fragment: string;
}

/** Carries, host → webview, what became of a change to the shown file's text (`writeText`), answered by `id`. */
export interface TextWrittenMessage {
	type: 'textWritten';
	id: number;
	/** Says why nothing was written, in VS Code's language; unset once the file holds the change. */
	problem?: string;
}

/** Asks, host → webview, to write what is typed in an open field, as the file is about to be saved: answered by `id` (`typedWritten`). */
export interface WriteTypedMessage {
	type: 'writeTyped';
	id: number;
}

/**
 * Carries, host → webview, the script and styles an exported page holds (`readRuntime`), UTF-8, answered by
 * `id`; `problem` where they couldn't be read.
 */
export interface RuntimeMessage {
	type: 'runtime';
	id: number;
	code: Record<'js' | 'css', Uint8Array<ArrayBuffer>> | { problem: string };
}

/** Carries, host → webview, what became of a file the webview handed over (`saveFile`), answered by `id`. */
export interface FileSavedMessage {
	type: 'fileSaved';
	id: number;
	saved: Saved;
}

/** Carries, host → webview, whether the reader let the media the webview asked about load (`askWebMedia`). */
export interface WebMediaAnswerMessage {
	type: 'webMediaAnswer';
	id: number;
	load: boolean;
}

export type ToWebview =
	| WebMediaAnswerMessage
	| TextWrittenMessage
	| WriteTypedMessage
	| FileSavedMessage
	| RuntimeMessage
	| DocMessage
	| FilesMessage
	| CursorMessage
	| BesideMessage
	| FilesBesideMessage
	| LinkPlacesMessage
	| LinkOpenedMessage
	| HeadingMessage
	| KeptMessage
	| WhatsNewMessage;

/** Tells, host → webview, to show What's new: the extension updated from `since` to `version`. */
export interface WhatsNewMessage {
	type: 'whatsNew';
	since: string;
	version: string;
}

/** Tells, host → webview, that another preview changed what previews keep (`keep`): all of it now. */
export interface KeptMessage {
	type: 'kept';
	values: Record<string, string>;
}

/** Names how much a line of the log matters, as VS Code's log levels do. */
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';

export type ToHost =
	| { type: 'ready' }
	/** A line for the extension's log (log.ts), from the webview: what happened there, at `level`. */
	| { type: 'log'; level: LogLevel; message: string }
	/**
	 * Alt+click on a value: its offsets in the text, to select there; in a comparison, in which
	 * of the files (its index in the files sent).
	 */
	| { type: 'showInSource'; start: number; end: number; file?: number }
	/** Opens an aui file the note above the document names: its name beside the data or path from the workspace folder, at its `files` entry. */
	| { type: 'openAui'; file: string; entry?: number }
	/** Files a comparison left out, and why. */
	| { type: 'skipped'; files: SkippedFile[] }
	/** The shown file, read from its bytes, couldn't be read, and why: the preview keeps what it showed. */
	| { type: 'unreadable'; file: SkippedFile }
	/** What the files beside the shown data say wrong (core's documentOptions), none included. */
	| { type: 'problems'; files: FileProblem[] }
	/**
	 * Save view: what the reader changed in the view, for the shown file's `.aui.json`;
	 * `always`: and from now on at once, for every file (the setting).
	 */
	| {
			type: 'saveView';
			edits: AuiEdit[];
			always?: boolean;
			/** Holds the edits into folder files' `files` entries, each by the file's path from the workspace folder. */
			folders?: { path: string; edits: AuiEdit[] }[];
	  }
	/**
	 * A value changed in place: the characters from `start` to `end` of the shown file's text become
	 * `text`. `from` and `to` say the same by line, as VS Code holds a file with mixed line ends with one
	 * kind, where each offset below the first other one is off. `was` is what the preview read there and
	 * `mark` sums up the text it read (core's textMark), which the host checks before it writes and saves. `beside` is what the preview read before and after
	 * it, for a file too large to read whole. Answered by `id` (`textWritten`).
	 */
	| {
			type: 'writeText';
			id: number;
			start: number;
			end: number;
			from: LinePlace;
			to: LinePlace;
			text: string;
			was: string;
			mark: string;
			beside: [string, string];
			/**
			 * `live`: what is typed so far in a field still open. The preview gets no new text for it until `settled`.
			 * `over`: in place of the live one before it, `mark` summing up the text without that.
			 */
			live?: true;
			over?: true;
			/** Says the preview had the keyboard: elsewhere, VS Code's undo would take text out of what has it. */
			focused: boolean;
	  }
	/** The field a live change was typed in is done: the preview shows the text as it is now. */
	| { type: 'settled' }
	/**
	 * What is typed in a field of the preview and isn't in the file's text yet; without `text`, there is
	 * nothing any more. The host offers it to copy where the preview closes over it.
	 */
	| { type: 'typed'; text?: string }
	/** What is typed is in the file's text (`writeTyped`); not `done`, the file can't take it and its field says why. */
	| { type: 'typedWritten'; id: number; done: boolean }
	/**
	 * A column or a markdown block was renamed in the shown file: the host renames it in the file's
	 * own aui file too, where options name it. `line` is the one it changed.
	 */
	| { type: 'renamed'; renamed: Renamed; line: RenamedLine }
	/**
	 * A file the data names by its path from the shown file's folder (`clips/intro.mp3`): its
	 * bytes, answered by `id`. The webview's policy fetches nothing, so the host reads it.
	 */
	| { type: 'readBeside'; id: number; path: string }
	/**
	 * The files at and below the shown file's folder the viewer reads, for `/embed` to offer: the
	 * host lists them (core's filesBelow) and answers by `id` (`filesBeside`). `every`: whatever reads
	 * them, for an export to carry those the data names.
	 */
	| { type: 'listBeside'; id: number; every?: boolean }
	/**
	 * The code an exported page holds: the webview's policy fetches nothing, so the host reads it from the
	 * extension's own files and answers by `id` (`runtime`).
	 */
	| { type: 'readRuntime'; id: number }
	/**
	 * A file the reader downloads from the preview (a chart's image, a table's CSV): the host asks where in
	 * VS Code's save dialog, `name` filled in beside the data, and answers by `id` (`fileSaved`).
	 */
	| {
			type: 'saveFile';
			id: number;
			name: string;
			bytes: Uint8Array<ArrayBuffer>;
	  }
	/**
	 * A link in the shown file to a path, as written (`setup.md#install`): the host opens what it
	 * names and answers by `id` (`linkOpened`). `create`: the reader asked to make the missing file.
	 */
	| { type: 'openLink'; id: number; href: string; create?: boolean }
	/** What links in the shown file lead to, for its structure to list: answered by `id` (`linkPlaces`), nothing opened. */
	| { type: 'linkPlaces'; id: number; hrefs: readonly string[] }
	/**
	 * Media at `url` from a site the reader hasn't allowed: the host asks in a VS Code dialog, keeps a
	 * site they allow in their user settings, and answers by `id` (`webMediaAnswer`). The question is
	 * the host's, so nothing in the preview can widen the list.
	 */
	| { type: 'askWebMedia'; id: number; url: string; onPage?: number }
	/**
	 * The reader asks to load the schema at `url`, which the shown file goes by: the host asks about a site
	 * not allowed in a VS Code dialog, loads it and sends the file again (`doc`).
	 */
	| { type: 'loadSchema'; url: string }
	/**
	 * What the reader picked that previews open with (the view, the display settings): kept by
	 * the extension, as the webview's storage may be cleared, handed to each preview as it opens,
	 * and sent to the open ones (`kept`).
	 */
	| { type: 'keep'; key: string; value: string };

/** Names where the extension's global state holds what previews keep (`keep`), by the webview's keys. */
export const KEPT_STATE = 'arbitraryUi.kept';

/**
 * Names where the extension's global state holds the version last shown in What's new, or installed. Not
 * synced: each machine updates on its own.
 */
export const SEEN_VERSION = 'arbitraryUi.seenVersion';
