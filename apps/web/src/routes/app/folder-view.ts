// A folder shown in the preview as a table of its files: what its links and rows do.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { RowActions } from '@arbitrary-ui/viewer/render/context';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
import type { FolderMode } from '#web/workspace/listing.ts';
import type { Current, Workspace } from '#web/workspace/workspace.svelte.ts';
import { confirmRemove, promptRename } from './file-actions';

/** The folder on show: `dir` under the opened folder `id`, '' for itself, in a mode. */
export interface ShownFolder {
	id: string;
	dir: string;
	mode: FolderMode;
}

export const joinPath = (dir: string, path: string) =>
	dir ? `${dir}/${path}` : path;

/** Whether the opened folder `id` holds a subfolder at `path`, with files in it or empty. */
function isFolder(ws: Workspace, id: string, path: string) {
	const o = ws.opened.find((x) => x.entry.id === id);
	return (
		!!o?.files?.some((f) => f.path.startsWith(`${path}/`))
		|| !!o?.emptyDirs?.some((d) => d === path || d.startsWith(`${path}/`))
	);
}

/** What a row names, from the opened folder's root: the document's rows, as shown. */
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
 * file, or shows its subfolder in place of this one; one the folder doesn't hold says so.
 */
export function openInFolder(
	ws: Workspace,
	at: ShownFolder,
	href: string,
	open: (at: Current) => void,
	enter: (dir: string) => void
): LinkOpened {
	let path: string;
	try {
		path = joinPath(at.dir, href.split('/').map(decodeURIComponent).join('/'));
	} catch {
		return { failed: true };
	}
	const o = ws.opened.find((x) => x.entry.id === at.id);
	if (o?.files?.some((f) => f.path === path)) {
		open({ id: at.id, path });
		return { opened: true };
	}
	if (isFolder(ws, at.id, path)) {
		enter(path);
		return { folder: true, revealed: true };
	}
	return { missing: true };
}

/** A row's file or subfolder renamed, copied or deleted from its menu; `failed` hears what went wrong. */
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
