// Formats beyond JSON, opened from the Explorer as the web app's sidebar opens them, and text
// that is in no file yet: the web app's paste.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
	example,
	explorerMenu,
	explorerRow,
	headings,
	preview,
	previewShows,
	runCommand,
	withVSCode
} from './harness.ts';

const notes = `---
title: Release notes
version: 2.4.0
---

# What changed

| Area   | Change              |
| ------ | ------------------- |
| Export | Pages open offline  |
| Tables | Columns pin to edge |
`;

test('a markdown file opens from the Explorer: front matter as fields, its table as a table', () =>
	withVSCode(
		'markdown',
		{ files: { 'notes.md': notes } },
		async ({ page, step }) => {
			await step(
				'right-click notes.md → Open Arbitrary UI Preview to the Side'
			);
			await explorerMenu(
				page,
				'notes.md',
				'Open Arbitrary UI Preview to the Side'
			);

			await step('the front matter, the heading, and the table');
			const view = preview(page);
			await previewShows(view, 'Release notes');
			await previewShows(view, 'What changed');
			assert.deepEqual(await headings(view), ['Area', 'Change']);
		}
	));

test("a markdown file opens with Arbitrary UI from Open With…, beside VS Code's preview", () =>
	withVSCode(
		'markdown-editor',
		{ files: { 'notes.md': notes } },
		async ({ page, step }) => {
			await step('right-click notes.md → Open With… → Arbitrary UI');
			await explorerMenu(page, 'notes.md', 'Open With...');
			await page
				.locator('.quick-input-list .monaco-list-row', {
					has: page.getByText('Arbitrary UI', { exact: true })
				})
				.first()
				.click();

			await step('the front matter, the heading, and the table');
			const view = preview(page);
			await previewShows(view, 'Release notes');
			assert.deepEqual(await headings(view), ['Area', 'Change']);
		}
	));

