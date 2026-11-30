import { afterEach, describe, expect, it } from 'vitest';
import { flushSync } from 'svelte';
import { WaitingLink } from './waiting-link.svelte.ts';
import {
	handbookWorkspace,
	link,
	type HandbookState
} from './waiting-link-testing.ts';

let stop: (() => void) | undefined;
afterEach(() => stop?.());

describe('WaitingLink', () => {
	it('waits on a folder to read again, until something else shows', async () => {
		const state: HandbookState = $state({ access: 'prompt', shown: 'home' });
		const { ws, openDoc, shown } = handbookWorkspace(state);
		let wait!: WaitingLink;
		stop = $effect.root(() => {
			wait = new WaitingLink(ws, openDoc, shown);
		});
		await wait.open(link);
		expect(wait.waiting).toMatchObject({ problem: 'reconnect', id: 'h' });
		state.shown = 'orders.json';
		flushSync();
		expect(wait.waiting).toBeUndefined();
	});
});
