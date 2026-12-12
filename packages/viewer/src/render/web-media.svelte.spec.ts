import { expect, it } from 'vitest';
import { mayLoad } from './web-media';

it('asks inside the viewer the focus is in, a shadow root’s too, as the `<arbitrary-ui>` tag has it', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const root = host.attachShadow({ mode: 'open' });
	const viewer = document.createElement('div');
	viewer.className = 'au-root';
	const play = document.createElement('button');
	viewer.append(play);
	root.append(viewer);
	play.focus();
	const answer = mayLoad({}, 'https://example.com/song.mp3', 'sound');
	const dialog = viewer.querySelector<HTMLDialogElement>('dialog.au-web-media');
	expect(dialog).not.toBeNull();
	expect(
		document.body.querySelector(':scope > dialog.au-web-media')
	).toBeNull();
	dialog!.querySelector<HTMLButtonElement>('button.cancel')!.click();
	expect(await answer).toBe(false);
	host.remove();
});
