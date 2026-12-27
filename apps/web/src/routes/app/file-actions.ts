// Asks before a file or folder in an opened folder changes: its new name, a new one, a delete.
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { baseName, extensionStart } from '@arbitrary-ui/core/input/file-name';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { badName } from '#web/workspace/folder.ts';
import { askName, askToDelete } from './ask.svelte';
import type { RowEdit } from '@arbitrary-ui/viewer/render/table/row-commands';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';

/** Explains why a change to a folder failed, in the reader's words. */
export const changeFailed = (e: unknown) =>
	t('folders.changeFailed', { reason: messageOf(e) });

/** Asks whether the reader agrees to delete `path`, told what goes with a data file. */
export async function confirmRemove(
	ws: Workspace,
	id: string,
	path: string,
	kind: 'file' | 'folder'
): Promise<boolean> {
	const name = baseName(path);
	const others = kind === 'file' ? await ws.goesWith(id, path) : [];
	return askToDelete(
		others.length
			? t('folders.deleteConfirmWith', {
					name,
					others: listOf(others, 'conjunction')
				})
			: t('folders.deleteConfirm', { name, kind })
	);
}

/** Uses `name` for a file or folder through `use`; resolves to what is wrong with it, for under its field. */
async function named(
	name: string,
	use: (name: string) => Promise<string | undefined>
): Promise<string | undefined> {
	if (badName(name)) return t('folders.nameInvalid');
	try {
		const done = await use(name);
		return done === 'taken' ? t('folders.nameTaken', { name }) : undefined;
	} catch (e) {
		return changeFailed(e);
	}
}

/**
 * Builds the field that renames `path` in place, in the folder table's `path` column: the name with
 * its part before the extension picked, a taken or impossible name said under it.
 */
export function renameEdit(ws: Workspace, id: string, path: string): RowEdit {
	const was = baseName(path);
	return {
		column: 'path',
		value: was,
		label: t('common.newNameFor', { name: was }),
		select: [0, extensionStart(was)],
		save: (name) => named(name, (n) => ws.rename(id, path, n))
	};
}

/**
 * Asks for a new name for the folder at `path` and renames it, where it can't be renamed in place (one that
 * shows as a tree's group line, with no cell to turn into a field).
 */
export function askRename(ws: Workspace, id: string, path: string) {
	const was = baseName(path);
	return askName({
		title: t('common.newNameFor', { name: was }),
		yes: t('folders.renameNow'),
		typed: was,
		picked: was.length,
		use: (name) =>
			name === was
				? Promise.resolve(undefined)
				: named(name, (n) => ws.rename(id, path, n))
	});
}

/** Asks for a name and makes an empty file or folder of it in `dir`. */
export const askCreate = (
	ws: Workspace,
	id: string,
	dir: string,
	kind: 'file' | 'folder'
) =>
	askName({
		title: t(kind === 'file' ? 'folders.newFileName' : 'folders.newFolderName'),
		yes: t(kind === 'file' ? 'folders.createFile' : 'folders.createFolder'),
		typed: '',
		picked: 0,
		use: (name) => named(name, (n) => ws.create(id, dir, n, kind))
	});
