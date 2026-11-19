// Shows a folder in the preview as a table of its files: what its links and rows do.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isOneOf, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { RowActions } from '@arbitrary-ui/viewer/render/context';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { LinkHow, LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
import {
	FOLDER_MODES,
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

/** Tells whether a value is a folder on show as a browser kept it. */
export const isShownFolder = (v: unknown): v is ShownFolder =>
	isPlainObject(v)
	&& typeof v.id === 'string'
	&& typeof v.dir === 'string'
	&& isOneOf(FOLDER_MODES, v.mode);

export const joinPath = (dir: string, path: string) =>
	dir ? `${dir}/${path}` : path;

/** Tells whether a listing holds a subfolder at `path`, with files in it or empty. */
const isFolder = (listed: Listed, path: string) =>
	listed.files.some((f) => f.path.startsWith(`${path}/`))
	|| !!listed.emptyDirs?.some((d) => d === path || d.startsWith(`${path}/`));

/** Finds what a row names, from the opened folder's root: the document's rows, as shown. */
function rowTarget(
	doc: unknown,
	rowPath: Path,
	dir: string
): { path: string; kind: 'file' | 'folder' } | undefined {
	const row =
		Array.isArray(doc) && typeof rowPath[0] === 'number'
			? doc[rowPath[0]]
			: undefined;
	if (!isPlainObject(row) || typeof row.path !== 'string') return undefined;
	return {
		path: joinPath(dir, row.path),
		kind: row.files === undefined ? 'file' : 'folder'
	};
}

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
	doc: () => unknown,
	failed: (e: unknown) => void
): RowActions {
	const attempt = (work: () => Promise<unknown>) => () =>
		inBackground(work().catch(failed));
	return (rowPath) => {
		const target = rowTarget(doc(), rowPath, at.dir);
		if (!target) return [];
		const { path, kind } = target;
		const items: MenuItem[] = [
			{
				label: t('sidebar.rename'),
				onclick: attempt(() => promptRename(ws, at.id, path))
			}
		];
		if (kind === 'file')
			items.push({
				label: t('sidebar.duplicate'),
				onclick: attempt(() => ws.duplicate(at.id, path))
			});
		items.push({
			label: t('sidebar.delete'),
			onclick: attempt(async () => {
				if (await confirmRemove(ws, at.id, path, kind))
					await ws.remove(at.id, path);
			})
		});
		return items;
	};
}
