// Shows a folder in the preview as a table of its files: what its links and rows do.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { joinPath } from '@arbitrary-ui/core/input/folder-path';
import { isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { RowActions } from '@arbitrary-ui/viewer/render/context';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { LinkHow, LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
import {
	type FileRow,
	type FolderMode,
	type Listed
} from '#web/workspace/listing.ts';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { confirmRemove, promptRename } from './file-actions';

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

/** Tells whether a listing holds a subfolder at `path`, with files in it or empty. */
const isFolder = (listed: Listed, path: string) =>
	listed.files.some((f) => f.path.startsWith(`${path}/`))
	|| !!listed.emptyDirs?.some((d) => d === path || d.startsWith(`${path}/`));

/** Finds the row the table names by `rowPath`, its place among the rows it was given. */
export const rowAt = (
	rows: readonly FileRow[],
	rowPath: Path
): FileRow | undefined =>
	typeof rowPath[0] === 'number' ? rows[rowPath[0]] : undefined;

/**
 * A path link in the listing (`exports/my%20orders.json`, from the folder on show) opens its
 * file (beside the table, with Shift), or shows its subfolder in place of this one; one the
 * folder doesn't hold says so.
 */
export function openInFolder(
	listed: Listed,
	dir: string,
	href: string,
	open: (path: string, beside: boolean) => void,
	enter: (dir: string) => void,
	how?: LinkHow
): LinkOpened {
	let path: string;
	try {
		path = joinPath(dir, href.split('/').map(decodeURIComponent).join('/'));
	} catch {
		return { failed: true };
	}
	if (listed.files.some((f) => f.path === path)) {
		if (isBinaryFile(baseName(path))) return { notShown: true };
		open(path, !!how?.beside);
		return { opened: true };
	}
	if (isFolder(listed, path)) {
		enter(path);
		return { folder: true, revealed: true };
	}
	return { missing: true };
}

/** Renames, copies or deletes a row's file or subfolder from its menu; `failed` hears what went wrong. */
export function folderRowActions(
	ws: Workspace,
	at: ShownFolder,
	rows: () => readonly FileRow[],
	failed: (e: unknown) => void
): RowActions {
	const attempt = (work: () => Promise<unknown>) => () =>
		inBackground(work().catch(failed));
	return (rowPath) => {
		const row = rowAt(rows(), rowPath);
		if (!row) return [];
		const path = row.key;
		const kind = row.files === undefined ? 'file' : 'folder';
		const items: MenuItem[] = [
			{
				label: t('folders.rename'),
				onclick: attempt(() => promptRename(ws, at.id, path))
			}
		];
		if (kind === 'file')
			items.push({
				label: t('folders.duplicate'),
				onclick: attempt(() => ws.duplicate(at.id, path))
			});
		items.push({
			label: t('folders.delete'),
			onclick: attempt(async () => {
				if (await confirmRemove(ws, at.id, path, kind))
					await ws.remove(at.id, path);
			})
		});
		return items;
	};
}
