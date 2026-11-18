import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { base64ToBytes } from '@arbitrary-ui/core/infer/base64';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { install } from '@arbitrary-ui/viewer/plugins';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { music } from '../viewer';
import NowPlaying from './NowPlaying.svelte';
import { player } from './player.svelte';
import { wavUri } from './wav-for-specs';

install(music);
afterEach(() => player.stop());

const tone = (seconds = 0.5) => {
	const rate = 8000;
	const uri = wavUri(
		Array.from(
			{ length: rate * seconds },
			(_, i) => 0.1 * Math.sin((2 * Math.PI * 440 * i) / rate)
		),
		rate,
		8
	);
	return new Blob([base64ToBytes(uri.split(',')[1])], { type: 'audio/wav' });
};

const folder: Record<string, Blob> = {
	'songs/01 Morning.wav': tone(),
	'songs/02 Afternoon.wav': tone(),
	'songs/03 Evening.wav': tone(4),
	'songs/02 Afternoon.lrc': new Blob([
		'[00:00.00]The sun is high\n[00:00.20]over the harbour'
	]),
	'lyrics/morning.lrc': new Blob([
		'[00:00.00]Light on the water\n[00:00.30]and nobody up'
	])
};
const asked: string[] = [];

async function show(markdown: string) {
	await page.viewport(1200, 900);
	asked.length = 0;
	await render(Preview, {
		value: parseMarkdown(markdown),
		localFile: (path: string) => {
			asked.push(path);
			return Promise.resolve(folder[path]);
		}
	});
}
const block = (...lines: string[]) =>
	`# Notes\n\n\`\`\`music\n${lines.join('\n')}\n\`\`\`\n`;

describe('a music block in markdown', () => {
	it('plays on while the markdown around it is edited', async () => {
		await page.viewport(1200, 900);
		// The status bar's player, which the web app shows: with none, the song stops with its page.
		await render(NowPlaying);
		const localFile = (path: string) => Promise.resolve(folder[path]);
		const doc = (words: string) =>
			parseMarkdown(`${words}\n\n${block('songs/03 Evening.wav')}`);
		const { rerender } = await render(Preview, {
			value: doc('First draft'),
			localFile
		});
		await page.getByRole('button', { name: 'Play' }).click();
		await expect.poll(() => player.playback.time).toBeGreaterThan(0.3);
		const before = player.playback.time;

		await rerender({ value: doc('Second draft, longer') });
		await expect
			.poll(() => document.querySelector('.au-markdown, .au-root')?.textContent)
			.toContain('Second draft');
		expect(player.el.paused).toBe(false);
		expect(player.playback.time).toBeGreaterThanOrEqual(before);
		// The block drawn again shows the song playing, not one of its own stopped.
		await expect
			.poll(() =>
				document
					.querySelector('.au-music .au-audio button')
					?.getAttribute('aria-label')
			)
			.toBe('Pause');
	});

	it('plays one song in the text, named by its file, its lyrics from the .lrc beside it sung under it', async () => {
		await show(block('songs/02 Afternoon.wav'));
		await expect
			.poll(() => document.querySelector('.au-music .title')?.textContent)
			.toBe('02 Afternoon');
		expect(document.querySelector('.au-playlist')).toBeNull();
		await page.getByRole('button', { name: 'Play' }).click();
		await expect
			.poll(() => document.querySelector('.au-music .au-sung')?.textContent)
			.toMatch(/The sun is high|over the harbour/);
		// Not named in the block: only the line being sung, not the whole list.
		expect(document.querySelector('.au-music .au-lyrics')).toBeNull();
	});

	it('shows the lyrics it names in full beside their song, a click on a line playing from there', async () => {
		await show(block('songs/01 Morning.wav', 'lyrics/morning.lrc'));
		const lines = () =>
			[...document.querySelectorAll('.au-music .au-lyric .words')].map((w) =>
				w.textContent?.trim()
			);
		await expect.poll(lines).toEqual(['Light on the water', 'and nobody up']);
		await page.getByRole('button', { name: '0 seconds' }).nth(1).click();
		await expect
			.poll(() => document.querySelector('.au-music .au-sung')?.textContent)
			.toContain('and nobody up');
	});

	it('shows lyrics named alone as their lines, nothing to play from', async () => {
		await show(block('lyrics/morning.lrc'));
		await expect
			.poll(() => document.querySelectorAll('.au-music .au-lyric').length)
			.toBe(2);
		expect(
			document.querySelector<HTMLButtonElement>('.au-music .au-lyric button')!
				.disabled
		).toBe(true);
	});

	it('lists several songs as a playlist', async () => {
		await show(block('songs/01 Morning.wav', 'songs/02 Afternoon.wav'));
		await expect
			.poll(() => document.querySelectorAll('.au-music .au-track').length)
			.toBe(2);
	});

	it('plays only files in the opened folder: a link is named as skipped, never asked for', async () => {
		await show(block('songs/01 Morning.wav', 'https://example.com/song.mp3'));
		await expect
			.poll(() => document.querySelector('.au-music .skipped')?.textContent)
			.toContain('https://example.com/song.mp3');
		expect(asked.some((p) => p.includes('example.com'))).toBe(false);
	});

	it('of links alone stays code', async () => {
		await show(block('https://example.com/song.mp3'));
		await expect
			.poll(() => document.querySelector('figure.au-fence pre')?.textContent)
			.toContain('https://example.com/song.mp3');
		expect(document.querySelector('.au-music')).toBeNull();
	});
});
