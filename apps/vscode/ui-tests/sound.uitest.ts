// Tests sound and lyrics files, opened from the Explorer as the web app's sidebar opens them: a lyrics
// file as a preview, a sound file in Arbitrary UI's editor, a sound file beside the data. One VS
// Code for all of them.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
	explorerMenu,
	explorerRow,
	openWithArbitraryUi,
	preview,
	previewShows,
	session
} from './harness.ts';

/** Builds a second of a 440 Hz tone, 16-bit mono WAV at 8 kHz. */
function toneWav(): Uint8Array {
	const rate = 8000;
	const b = Buffer.alloc(44 + rate * 2);
	b.write('RIFF', 0);
	b.writeUInt32LE(36 + rate * 2, 4);
	b.write('WAVEfmt ', 8);
	b.writeUInt32LE(16, 16);
	b.writeUInt16LE(1, 20);
	b.writeUInt16LE(1, 22);
	b.writeUInt32LE(rate, 24);
	b.writeUInt32LE(rate * 2, 28);
	b.writeUInt16LE(2, 32);
	b.writeUInt16LE(16, 34);
	b.write('data', 36);
	b.writeUInt32LE(rate * 2, 40);
	for (let i = 0; i < rate; i++)
		b.writeInt16LE(
			Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)),
			44 + i * 2
		);
	return b;
}

describe('sound and lyrics files', () => {
	const vs = session('sound', {
		files: {
			'tone.wav': toneWav(),
			'song.wav': toneWav(),
			'song.lrc':
				'[ti:Morning]\n[00:00.10]Wake up, the kettle sings\n[00:00.60]Light on the window\n',
			'clips/tone.wav': toneWav(),
			'take.json': '{ "title": "Take 1", "voice": "clips/tone.wav" }'
		},
		// sound-editor answers the question itself; once answered, it isn't asked again.
		askDefault: true
	});

	// First: the question comes with the first .wav opened in Arbitrary UI's editor.
	test('a sound file opens with Arbitrary UI as a player, which offers to open all of its kind', () =>
		vs.run('sound-editor', async ({ page, step }) => {
			await step('right-click tone.wav → Open With… → Arbitrary UI');
			await openWithArbitraryUi(page, 'tone.wav');

			await step(
				'the player, its waveform drawn from the file, and the quality check'
			);
			const view = preview(page);
			await view.getByRole('button', { name: 'Play', exact: true }).waitFor();
			await view.locator('.au-waveform').waitFor();
			await view.getByRole('button', { name: 'Check quality' }).waitFor();

			await step('asked once whether to open every .wav so: not now');
			const ask = page.locator('.notifications-toasts .notification-toast', {
				hasText: 'open every .wav file with Arbitrary UI from now on?'
			});
			await ask.waitFor();
			await ask.getByRole('button', { name: 'Not now' }).click();
			await ask.waitFor({ state: 'hidden' });
		}));

	test('a lyrics file opens from the Explorer; a sound file is not offered', () =>
		vs.run('lyrics', async ({ page, step }) => {
			await step(
				'right-click song.wav: no Open Arbitrary UI Preview to the Side'
			);
			await explorerRow(page, 'song.wav').click({ button: 'right' });
			await page.locator('.context-view .monaco-menu').waitFor();
			assert.equal(
				await page
					.locator('.context-view .action-label', {
						hasText: 'Open Arbitrary UI Preview to the Side'
					})
					.count(),
				0
			);
			await page.keyboard.press('Escape');

			await step(
				'right-click song.lrc → Open Arbitrary UI Preview to the Side'
			);
			await explorerMenu(
				page,
				'song.lrc',
				'Open Arbitrary UI Preview to the Side'
			);

			await step('the lyrics, line by line');
			const view = preview(page);
			await previewShows(view, 'Wake up, the kettle sings');
			await previewShows(view, 'Light on the window');
		}));

	test('a sound file beside the data plays in the preview: the host reads it', () =>
		vs.run('sound-beside', async ({ page, step }) => {
			await step(
				'right-click take.json → Open Arbitrary UI Preview to the Side'
			);
			await explorerMenu(
				page,
				'take.json',
				'Open Arbitrary UI Preview to the Side'
			);

			await step('the clip, read from beside it, drawn as a waveform');
			const view = preview(page);
			await previewShows(view, 'Take 1');
			await view.locator('.au-waveform').waitFor();
		}));

	// Last: it changes song.lrc.
	test("a song opened with Arbitrary UI sings its .lrc's lyrics, and follows edits to them", () =>
		vs.run('song-lyrics', async ({ page, step, folder }) => {
			await step('right-click song.wav → Open With… → Arbitrary UI');
			await openWithArbitraryUi(page, 'song.wav');

			await step('the lyrics from song.lrc beside it, as synchronized lyrics');
			const view = preview(page);
			const line = (text: string) =>
				view.locator('.au-lyrics .au-lyric', { hasText: text });
			await line('Wake up, the kettle sings').waitFor();
			await line('Light on the window').waitFor();

			await step('song.lrc changes on disk: the lyrics follow');
			writeFileSync(
				join(folder, 'song.lrc'),
				'[ti:Morning]\n[00:00.10]Wake up, the kettle sings\n[00:00.60]Steam on the window\n'
			);
			await line('Steam on the window').waitFor();
		}));
});
