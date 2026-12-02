// Shows a folder in the preview as a table of its files: what each row's commands do, on its menu,
// its keys and a click on its name.
import IconClipboardCopy from '~icons/lucide/clipboard-copy';
import IconCopyPlus from '~icons/lucide/copy-plus';
import IconFilePlus from '~icons/lucide/file-plus';
import IconFileText from '~icons/lucide/file-text';
import IconFolderOpen from '~icons/lucide/folder-open';
import IconFolderPlus from '~icons/lucide/folder-plus';
import IconGitCompare from '~icons/lucide/git-compare';
import IconPencil from '~icons/lucide/pencil';
import IconTrash from '~icons/lucide/trash-2';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isInFolder, joinPath } from '@arbitrary-ui/core/input/folder-path';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type {
	GroupCommands,
	PickedCommands,
	RowCommand,
	RowCommands
} from '@arbitrary-ui/viewer/render/table/row-commands';
import {
	isFolderRow,
	type FileRow,
	type FolderMode
} from '#web/workspace/listing.ts';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { askToDelete } from './ask-delete.svelte';
import {
	confirmRemove,
	promptCreate,
	promptRename,
	renameEdit
} from './file-actions';

/** Holds the `id` that names the examples, which show as folders of their categories; never an opened folder's. */
export const EXAMPLES_FOLDER = '\u0000examples';

/** Holds the `id` that names the home page: the examples and every folder and file the reader opened. */
export const HOME_FOLDER = '\u0000home';

/** Describes the folder on show: `dir` under the opened folder `id` (or the examples), '' for itself, in a mode. */
export interface ShownFolder {
	id: string;
	dir: string;
	mode: FolderMode;
}

/** Finds the row the table names by `rowPath`, its place among the rows it was given. */
export const rowAt = (
	rows: readonly FileRow[],
	rowPath: Path
): FileRow | undefined =>
	typeof rowPath[0] === 'number' ? rows[rowPath[0]] : undefined;

/** Describes what a folder's rows do, which Folders lends: open a file, go into a subfolder. */
export interface FolderDoes {
	/**
	 * Opens the file at `path` from the opened folder's root as the document, in the preview: beside
	 * Files, or `here`, in Files' own place.
	 */
	open(path: string, here?: boolean): void;
	/** Shows the subfolder at `path` in place of this one. */
	enter(path: string): void;
	/** Writes a count in the reader's number format. */
	count(n: number): string;
	/** Opens the files at `paths` from the opened folder's root compared together; not in the examples. */
	compare?(paths: string[]): void;
	/** Changes files on disk (rename, duplicate, delete), where the folder is the reader's own; not in the examples. */
	changes?: { ws: Workspace; id: string; failed: (e: unknown) => void };
}

/**
 * Lists a row's commands: open it (Enter, a click), a folder in Files, a file in the preview beside
 * it or in its place (Shift+Enter, a Shift-click); then, where the folder may be changed, what it
 * can do on disk (onDiskCommands).
 */
export function folderRowCommands(
	rows: () => readonly FileRow[],
	does: FolderDoes
): RowCommands {
	return (rowPath) => {
		const row = rowAt(rows(), rowPath);
		if (!row) return [];
		const path = row.key;
		const folder = isFolderRow(row);
		const out: RowCommand[] = [];
		if (folder)
			out.push({
				label: t('folders.open'),
				icon: IconFolderOpen,
				key: 'Enter',
				run: () => does.enter(path)
			});
		else if (!row.binary)
			out.push(
				{
					label: t('folders.open'),
					icon: IconFileText,
					key: 'Enter',
					run: () => does.open(path)
				},
				// Shift-click too: in the folder's own pane, as a file manager opens a file over its window.
				{
					label: t('folders.openHere'),
					icon: IconFileText,
					key: 'Shift+Enter',
					run: () => does.open(path, true)
				}
			);
		return does.changes
			? [...out, ...onDiskCommands(does.changes, path, folder, true)]
			: out;
	};
}

/**
 * Lists what a file or folder at `path` in an opened folder can do on disk: make a file or folder in
 * a folder, rename (in its row with F2 where `inPlace`, else by asking), duplicate a file, delete
 * (Delete), and copy its path from the opened folder.
 */
