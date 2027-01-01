// Names the kinds of folder the preview shows as a table: an opened folder on disk, the examples
// (their categories as folders), and the home page (made in home.ts). Folders keeps what shows and
// asks its kind the rest: its name, rows, options, what its rows do, what opening a file means.
import type { ExampleGroup } from '@arbitrary-ui/examples';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type {
	GroupCommands,
	PickedCommands,
	RowCommands
} from '@arbitrary-ui/viewer/render/table/row-commands';
import {
	fileTableOptions,
	folderRows,
	listsAllBelow,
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
import { exampleType } from './example-type';
import {
	EXAMPLES_FOLDER,
	folderGroupCommands,
	folderPickedCommands,
	folderRowCommands,
	type FolderDoes,
	type ShownFolder
} from './folder-view';

/** Describes what the page lends: its document, and how it opens what a folder names. */
export interface FoldersHost {
	/** Returns the editor's text. */
	text(): string;
	/** Returns the example the editor holds, '' for none. */
	exampleId(): string;
	/** Tells whether no document is open or on its way: no file, example or text, and nothing restoring. */
	nothingOpen(): boolean;
	/** Asks about unsaved changes to the open file, or only one open from `id`, before it closes; false to stay on it. */
	mayClose(id?: string): Promise<boolean>;
	/** Brings the Files pane into view: beside the document, or in its place on a phone. */
	showFilesPane(): void;
	/** Shows the document in the Files pane's own place: a file opened with Shift. */
	showDocumentHere(): void;
	openDoc(at: Current): Promise<void>;
	/** Opens an example; `byApp`: by itself, the reader having asked only for its folder. */
	openExample(id: string, byApp?: boolean): Promise<void>;
	/** Shows files of a folder together, `remembered` where they are; resolves false where nothing new shows. */
	showFiles(
		read: ReadFile[],
		unreadable: SkippedFile[],
		folder: string | undefined,
		folderAui: FolderAui[],
		remembered: Current[],
		/** Holds the text whose unsaved changes the reader let go (mayClose). */
		left: string
	): Promise<boolean>;
	/** Asks for files to open, from a click. */
	pickFiles(): Promise<void>;
	/** Opens the text on the clipboard, from a click. */
	paste(): Promise<void>;
	/** Returns the locale counts are written in: the reader's number format. */
	numberLocale(): string | undefined;
	/** Opens the list of what changed in each version. */
	showChangelog(): void;
	/** Says changes came since the reader last looked at that list. */
	changelogUnseen(): boolean;
}

/** Describes what a kind of folder needs from Folders: what shows, and how to show something else. */
export interface KindHost {
	readonly ws: Workspace;
	readonly host: FoldersHost;
	/** Shows `dir` of the folder `id`, in `mode` or the reader's. */
	show(id: string, dir: string, mode?: FolderMode): void;
	/** Asks for a folder to keep, and shows it. */
	pickFolder(): Promise<void>;
	/** Shows the settings page. */
	showSettings(): void;
	/** Holds the sizes and dates read of the opened folder `id`'s files. */
	details(id: string): FileDetails | undefined;
	/** Opens files of the folder `id`, by their paths from its root, compared together. */
	compare(id: string, paths: readonly string[]): Promise<void>;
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
	/** Builds the options its table is made with, under the reader's own. */
	baseOptions(mode: FolderMode): AuiOptions;
	/** Builds what a row does: on its menu, its keys, a click on its name. */
	commands(rows: () => readonly FileRow[], at: ShownFolder): RowCommands;
	/** Builds what several rows picked at once do; none where picking would offer nothing worth it. */
	picked?(rows: () => readonly FileRow[], at: ShownFolder): PickedCommands;
	/** Builds what a folder does that shows as a group line of the tree; none where nothing shows as one. */
	groups?(at: ShownFolder): GroupCommands;
	/** Opens the file at `path` as the document, in the preview; `byApp` as openExample has it. */
	open(path: string, byApp?: boolean): void;
	/** Finds a file its table names (`dir` its folder): an image for its tile; none in the examples. */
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
			reason: reasonOf(o.failed)
		});
	if (o.silent) return t('app.openedSilent', { name, kind });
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
		open: (path, here) => {
			if (here) h.host.showDocumentHere();
			kind.open(path);
		},
		enter: (path) => h.show(kind.id, path, at.mode),
		count: (n) => formatCount(n, h.host.numberLocale()),
		...(kind.onDisk && {
			compare: (paths: string[]) => inBackground(h.compare(kind.id, paths))
		}),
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
			const skipped = listsAllBelow(mode)
				? h.ws.treeOf(id, dir)?.tree.skipped
				: undefined;
			return folderRows(mode, { ...listed, skipped }, h.details(id), dir);
		},
		baseOptions: fileTableOptions,
		commands: (rows, at) => folderRowCommands(rows, doesFor(h, kind, at, true)),
		picked: (rows, at) =>
			folderPickedCommands(rows, doesFor(h, kind, at, true)),
		groups: (at) => folderGroupCommands(at, doesFor(h, kind, at, true)),
		open: (path) => inBackground(h.host.openDoc({ id, path })),
		localFile: (dir, path) => h.ws.fileFrom(id, dir, path),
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
	groups: ExampleGroup[]
): ExamplesKind {
	const files = groups.flatMap((g) =>
		g.examples.map((e) => {
			const type = exampleType(e);
			return {
				path: `${g.name}/${e.name}`,
				name: e.file ?? e.id,
				...(type && { type }),
				id: e.id
			};
		})
	);
	const listed: Listed = { files, ordered: true };
	const exampleAt = (path: string) => files.find((f) => f.path === path)?.id;
	const kind: ExamplesKind = {
		id: EXAMPLES_FOLDER,
		onDisk: false,
		name: () => t('folders.examples'),
		listed: () => listed,
		rows: (dir, mode) => folderRows(mode, listed, undefined, dir),
		baseOptions: fileTableOptions,
		commands: (rows, at) =>
			folderRowCommands(rows, doesFor(h, kind, at, false)),
		groups: (at) => folderGroupCommands(at, doesFor(h, kind, at, false)),
		open(path, byApp) {
			const id = exampleAt(path);
			if (id) inBackground(h.host.openExample(id, byApp));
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
