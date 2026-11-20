// Asks before a file or folder in an opened folder changes: its new name, a new one, a delete.
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { badName } from '#web/workspace/folder.ts';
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
	return confirm(
		others.length
			? t('folders.deleteConfirmWith', {
					name,
					others: listOf(others, 'conjunction')
				})
			: t('folders.deleteConfirm', { name, kind })
	);
}

/**
 * Asks `question` for a name, starting from `typed`, and hands it to `use`, asking again while the
 * name can't be used (`use` answers `taken`). Returns what `use` did, or undefined when the reader
 * gave up or kept `typed`.
 */
async function askName(
	question: string,
	typed: string,
	use: (name: string) => Promise<string | 'taken' | undefined>
): Promise<string | undefined> {
	const was = typed;
	let problem = '';
	for (;;) {
		const name = prompt(
			[problem, question].filter(Boolean).join('\n'),
			typed
		)?.trim();
		if (!name || name === was) return undefined;
		typed = name;
		if (badName(name)) {
			problem = t('folders.nameInvalid');
			continue;
		}
		const done = await use(name);
		if (done !== 'taken') return done;
		problem = t('folders.nameTaken', { name });
	}
}

/**
 * Asks for a new name for `path` and renames it. Returns the new path, or undefined when the reader
 * gave up or kept the name.
 */
export function promptRename(ws: Workspace, id: string, path: string) {
	const was = baseName(path);
	return askName(t('folders.renameTo', { name: was }), was, (name) =>
		ws.rename(id, path, name)
	);
}

/** Asks for a name and makes an empty file or folder of it in `dir`. Returns its path, or undefined when the reader gave up. */
export function promptCreate(
	ws: Workspace,
	id: string,
	dir: string,
	kind: 'file' | 'folder'
) {
	return askName(
		t(kind === 'file' ? 'folders.newFileName' : 'folders.newFolderName'),
		'',
		(name) => ws.create(id, dir, name, kind)
	);
}
