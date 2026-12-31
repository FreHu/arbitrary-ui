import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { mayLoad } from './web-media';

let host: HTMLElement | undefined;
afterEach(() => host?.remove());

/** Puts a Play button, focused, in a viewer of a shadow root, as the `<arbitrary-ui>` tag has it. */
function player() {
	host = document.createElement('div');
	document.body.append(host);
	const root = host.attachShadow({ mode: 'open' });
	const viewer = document.createElement('div');
	viewer.className = 'au-root';
	const play = document.createElement('button');
	viewer.append(play);
	root.append(viewer);
	play.focus();
	return { root, viewer, play };
}

it('asks inside the viewer the focus is in, a shadow root’s too', async () => {
	const { viewer } = player();
	const answer = mayLoad({}, 'https://example.com/song.mp3');
	await expect.poll(() => viewer.querySelector('dialog[open]')).not.toBeNull();
	expect(document.body.querySelector(':scope > dialog')).toBeNull();
	await userEvent.keyboard('{Escape}');
	expect(await answer).toBe(false);
});

it.each(['Enter', 'Escape'])(
	'loads nothing for %s as it opens, and gives the focus back',
	async (key) => {
		const { root, viewer, play } = player();
		const answer = mayLoad({}, 'https://example.com/song.mp3');
		// An address a formula built lists what it holds, in boxes that scroll: the safe answer keeps the focus.
		await expect
			.poll(() => root.activeElement?.textContent?.trim())
			.toBe(t('common.cancel'));
		expect(viewer.querySelector('.answers button')).toBe(root.activeElement);
		await userEvent.keyboard(`{${key}}`);
		expect(await answer).toBe(false);
		await expect.poll(() => viewer.querySelector('dialog')).toBeNull();
		expect(root.activeElement).toBe(play);
	}
);

it('asks about a built address with the safe answer first too', async () => {
	const { root } = player();
	const answer = mayLoad(
		// A column a formula adds, and an address the data lacks: what makes one built.
		{ auiOptions: { $: { compute: { total: '12' } } }, root: {} },
		'https://example.com/a?total=12'
	);
	await expect
		.poll(() => root.activeElement?.textContent?.trim())
		.toBe(t('common.cancel'));
	await userEvent.keyboard('{Enter}');
	expect(await answer).toBe(false);
});
