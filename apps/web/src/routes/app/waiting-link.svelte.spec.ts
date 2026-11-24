import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import type { Current, Workspace } from '#web/workspace/workspace.svelte.ts';
import type { FolderView } from './address.ts';
import { WaitingLink } from './waiting-link.svelte.ts';

let stop: (() => void) | undefined;
afterEach(() => stop?.());

const link = { folder: 'handbook', file: 'docs/setup.md' };

/** Remembers the folder `handbook`, readable or not yet, holding `docs/setup.md`. */
function handbook(access: FolderView['access']) {
	const state = $state({ access, shown: 'home' });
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
	let wait!: WaitingLink;
	stop = $effect.root(() => {
		wait = new WaitingLink(
			ws,
			(at) => {
				opened.push(at);
				return Promise.resolve();
			},
			() => state.shown
		);
	});
	return { wait, opened, state, ws };
}

describe('WaitingLink', () => {
	it("opens the link's file where its folder may be read", async () => {
		const { wait, opened } = handbook('granted');
		await wait.open(link);
		expect(opened).toEqual([{ id: 'h', path: 'docs/setup.md' }]);
		expect(wait.waiting).toBeUndefined();
	});

	it('waits on a folder to read again, until something else shows', async () => {
		const { wait, state } = handbook('prompt');
		await wait.open(link);
		expect(wait.waiting).toMatchObject({ problem: 'reconnect', id: 'h' });
		state.shown = 'orders.json';
		flushSync();
		expect(wait.waiting).toBeUndefined();
	});

	it('reads the folder again on the button, then opens the file', async () => {
		const { wait, opened, ws } = handbook('prompt');
		await wait.open(link);
		await wait.retry();
		expect(ws.reconnect).toHaveBeenCalledWith('h');
		expect(opened).toEqual([{ id: 'h', path: 'docs/setup.md' }]);
		expect(wait.waiting).toBeUndefined();
	});

	it('says no such folder is remembered', async () => {
		const { wait } = handbook('granted');
		await wait.open({ folder: 'notes', file: 'a.md' });
		expect(wait.waiting?.problem).toBe('unknown');
	});
});
