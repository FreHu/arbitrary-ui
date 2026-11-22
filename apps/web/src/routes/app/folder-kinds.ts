// Names the kinds of folder the preview shows as a table: an opened folder on disk, the examples
// (their categories as folders), and the home page (made in home.ts). Folders keeps what shows and
// asks its kind the rest: its name, rows, hints, what its rows do, what opening a file means.
import {
	loadExample,
	type Example,
	type ExampleGroup
} from '@arbitrary-ui/examples';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderPath } from '@arbitrary-ui/core/input/folder-path';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type {
	GroupCommands,
	PickedCommands,
	RowCommands
} from '@arbitrary-ui/viewer/render/row-commands';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import {
	fileTableHints,
	folderRows,
	type FileDetails,
	type FileRow,
	type FolderMode,
	type Listed
} from '#web/workspace/listing.ts';
import type {
	Current,
	Opened,
	Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { FolderPlace } from './address.ts';
import { changeFailed } from './file-actions';
import {
	EXAMPLES_FOLDER,
	folderGroupCommands,
	folderPickedCommands,
	folderRowCommands,
	type FolderDoes,
	type ShownFolder
} from './folder-view';

/** Describes a file read to show beside a folder's table. */
export interface PeekRead {
	text: string;
	value?: unknown;
	hints?: string;
	css?: string;
	name: string;
}

/** Describes what the page lends: its document, and how it opens what a folder names. */
export interface FoldersHost {
	/** Returns the editor's text. */
	text(): string;
	/** Returns the example the editor holds, '' for none. */
	exampleId(): string;
	/** Shows a folder's rows with `hints` in place of what showed, the document named `name`; the editor's text stays out of it. */
	showListing(rows: unknown, hints: string, name: string): void;
	/** Shows the folder's rows again, listed anew, and its hints where they changed. */
	updateListing(rows: unknown, hints: string): void;
	openDoc(at: Current): Promise<void>;
	openExample(id: string): Promise<void>;
	showFiles(read: ReadFile[], unreadable: SkippedFile[], folder?: string): void;
	/** Asks for files to open, from a click. */
	pickFiles(): Promise<void>;
	/** Builds a document shown beside the table, as the preview would show it, read-only. */
	peekDoc(read: PeekRead): ViewerDoc;
}

/** Describes what a kind of folder needs from Folders: what shows, and how to show something else. */
export interface KindHost {
	readonly ws: Workspace;
	readonly host: FoldersHost;
	/** Holds what Enter and a click on a file do, the reader's pick: Shift does the other. */
	readonly fileClick: 'beside' | 'open';
	/** Shows `dir` of the folder `id`, in `mode` or the reader's. */
	show(id: string, dir: string, mode?: FolderMode): void;
	/** Shows the file at `path` of the folder `id` beside the table. */
	peekAt(id: string, path: string): Promise<void>;
	/** Asks for a folder to keep, and shows it. */
	pickFolder(): Promise<void>;
	/** Holds the sizes and dates read of the opened folder `id`'s files. */
	details(id: string): FileDetails | undefined;
	/** Says, over the table, why something the reader asked for failed. */
	fail(message: string): void;
	/** Forgets folders and files the reader opened; they stay on disk. */
	forget(opened: readonly Opened[]): void;
}

/** Describes a kind of folder the preview shows as a table. */
export interface FolderKind {
	readonly id: string;
	/** Names it in the path above the table and in the address. */
	name(): string;
	/** Lists what it holds; undefined while it can't be read. */
	listed(): Listed | undefined;
	/** Holds the mode it always shows in, the reader's pick aside (the home page's big icons). */
	readonly fixedMode?: FolderMode;
	/** Lists the rows `dir` shows in `mode`. */
	rows(dir: string, mode: FolderMode): FileRow[];
	/** Builds the hints its table is made with, under the reader's own. */
	baseHints(mode: FolderMode): Hints;
	/** Builds what a row does: on its menu, its keys, a click on its name. */
	commands(rows: () => readonly FileRow[], at: ShownFolder): RowCommands;
	/** Builds what several rows picked at once do. */
	picked(rows: () => readonly FileRow[], at: ShownFolder): PickedCommands;
	/** Builds what a folder does that shows as a group line of the tree; none where nothing shows as one. */
	groups?(at: ShownFolder): GroupCommands;
	/** Opens the file at `path` in place of the table. */
	open(path: string): void;
	/** Reads the file at `path` to show beside the table. */
	read(path: string): Promise<PeekRead | undefined>;
	/** Finds what a file shown beside the table names (`dir` its folder): a song, a picture; none in the examples. */
	localFile?(dir: string, path: string): Promise<Blob | undefined>;
	/** Says how the address names `dir` shown in `mode`; undefined for the home page. */
	place(dir: string, mode?: string): FolderPlace | undefined;
	/** Marks an opened folder on disk: files may be made in it, it lists again, its files open together. */
	readonly onDisk: boolean;
}

/** Says why a remembered file or folder still can't be opened after asking again, if it can't. */
export function whyClosed(o: Opened): string | undefined {
	const { name, kind } = o.entry;
	if (o.gone) return t('app.openedGone', { name, kind });
	if (o.failed)
		return t('app.openedUnreadable', {
			name,
			kind,
			reason: o.failed
		});
	if (o.access !== 'granted') return t('app.openedNotAllowed', { name, kind });
	return undefined;
}

/** Holds what a folder's rows do (open, go into a subfolder), for the kind `kind` shown at `at`. */
function doesFor(
	h: KindHost,
	kind: FolderKind,
	at: ShownFolder,
	changes: boolean
): FolderDoes {
	return {
		open: (path, beside) =>
			beside ? inBackground(h.peekAt(kind.id, path)) : kind.open(path),
		enter: (path) => h.show(kind.id, path, at.mode),
		fileClick: () => h.fileClick,
		...(changes && {
			changes: {
				ws: h.ws,
				id: kind.id,
				failed: (e: unknown) => h.fail(changeFailed(e))
			}
		})
	};
}

/** Builds the kind of an opened folder on disk: its files open, change, and open together. */
export function openedKind(h: KindHost, id: string): FolderKind {
	const kind: FolderKind = {
		id,
		onDisk: true,
		name: () => h.ws.openedOf(id)?.entry.name ?? '',
		listed() {
			const o = h.ws.openedOf(id);
			return o?.files && { files: o.files, dirs: o.dirs };
		},
		rows(dir, mode) {
			const listed = kind.listed() ?? { files: [] };
			const skipped =
				mode === 'tree' ? h.ws.treeOf(id, dir)?.tree.skipped : undefined;
			return folderRows(mode, { ...listed, skipped }, h.details(id), dir);
		},
		baseHints: fileTableHints,
		commands: (rows, at) => folderRowCommands(rows, doesFor(h, kind, at, true)),
		picked: (rows, at) =>
			folderPickedCommands(rows, doesFor(h, kind, at, true)),
		groups: (at) => folderGroupCommands(at, doesFor(h, kind, at, true)),
		open: (path) => inBackground(h.host.openDoc({ id, path })),
		async read(path) {
			const d = await h.ws.peek({ id, path });
			return (
				d && {
					...d,
					value: d.file?.value,
					name: baseName(path)
				}
			);
		},
		async localFile(dir, path) {
			// As an open file's links read (core's readInFolder): `..`, a leading `/` and another letter case.
			const full = folderPath(dir, path);
			if (!full) return undefined;
			let file = await h.ws.fileIn(id, full);
			if (!file) {
				const found = await h.ws.inFolder(id, full);
				if (found && 'path' in found) file = await h.ws.fileIn(id, found.path);
			}
			return file?.getFile();
		},
		place: (dir, mode) => ({
			folder: kind.name(),
			dir,
			mode
		})
	};
	return kind;
}

/** Describes the examples as a folder kind, and where an example sits among them, for the path above it. */
export interface ExamplesKind extends FolderKind {
	/** Finds the category of the example `id`, and the name it goes by there. */
	whereIs(id: string): { dir: string; name: string } | undefined;
}

/**
 * Builds the examples' kind: their categories as folders, each example a file in one, named as the
 * examples package names them and in its order. They open; nothing in them changes.
 */
export function examplesKind(
	h: KindHost,
	groups: ExampleGroup[],
	all: Example[]
): ExamplesKind {
	const files = groups.flatMap((g) =>
		g.examples.map((e) => ({
			path: `${g.name}/${e.name}`,
			name: e.file ?? e.id,
			id: e.id
		}))
	);
	const listed: Listed = { files, ordered: true };
	const exampleAt = (path: string) => files.find((f) => f.path === path)?.id;
	const kind: ExamplesKind = {
		id: EXAMPLES_FOLDER,
		onDisk: false,
		name: () => t('folders.examples'),
		listed: () => listed,
		rows: (dir, mode) => folderRows(mode, listed, undefined, dir),
		baseHints: fileTableHints,
		commands: (rows, at) =>
			folderRowCommands(rows, doesFor(h, kind, at, false)),
		picked: () => () => [],
		groups: (at) => folderGroupCommands(at, doesFor(h, kind, at, false)),
		open(path) {
			const id = exampleAt(path);
			if (id) inBackground(h.host.openExample(id));
		},
		async read(path) {
			const e = all.find((x) => x.id === exampleAt(path));
			return e && { ...(await loadExample(e)), name: e.file ?? e.id };
		},
		place: (dir, mode) => ({
			examples: true,
			dir,
			mode
		}),
		whereIs(id) {
			const g = groups.find((x) => x.examples.some((e) => e.id === id));
			const e = g?.examples.find((x) => x.id === id);
			return g && { dir: g.name, name: e?.name ?? id };
		}
	};
	return kind;
}
