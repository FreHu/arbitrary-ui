// A link opens the app with its layout for that visit; the reader's own stays kept until they
// change the layout themselves.
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { flushSync } from 'svelte';
import { MainArea } from './main-area.svelte';
import { readAddress } from './address';
import { LAYOUT_STORE } from './pane-layout';

const kept = () =>
	Object.fromEntries(
		Object.entries(LAYOUT_STORE).map(([k, key]) => [
			k,
			localStorage.getItem(key)
		])
	);

/** Opens the app's layout at `search`, with what the app stored. */
function opened(search: string) {
	let area!: MainArea;
	const stop = $effect.root(() => {
		area = new MainArea(
			{
				wide: () => true,
				documentOpen: () => true,
				emptyFile: () => false,
				madeFromFiles: () => false
			},
			readAddress(search)
		);
	});
	onTestFinished(stop);
	flushSync();
	return area;
}

afterEach(() => {
	for (const key of Object.values(LAYOUT_STORE)) localStorage.removeItem(key);
});

describe('a link’s layout', () => {
	it('shows for the visit without being kept', () => {
		localStorage.setItem(LAYOUT_STORE.panes, 'editor,preview');
		localStorage.setItem(LAYOUT_STORE.stacked, 'true');
		const area = opened('?example=orders&layout=side&panes=outline,preview');
		expect(area.panes).toEqual(['outline', 'preview']);
		expect(area.stacked).toBe(false);
		expect(kept()).toMatchObject({ panes: 'editor,preview', stacked: 'true' });
	});

	it('is kept whole once the reader changes it', () => {
		localStorage.setItem(LAYOUT_STORE.stacked, 'true');
		const area = opened('?layout=side&panes=outline,preview');
		area.restore(['editor', 'preview']);
		flushSync();
		// The side by side the link showed comes with the pane they picked.
		expect(kept()).toMatchObject({ panes: 'editor,preview', stacked: 'false' });
	});

	it('naming the reader’s own layout is no link: a change keeps only what changed', () => {
		const area = opened('?layout=side&panes=files,none');
		area.restore(['preview', 'outline']);
		flushSync();
		expect(kept()).toMatchObject({ panes: 'preview,outline', stacked: null });
	});

	it('leaves a first visit with nothing kept', () => {
		const area = opened('');
		area.rows = 50;
		flushSync();
		expect(kept()).toEqual({
			panes: null,
			stacked: null,
			rows: '50',
			layout: null
		});
	});
});