const square = (fill: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${fill}"/></svg>`;

test("a markdown file's images in the workspace folder show: beside it, up with .., from the root with /", () =>
	withVSCode(
		'markdown-images',
		{
			files: {
				'docs/guide.md':
					'# Guide\n\n![Beside](img/flow.svg) ![Up](../assets/logo.svg) ![Root](/assets/my%20logo.svg) ![Gone](none.svg)\n',
				'docs/img/flow.svg': square('green'),
				'assets/logo.svg': square('orange'),
				'assets/my logo.svg': square('purple')
			}
		},
		async ({ page, step }) => {
			await step(
				'right-click guide.md → Open Arbitrary UI Preview to the Side'
			);
			await explorerRow(page, 'docs').click();
			await explorerMenu(
				page,
				'guide.md',
				'Open Arbitrary UI Preview to the Side'
			);

			await step('three images read from the folder; the missing one says so');
			const view = preview(page);
			await previewShows(view, 'Missing image: Gone');
			for (const name of ['Beside', 'Up', 'Root'])
				await view
					.getByRole('img', { name, exact: true })
					.and(view.locator('[src^="blob:"]'))
					.waitFor({ timeout: 20_000 });
		}
	));

test('a lyrics file opens from the Explorer; a sound file is not offered', () =>
	withVSCode(
		'lyrics',
		{
			files: {
				'song.lrc':
					'[ti:Morning]\n[00:01.00]Wake up, the kettle sings\n[00:04.50]Light on the window\n',
				'song.wav': 'RIFF'
			}
		},
		async ({ page, step }) => {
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
		}
	));

/** A second of a 440 Hz tone, 16-bit mono WAV at 8 kHz. */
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

test('a sound file opens with Arbitrary UI as a player, which offers to open all of its kind', () =>
	withVSCode(
		'sound-editor',
		{ files: { 'tone.wav': toneWav() }, askDefault: true },
		async ({ page, step }) => {
			await step('right-click tone.wav → Open With… → Arbitrary UI');
			await explorerMenu(page, 'tone.wav', 'Open With...');
			await page
				.locator('.quick-input-list .monaco-list-row', {
					has: page.getByText('Arbitrary UI', { exact: true })
				})
				.first()
				.click();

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
		}
	));

test("a song opened with Arbitrary UI sings its .lrc's lyrics, and follows edits to them", () =>
	withVSCode(
		'song-lyrics',
		{
			files: {
				'song.wav': toneWav(),
				'song.lrc':
					'[ti:Morning]\n[00:00.10]Wake up, the kettle sings\n[00:00.60]Light on the window\n'
			}
		},
		async ({ page, step, folder }) => {
			await step('right-click song.wav → Open With… → Arbitrary UI');
			await explorerMenu(page, 'song.wav', 'Open With...');
			await page
				.locator('.quick-input-list .monaco-list-row', {
					has: page.getByText('Arbitrary UI', { exact: true })
				})
				.first()
				.click();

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
		}
	));

test('a sound file beside the data plays in the preview: the host reads it', () =>
	withVSCode(
		'sound-beside',
		{
			files: {
				'clips/tone.wav': toneWav(),
				'take.json': '{ "title": "Take 1", "voice": "clips/tone.wav" }'
			}
		},
		async ({ page, step }) => {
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
		}
	));

test('JSON pasted into a new, unsaved editor previews, as pasting into the web app does', () =>
	withVSCode('untitled', {}, async ({ page, step, replaceText }) => {
		await step('a new editor (Ctrl+N), JSON pasted in');
		await page.keyboard.press('Control+N');
		await page.locator('.tab.active', { hasText: 'Untitled-1' }).waitFor();
		await replaceText(
			JSON.stringify([
				{ sku: 'A-1', price: 10 },
				{ sku: 'B-2', price: 20 }
			])
		);

		await step(
			'Open Arbitrary UI Preview to the Side from the Command Palette'
		);
		await runCommand(page, 'Open Arbitrary UI Preview to the Side');

		await step('a table of the pasted rows');
		const view = preview(page);
		assert.deepEqual(await headings(view), ['SKU', 'Price']);
		await previewShows(view, 'B-2');

		// It has no saved text to wait for: the preview follows what's typed.
		await step('paste other rows: the preview follows, with nothing to save');
		await page
			.locator('.editor-group-container')
			.first()
			.locator('.tab')
			.click();
		await replaceText(JSON.stringify([{ sku: 'C-3', price: 30 }]));
		await previewShows(view, 'C-3');
	}));

test('a table in the preview sorts by a column, as in the web app', () =>
	withVSCode(
		'sort',
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step(
				'right-click 01-orders.json → Open Arbitrary UI Preview to the Side'
			);
			await explorerRow(page, '01-tables').click();
			await explorerMenu(
				page,
				'01-orders.json',
				'Open Arbitrary UI Preview to the Side'
			);
			const view = preview(page);
			await previewShows(view, 'ORD-202600001');

			await step(
				'click the Amount heading twice: each currency together, largest first'
			);
			const table = view.locator('.au-table').first();
			const amount = table
				.locator(':scope > thead th', { hasText: /^\s*Amount\s*$/ })
				.locator('.au-th-sort');
			await amount.click();
			await amount.click();

			const column = (key: string) =>
				table.locator(`:scope > tbody td[data-key="${key}"]`).allInnerTexts();
			const amounts = await column('amount');
			const currencies = (await column('currency')).map((c) => c.trim());
			const numbers = amounts.map((a) => Number(a.replace(/[^\d.]/g, '')));
			assert.ok(numbers.length > 2, amounts.join(' | '));
			// Money in several currencies sorts by currency, then by amount (as sort.spec.ts says).
			const runs = currencies.filter((c, i) => c !== currencies[i - 1]);
			assert.deepEqual(runs, [...new Set(currencies)], currencies.join(' | '));
			for (const c of runs) {
				const own = numbers.filter((_, i) => currencies[i] === c);
				assert.deepEqual(
					own,
					[...own].sort((a, b) => b - a),
					c
				);
			}
		}
	));
