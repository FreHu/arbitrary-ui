// Shows a folder in the preview as a table of its files: what each row's commands do, on its menu,
// its keys and a click on its name.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isInFolder } from '@arbitrary-ui/core/input/folder-path';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type {
	PickedCommands,
	RowCommand,
	RowCommands
} from '@arbitrary-ui/viewer/render/row-commands';
import type { FileRow, FolderMode } from '#web/workspace/listing.ts';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { askToDelete } from './ask-delete.svelte';
import { confirmRemove, renameEdit } from './file-actions';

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
	/** Opens the file at `path` from the opened folder's root, in place of the table or beside it. */
	open(path: string, beside: boolean): void;
	/** Shows the subfolder at `path` in place of this one. */
	enter(path: string): void;
	/** Says what Enter and a click on a file do, the reader's pick; Shift does the other. */
	fileClick(): 'beside' | 'open';
	/** Changes files on disk (rename, duplicate, delete), where the folder is the reader's own; not in the examples. */
	changes?: { ws: Workspace; id: string; failed: (e: unknown) => void };
}

/**
 * Lists a row's commands: open it (Enter, a click), the other way for a file (Shift+Enter, a
 * Shift-click), then rename (F2), duplicate and delete (Delete) where the folder may be changed.
 */
export function folderRowCommands(
	rows: () => readonly FileRow[],
	does: FolderDoes
): RowCommands {
	return (rowPath) => {
		const row = rowAt(rows(), rowPath);
		if (!row) return [];
		const path = row.key;
		const folder = row.files !== undefined;
		const out: RowCommand[] = [];
		if (folder)
			out.push({
				label: t('folders.open'),
				key: 'Enter',
				run: () => does.enter(path)
			});
		else if (!row.binary) {
			const beside = does.fileClick() === 'beside';
			const way = (b: boolean) => t(b ? 'folders.showBeside' : 'folders.open');
			out.push(
				{
					label: way(beside),
					key: 'Enter',
					run: () => does.open(path, beside)
				},
				{
					label: way(!beside),
					key: 'Shift+Enter',
					run: () => does.open(path, !beside)
				}
			);
		}
		const c = does.changes;
		if (!c) return out;
		const attempt = (work: () => Promise<unknown>) => () =>
			inBackground(work().catch(c.failed));
		out.push({
			label: t('folders.rename'),
			key: 'F2',
			edit: renameEdit(c.ws, c.id, path)
		});
		if (!folder)
			out.push({
				label: t('folders.duplicate'),
				run: attempt(() => c.ws.duplicate(c.id, path))
			});
		out.push({
			label: t('folders.delete'),
			key: 'Delete',
			run: attempt(async () => {
				const kind = folder ? 'folder' : 'file';
				if (await confirmRemove(c.ws, c.id, path, kind))
					await c.ws.remove(c.id, path);
			})
		});
		return out;
	};
}

/**
 * Lists the commands on several rows picked at once, where the folder may be changed: duplicate them
 * when all are files, delete them (Delete), asking once.
 */
export function folderPickedCommands(
	rows: () => readonly FileRow[],
	does: FolderDoes
): PickedCommands {
	return (paths) => {
		const c = does.changes;
		const picked = paths
			.map((p) => rowAt(rows(), p))
			.filter((r): r is FileRow => !!r);
		if (!c || !picked.length) return [];
		// A file or folder inside a picked folder goes with it.
		const top = picked.filter(
			(r) =>
				!picked.some(
					(o) => o !== r && o.files !== undefined && isInFolder(o.key, r.key)
				)
		);
		const attempt = (work: () => Promise<unknown>) => () =>
			inBackground(work().catch(c.failed));
		const out: RowCommand[] = [];
		if (top.every((r) => r.files === undefined))
			out.push({
				label: t('folders.duplicate'),
				run: attempt(async () => {
					for (const r of top) await c.ws.duplicate(c.id, r.key);
				})
			});
		out.push({
			label: t('folders.delete'),
			key: 'Delete',
			run: attempt(async () => {
				if (top.length === 1) {
					const [r] = top;
					const kind = r.files === undefined ? 'file' : 'folder';
					if (await confirmRemove(c.ws, c.id, r.key, kind))
						await c.ws.remove(c.id, r.key);
					return;
				}
				const n = top.length;
				if (
					!(await askToDelete(
						t('folders.deleteConfirmPicked', {
							count: n,
							n: n.toLocaleString()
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
