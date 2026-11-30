import { vi } from 'vitest';
import type { Current, Workspace } from '#web/workspace/workspace.svelte.ts';
import type { FolderView } from './address.ts';

/** The link the specs open: `docs/setup.md` in the remembered folder `handbook`. */
export const link = { folder: 'handbook', file: 'docs/setup.md' };

/** What the stand-in workspace reads: the folder's access, and what shows on the page. */
export interface HandbookState {
	access: FolderView['access'];
	shown: string;
}

/**
 * Stands in for a workspace that remembers the folder `handbook`, readable or not yet, holding
 * `docs/setup.md`. Reading the folder again makes it readable in `state`; each file opened lands in
 * `opened`.
 */
export function handbookWorkspace(state: HandbookState) {
	const ws = {
		get opened(): FolderView[] {
			return [
				{
					entry: { id: 'h', kind: 'folder', name: 'handbook' },
					access: state.access
				}
			];
		},
		inFolder: (_id: string, path: string) =>
			Promise.resolve(path === link.file ? { path } : undefined),
		reconnect: vi.fn(() => {
			state.access = 'granted';
			return Promise.resolve(undefined);
		})
	} as unknown as Workspace;
	const opened: Current[] = [];
	const openDoc = (at: Current) => {
		opened.push(at);
		return Promise.resolve();
	};
	return { ws, opened, openDoc, shown: () => state.shown };
}
