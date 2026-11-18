// A link opens the app with its layout for that visit; the reader's own stays kept until they
// change the layout themselves.
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { flushSync } from 'svelte';
import { keepLayout } from './keep-layout.svelte';
import { readAddress } from './address';
import { initialLayout, LAYOUT_STORE, storedLayout } from './pane-layout';

const kept = () =>
	Object.fromEntries(
		Object.entries(LAYOUT_STORE).map(([k, key]) => [
			k,
			localStorage.getItem(key)
		])
	);

/** The app's layout opened at `search`, kept as the app keeps it. */
function opened(search: string) {
	const initial = initialLayout(storedLayout(), true, readAddress(search));
	const shown = $state({
		panes: initial.panes,
		stacked: initial.stacked,
		rows: initial.rows
	});
	const stop = $effect.root(() =>
		keepLayout(
			() => ({
				panes: shown.panes.join(','),
				stacked: String(shown.stacked),
				rows: String(shown.rows)
			}),
			initial.fromLink
		)
	);
	onTestFinished(stop);
	flushSync();
	return shown;
}

afterEach(() => {
	for (const key of Object.values(LAYOUT_STORE)) localStorage.removeItem(key);
});

describe('a link’s layout', () => {
	it('shows for the visit without being kept', () => {
		localStorage.setItem(LAYOUT_STORE.panes, 'editor,preview');
		localStorage.setItem(LAYOUT_STORE.stacked, 'true');
		const shown = opened('?example=orders&layout=side&panes=outline,preview');
		expect(shown).toMatchObject({
			panes: ['outline', 'preview'],
			stacked: false
		});
		expect(kept()).toMatchObject({ panes: 'editor,preview', stacked: 'true' });
	});

	it('is kept whole once the reader changes it', () => {
		localStorage.setItem(LAYOUT_STORE.stacked, 'true');
		const shown = opened('?layout=side&panes=outline,preview');
		shown.panes = ['editor', 'preview'];
		flushSync();
		// The side by side the link showed comes with the pane they picked.
		expect(kept()).toMatchObject({ panes: 'editor,preview', stacked: 'false' });
	});

	it('naming the reader’s own layout is no link: a change keeps only what changed', () => {
		const shown = opened('?layout=stacked&panes=preview,editor');
		shown.panes = ['preview', 'outline'];
		flushSync();
		expect(kept()).toMatchObject({ panes: 'preview,outline', stacked: null });
	});

	it('leaves a first visit with nothing kept', () => {
		const shown = opened('');
		shown.rows = 50;
		flushSync();
		expect(kept()).toEqual({
			panes: null,
			stacked: null,
			rows: '50',
			layout: null
		});
	});
});
