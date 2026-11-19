// A folder shown in the preview as a table of its files: what its links and rows do.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { RowActions } from '@arbitrary-ui/viewer/render/context';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { Current, Workspace } from '#web/workspace/workspace.svelte.ts';
import { confirmRemove, promptRename } from './file-actions';

/** The folder on show: `dir` under the opened folder `id`, '' for itself. */
export interface ShownFolder {
	id: string;
	dir: string;
}

const join = (dir: string, path: string) => (dir ? `${dir}/${path}` : path);

/** The file a row names, from the opened folder's root: the document's rows, as shown. */
function rowFile(doc: unknown, path: Path, dir: string): string | undefined {
	const row =
		Array.isArray(doc) && typeof path[0] === 'number'
			? doc[path[0]]
			: undefined;
	return isPlainObject(row) && typeof row.path === 'string'
		? join(dir, row.path)
		: undefined;
}

/**
 * A path link in the listing (`exports/my%20orders.json`, from the folder on show) opens its
 * file; one the folder doesn't hold says so.
 */
export function openInFolder(
	ws: Workspace,
	at: ShownFolder,
	href: string,
	open: (at: Current) => void
): LinkOpened {
	let path: string;
	try {
		path = join(at.dir, href.split('/').map(decodeURIComponent).join('/'));
	} catch {
		return { failed: true };
	}
	const o = ws.opened.find((x) => x.entry.id === at.id);
	if (!o?.files?.some((f) => f.path === path)) return { missing: true };
	open({ id: at.id, path });
	return { opened: true };
}

/** A row's file renamed, copied or deleted from its menu; `failed` hears what went wrong. */
export function folderRowActions(
	ws: Workspace,
	at: ShownFolder,
	doc: () => unknown,
	failed: (e: unknown) => void
): RowActions {
	const attempt = (work: () => Promise<unknown>) => () =>
		inBackground(work().catch(failed));
	return (rowPath) => {
		const path = rowFile(doc(), rowPath, at.dir);
		if (!path) return [];
		return [
			{
				label: t('sidebar.rename'),
				onclick: attempt(() => promptRename(ws, at.id, path))
			},
			{
				label: t('sidebar.duplicate'),
				onclick: attempt(() => ws.duplicate(at.id, path))
			},
			{
				label: t('sidebar.delete'),
				onclick: attempt(async () => {
					if (await confirmRemove(ws, at.id, path, 'file'))
						await ws.remove(at.id, path);
				})
			}
		];
	};
}
