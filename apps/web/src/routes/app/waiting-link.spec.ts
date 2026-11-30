import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WaitingLink } from './waiting-link.svelte.ts';
import {
	handbookWorkspace,
	link,
	type HandbookState
} from './waiting-link-testing.ts';

// Without a window the workspace says opening files is unsupported.
beforeAll(() => vi.stubGlobal('window', { showOpenFilePicker() {} }));
afterAll(() => vi.unstubAllGlobals());

/** Remembers the folder `handbook`, readable or not yet. */
function handbook(access: HandbookState['access']) {
	const { ws, opened, openDoc, shown } = handbookWorkspace({
		access,
		shown: 'home'
	});
	return { wait: new WaitingLink(ws, openDoc, shown), opened, ws };
}

describe('WaitingLink', () => {
	it("opens the link's file where its folder may be read", async () => {
		const { wait, opened } = handbook('granted');
		await wait.open(link);
		expect(opened).toEqual([{ id: 'h', path: 'docs/setup.md' }]);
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
