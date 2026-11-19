// Holds the questions the sidebar asks before it changes a file in an opened folder.
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { badName } from '#web/workspace/folder.ts';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';

/** Explains why a change to a folder failed, in the reader's words. */
export const changeFailed = (e: unknown) =>
	t('sidebar.changeFailed', { reason: messageOf(e) });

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
			? t('sidebar.deleteConfirmWith', {
					name,
					others: listOf(others, 'conjunction')
				})
			: t('sidebar.deleteConfirm', { name, kind })
	);
}

/**
 * Asks for a new name for `path` and renames it, asking again while the name can't be used.
 * Returns the new path, or undefined when the reader gave up or kept the name.
 */
export async function promptRename(
	ws: Workspace,
	id: string,
	path: string
): Promise<string | undefined> {
	const was = baseName(path);
	let problem = '';
	let typed = was;
	for (;;) {
		const answer = prompt(
			[problem, t('sidebar.renameTo', { name: was })]
				.filter(Boolean)
				.join('\n'),
			typed
		);
		const name = answer?.trim();
		if (!name || name === was) return undefined;
		typed = name;
		if (badName(name)) {
			problem = t('sidebar.nameInvalid');
			continue;
		}
		const done = await ws.rename(id, path, name);
		if (done !== 'taken') return done;
		problem = t('sidebar.nameTaken', { name });
	}
}
