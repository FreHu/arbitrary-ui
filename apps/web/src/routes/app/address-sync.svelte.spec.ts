import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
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
	history.replaceState(null, '', start);
});

/** Starts following `shown` once `ready` says so; Back and Forward go to `show`. */
function follow(shown: Shown, ready = { now: true }) {
	const show = vi.fn<(a: Address) => Promise<void>>(() => Promise.resolve());
	const state = $state({ shown, ready });
	stop = $effect.root(() => {
		syncAddress({
			ready: () => state.ready.now,
			shown: () => state.shown,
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
		const entries = history.length;
		const { state } = follow({ example: 'orders', ...SIDE });
		expect(location.search).toContain('example=orders');
		expect(history.length).toBe(entries);

		state.shown = { example: 'invoices', ...SIDE };
		flushSync();
		expect(location.search).toContain('example=invoices');
		expect(history.length).toBe(entries + 1);
	});

	it('changes the layout in place', () => {
		const { state } = follow({ example: 'orders', ...SIDE });
		const entries = history.length;
		state.shown = { example: 'orders', panes: SIDE.panes, stacked: true };
		flushSync();
		expect(location.search).toContain('layout=stacked');
		expect(history.length).toBe(entries);
	});

	it('writes nothing until what shows is ready to name', () => {
		const { state } = follow({ example: 'orders', ...SIDE }, { now: false });
		expect(location.search).toBe('');
		state.ready.now = true;
		flushSync();
		expect(location.search).toContain('example=orders');
	});

	it('shows what Back lands on, without writing it again', () => {
		const { state, show } = follow({ example: 'orders', ...SIDE });
		history.pushState(null, '', '?example=invoices');
		dispatchEvent(new PopStateEvent('popstate'));
		expect(show).toHaveBeenCalledWith(
			expect.objectContaining({ example: 'invoices' }),
			// An entry that was no jump holds no place in the panes to go back to.
			undefined
		);
		// While it opens, what still shows doesn't take the address back.
		state.shown = { example: 'orders', panes: SIDE.panes, stacked: true };
		flushSync();
		expect(location.search).toBe('?example=invoices');
	});
});
