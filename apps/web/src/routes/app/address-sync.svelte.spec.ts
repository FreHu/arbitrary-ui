import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { page as kit } from '$app/state';
import type { Address, Shown } from './address.ts';
import { syncAddress } from './address-sync.svelte.ts';

let stop: (() => void) | undefined;
let start: string;
beforeEach(() => {
	start = location.href;
	history.replaceState(null, '', location.pathname);
});
afterEach(() => {
	stop?.();
	vi.restoreAllMocks();
	history.replaceState(null, '', start);
});

/**
 * Watches the entries written to history. history.length can't count them: Chromium keeps at most
 * 50 entries per tab, and the browser specs share one tab, so a spec that runs late finds it full.
 */
const pushes = () => vi.spyOn(history, 'pushState');

/** Starts following `shown` once `ready` says so; Back and Forward go to `show`. */
function follow(shown: Shown, ready = { now: true }) {
	const show = vi.fn<(a: Address) => Promise<void>>(() => Promise.resolve());
	const state = $state({ shown, ready });
	stop = $effect.root(() => {
		syncAddress({
			ready: () => state.ready.now,
			shown: () => state.shown,
			view: () => ({ panes: ['structure', 'none'] }),
			show
		});
	});
	flushSync();
	return { state, show };
}

const SIDE: Pick<Shown, 'panes' | 'stacked'> = {
	panes: ['preview', 'editor'],
	stacked: false
};

describe('syncAddress', () => {
	it('corrects the address the visit came with in place, then steps for somewhere else', () => {
		const push = pushes();
		const { state } = follow({ example: 'orders', ...SIDE });
		expect(location.search).toContain('example=orders');
		expect(push).not.toHaveBeenCalled();

		state.shown = { example: 'invoices', ...SIDE };
		flushSync();
		expect(location.search).toContain('example=invoices');
		expect(push).toHaveBeenCalledOnce();
	});

	it('steps from a place whose address the visit came with in full, as after a refresh', () => {
		follow({ example: 'orders', ...SIDE });
		stop?.();
		const push = pushes();
		const { state } = follow({ example: 'orders', ...SIDE });
		state.shown = { example: 'invoices', ...SIDE };
		flushSync();
		expect(push).toHaveBeenCalledOnce();
	});

	it('changes the layout in place', () => {
		const { state } = follow({ example: 'orders', ...SIDE });
		const push = pushes();
		state.shown = { example: 'orders', panes: SIDE.panes, stacked: true };
		flushSync();
		expect(location.search).toContain('layout=stacked');
		expect(push).not.toHaveBeenCalled();
	});

	it('writes nothing until what shows is ready to name', () => {
		const { state } = follow({ example: 'orders', ...SIDE }, { now: false });
		expect(location.search).toBe('');
		state.ready.now = true;
		flushSync();
		expect(location.search).toContain('example=orders');
	});

	it('leaves the entry of another page alone when Back goes there', async () => {
		const { state, show } = follow({ example: 'orders', ...SIDE });
		const app = location.href;
		// The app stays up until SvelteKit has loaded the other page.
		history.pushState(null, '', '/elsewhere');
		dispatchEvent(new PopStateEvent('popstate'));
		state.shown = { example: 'invoices', ...SIDE };
		flushSync();
		await new Promise((done) => setTimeout(done, 20));
		flushSync();
		const at = location.pathname + location.search;
		history.replaceState(null, '', app);
		expect(at).toBe('/elsewhere');
		expect(show).not.toHaveBeenCalled();
	});

	it('gives a step to somewhere else nothing of the view kept for the place left', () => {
		const { state } = follow({ example: 'orders', ...SIDE });
		kit.state = { view: { panes: ['structure', 'none'] }, step: 'a' };
		state.shown = { example: 'orders', panes: SIDE.panes, stacked: true };
		flushSync();
		expect(kit.state.step).toBe('a');
		state.shown = { example: 'invoices', ...SIDE };
		flushSync();
		expect(kit.state).toEqual({});
	});

	it('shows what Back lands on, without writing it again', async () => {
		const { state, show } = follow({ example: 'orders', ...SIDE });
		history.pushState(null, '', '?example=invoices');
		dispatchEvent(new PopStateEvent('popstate'));
		// While it opens, what still shows doesn't take the address back.
		state.shown = { example: 'orders', panes: SIDE.panes, stacked: true };
		flushSync();
		expect(location.search).toBe('?example=invoices');
		await vi.waitFor(() =>
			expect(show).toHaveBeenCalledWith(
				expect.objectContaining({ example: 'invoices' }),
				// An entry that was no jump holds no place in the panes to go back to.
				undefined
			)
		);
	});
});