function onDiskCommands(
	c: NonNullable<FolderDoes['changes']>,
	path: string,
	folder: boolean,
	inPlace: boolean
): RowCommand[] {
	const attempt = (work: () => Promise<unknown>) => () =>
		inBackground(work().catch(c.failed));
	return [
		...(folder
			? (['file', 'folder'] as const).map((kind) => ({
					label: t(kind === 'file' ? 'folders.newFile' : 'folders.newFolder'),
					icon: kind === 'file' ? IconFilePlus : IconFolderPlus,
					run: attempt(() => promptCreate(c.ws, c.id, path, kind))
				}))
			: []),
		inPlace
			? {
					label: t('folders.rename'),
					icon: IconPencil,
					key: 'F2',
					edit: renameEdit(c.ws, c.id, path)
				}
			: {
					label: t('folders.rename'),
					icon: IconPencil,
					run: attempt(() => promptRename(c.ws, c.id, path))
				},
		...(folder
			? []
			: [
					{
						label: t('folders.duplicate'),
						icon: IconCopyPlus,
						run: attempt(() => c.ws.duplicate(c.id, path))
					}
				]),
		{
			label: t('folders.delete'),
			icon: IconTrash,
			...(inPlace && { key: 'Delete' }),
			run: attempt(async () => {
				const kind = folder ? 'folder' : 'file';
				if (await confirmRemove(c.ws, c.id, path, kind))
					await c.ws.remove(c.id, path);
			})
		},
		{
			label: t('folders.copyPath'),
			icon: IconClipboardCopy,
			run: () => inBackground(copyText(path))
		}
	];
}

/**
 * Lists the commands on a folder that shows as a group line of the tree (`segments` under the folder
 * on show): open it as its own table, then what it can do on disk, as a folder's row can.
 */
export function folderGroupCommands(
	at: ShownFolder,
	does: FolderDoes
): GroupCommands {
	return (_table, segments) => {
		const path = joinPath(at.dir, segments.join('/'));
		const open: RowCommand = {
			label: t('folders.open'),
			icon: IconFolderOpen,
			run: () => does.enter(path)
		};
		return does.changes
			? [open, ...onDiskCommands(does.changes, path, true, false)]
			: [open];
	};
}

/**
 * Lists the commands on several rows picked at once: compare them when they are two or more files;
 * where the folder may be changed, duplicate them when all are files, delete them (Delete), asking
 * once.
 */
export function folderPickedCommands(
	rows: () => readonly FileRow[],
	does: FolderDoes
): PickedCommands {
	return (paths) => {
		const picked = paths
			.map((p) => rowAt(rows(), p))
			.filter((r): r is FileRow => !!r);
		const out: RowCommand[] = [];
		const { compare } = does;
		if (compare && picked.length > 1 && !picked.some(isFolderRow))
			out.push({
				label: t('folders.compare'),
				icon: IconGitCompare,
				run: () => compare(picked.map((r) => r.key))
			});
		const c = does.changes;
		if (!c || !picked.length) return out;
		// A file or folder inside a picked folder goes with it.
		const top = picked.filter(
			(r) =>
				!picked.some(
					(o) => o !== r && isFolderRow(o) && isInFolder(o.key, r.key)
				)
		);
		const attempt = (work: () => Promise<unknown>) => () =>
			inBackground(work().catch(c.failed));
		if (!top.some(isFolderRow))
			out.push({
				label: t('folders.duplicate'),
				icon: IconCopyPlus,
				run: attempt(async () => {
					for (const r of top) await c.ws.duplicate(c.id, r.key);
				})
			});
		out.push({
			label: t('folders.delete'),
			icon: IconTrash,
			key: 'Delete',
			run: attempt(async () => {
				if (top.length === 1) {
					const [r] = top;
					const kind = isFolderRow(r) ? 'folder' : 'file';
					if (await confirmRemove(c.ws, c.id, r.key, kind))
						await c.ws.remove(c.id, r.key);
					return;
				}
				const n = top.length;
				if (
					!(await askToDelete(
						t('folders.deleteConfirmPicked', {
							count: n,
							n: does.count(n)
						})
					))
				)
					return;
				for (const r of top) await c.ws.remove(c.id, r.key);
			})
		});
		return out;
	};
}
