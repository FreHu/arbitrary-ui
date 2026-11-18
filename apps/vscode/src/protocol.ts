// What the extension host and the preview webview say to each other.
import type { InputFile, SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import type { FileProblem } from '@arbitrary-ui/core/input/sidecar-hints';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';

/**
 * What a preview shows, as the webview keeps it (setState): VS Code hands it back to the
 * extension after a restart, to show the same again.
 */
export type PanelState =
	| { kind: 'follow'; uri: string }
	| { kind: 'compare'; uris: string[]; title: string };

/** A state VS Code hands back, from whichever version of the extension saved it. */
export function isPanelState(v: unknown): v is PanelState {
	if (typeof v !== 'object' || v === null) return false;
	const s = v as Record<string, unknown>;
	return (
		Object.hasOwn(PANEL_STATES, s.kind as string)
		&& PANEL_STATES[s.kind as PanelState['kind']](s)
	);
}

/**
 * Each kind of state and what it must hold. Keyed by PanelState's kinds: a new kind doesn't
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
};

/** Host → webview: one data file's text and what lies beside it, whenever any of it changes. */
export interface DocMessage {
	type: 'doc';
	/**
	 * The saved file's bytes, UTF-8, decoded in the webview: VS Code sends bytes as they are but
	 * JSON-escapes a string, seconds for a 200 MB file. An untitled document's text is a string.
	 */
	text: string | Uint8Array<ArrayBuffer>;
	/** The file's name: a `.md` file reads as markdown by it. */
	name: string;
	/** The `.hints.json` beside the data, if there is one. */
	hints?: string;
	/** The `.css` beside the data, if there is one. */
	css?: string;
	/** Its JSON Schema: where its `"$schema"` points beside it, else `name.schema.json`. */
	schema?: string;
	/** The files the schema's `$ref`s reach, by path from its folder (core's schemaFiles). */
	schemaFiles?: Record<string, string>;
	/** Its labels files, by language: `name.cs.labels.json` under `cs`. */
	labels: Record<string, string>;
	/** Its own labels in every language: `name.labels.json`. */
	ownLabels?: string;
	/** The `labels.json` of its folder and those above it in its workspace folder, nearest first. */
	folderLabels?: string[];
	/** The file of its name that its type joins to its document, as text: `song.lrc` beside `song.mp3`. */
	companion?: string;
	/** The built-in theme picked in the settings (`paper`, `nord`…), empty for none. */
	theme: string;
	/** VS Code's display language: `en`, `cs`, `pt-br`. */
	language: string;
	/** Table changes go into the hints at once (the setting), for a file the hints can go beside. */
	savesView: boolean;
	/** Images and sounds load from the web without asking (the setting); off, each asks. */
	webMedia: boolean;
	/** What the webview keeps for the next session. */
	state: PanelState;
}

/** Host → webview: files to compare, combined there (see combineFiles), whenever one changes. */
export interface FilesMessage {
	type: 'files';
	/** The files compared, then the labels files beside them (combineFiles sets those aside). */
	files: InputFile[];
	/** The `labels.json` of the folder that holds them all and those above it, nearest first. */
	folderLabels?: string[];
	theme: string;
	language: string;
	/** Images and sounds load from the web without asking (the setting); off, each asks. */
	webMedia: boolean;
	/** What the webview keeps for the next session. */
	state: PanelState;
}

/** Host → webview: the editor's cursor moved, in the shown file's saved text. */
export interface CursorMessage {
	type: 'cursor';
	offset: number;
}

/** Host → webview: a file beside the shown one that the webview asked for (`readBeside`); none when it isn't there. */
export interface BesideMessage {
	type: 'beside';
	id: number;
	bytes?: Uint8Array<ArrayBuffer>;
}

/**
 * What became of a link to a path (the viewer's LinkOpened): `canCreate`, the file is missing and
 * the host can make it, which the webview asks for with `openLink`'s `create`.
 */
export type LinkAnswer =
	| Exclude<LinkOpened, { missing: true }>
	| { missing: true; canCreate?: boolean };

/** Host → webview: what became of the link the webview sent (`openLink`), answered by `id`. */
export interface LinkOpenedMessage {
	type: 'linkOpened';
	id: number;
	result: LinkAnswer;
}

/** Host → webview: a link opened the shown file at this heading (`install`): bring it into view. */
export interface HeadingMessage {
	type: 'heading';
	fragment: string;
}

export type ToWebview =
	| DocMessage
	| FilesMessage
	| CursorMessage
	| BesideMessage
	| LinkOpenedMessage
	| HeadingMessage
	| KeptMessage;

/** Host → webview: another preview changed what previews keep (`keep`): all of it now. */
export interface KeptMessage {
	type: 'kept';
	values: Record<string, string>;
}

export type ToHost =
	| { type: 'ready' }
	/**
	 * Alt+click on a value: its offsets in the text, to select there; in a comparison, in which
	 * of the files (its index in the files sent).
	 */
	| { type: 'showInSource'; start: number; end: number; file?: number }
	/** Files a comparison left out, and why. */
	| { type: 'skipped'; files: SkippedFile[] }
	/** What the files beside the shown data say wrong (core's sidecarHints), none included. */
	| { type: 'problems'; files: FileProblem[] }
	/**
	 * Save to hints: what the reader changed in the tables, for the shown file's `.hints.json`;
	 * `always`: and from now on at once, for every file (the setting).
	 */
	| { type: 'saveView'; edits: HintEdit[]; always?: boolean }
	/** The reader chose to always load images and sounds from the web: the setting goes on. */
	| { type: 'loadWebMedia' }
	/**
	 * A file the data names by its path from the shown file's folder (`clips/intro.mp3`): its
	 * bytes, answered by `id`. The webview's policy fetches nothing, so the host reads it.
	 */
	| { type: 'readBeside'; id: number; path: string }
	/**
	 * A link in the shown file to a path, as written (`setup.md#install`): the host opens what it
	 * names and answers by `id` (`linkOpened`). `create`: the reader asked to make the missing file.
	 */
	| { type: 'openLink'; id: number; href: string; create?: boolean }
	/**
	 * What the reader picked that previews open with (the view, the display settings): kept by
	 * the extension, as the webview's storage may be cleared, handed to each preview as it opens,
	 * and sent to the open ones (`kept`).
	 */
	| { type: 'keep'; key: string; value: string };

/** Where the extension's global state holds what previews keep (`keep`), by the webview's keys. */
export const KEPT_STATE = 'arbitraryUi.kept';
