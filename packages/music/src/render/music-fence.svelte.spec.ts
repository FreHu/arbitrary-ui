import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { install } from '@arbitrary-ui/viewer/plugins';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import type { WebMedia } from '@arbitrary-ui/viewer/render/context';
import '@arbitrary-ui/viewer/render/layout.css';
import { music } from '../viewer';
import NowPlaying from './NowPlaying.svelte';
import { player } from './player.svelte';
import { toneFile } from './wav-for-specs';
import { t } from '../i18n/index';
import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';

install(music);
afterEach(() => player.stop());

const tone = (seconds = 0.5) => toneFile(seconds, 0.1);

const folder: Record<string, Blob> = {
	'songs/01 Morning.wav': tone(),
	'songs/02 Afternoon.wav': tone(),
	'songs/03 Evening.wav': tone(4),
	// Brighter as the spectrum's first columns get louder: lit only once the sound reaches it.
	'songs/glow.frag': new Blob([
		'void mainImage(out vec4 c, in vec2 p) {\n'
			+ '\tfloat level = texture(iChannel0, vec2(0.02, 0.25)).x;\n'
			+ '\tc = vec4(level, 0.5 + 0.5 * sin(iTime), 1.0, 1.0);\n'
			+ '}\n'
	]),
	'songs/broken.frag': new Blob([
		'void mainImage(out vec4 c, in vec2 p) {\n'
			+ '\tc = vec4(1.0);\n'
			+ '\tc.r = notDeclared;\n'
			+ '}\n'
	]),
	'songs/02 Afternoon.lrc': new Blob([
		'[00:00.00]The sun is high\n[00:00.20]over the harbour'
	]),
	'lyrics/morning.lrc': new Blob([
		'[00:00.00]Light on the water\n[00:00.30]and nobody up'
	])
};
const asked: string[] = [];

async function show(markdown: string, webMedia?: WebMedia) {
	await page.viewport(1200, 900);
	asked.length = 0;
	await render(Preview, {
		value: parseMarkdown(markdown),
		localFile: (path: string) => {
			asked.push(path);
			return Promise.resolve(folder[path]);
		},
		webMedia
	});
}
const block = (...lines: string[]) =>
	`# Notes\n\n\`\`\`music\n${lines.join('\n')}\n\`\`\`\n`;

/** Counts how often a song's whole bytes are read. At the top level: Svelte compiles this file, and warns of a class declared inside a function. */
class Counted extends Blob {
	reads = 0;
	override arrayBuffer() {
		this.reads++;
		return super.arrayBuffer();
	}
}

describe('a music block in markdown', () => {
	it('draws its waveform again, as the markdown is edited, without reading the song again', async () => {
		await page.viewport(1200, 900);
		const song = new Counted([await tone(1).arrayBuffer()]);
		const localFile = (path: string) =>
			Promise.resolve(path === 'night.wav' ? song : undefined);
		const doc = (words: string) =>
			parseMarkdown(`${words}\n\n${block('night.wav')}`);
		const { rerender } = await render(Preview, {
			value: doc('First draft'),
			localFile
		});
		await expect
			.poll(() => document.querySelector('.au-music .au-waveform'))
			.toBeTruthy();
		const before = song.reads;
		const drawn = document.querySelector('.au-music .au-waveform');

		await rerender({ value: doc('Second draft') });
		await expect
			.poll(() => document.querySelector('.au-music .au-waveform'))
			.not.toBe(drawn);
		await expect
			.poll(() => document.querySelector('.au-music .au-waveform'))
			.toBeTruthy();
		expect(song.reads).toBe(before);
	});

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
		await page.getByRole('button', { name: t('music.play') }).click();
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
			.toBe(t('music.pause'));
	});

	it('plays one song in the text, named by its file, its lyrics from the .lrc beside it sung under it', async () => {
		await show(block('songs/02 Afternoon.wav'));
		await expect
			.poll(() => document.querySelector('.au-music .title')?.textContent)
			.toBe('02 Afternoon');
		expect(document.querySelector('.au-playlist')).toBeNull();
		await page.getByRole('button', { name: t('music.play') }).click();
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
		// The song's player loads apart from the list (lazy.ts).
		await expect
			.poll(() => document.querySelector('.au-music .au-audio'))
			.not.toBeNull();
		// In the text's column, narrower than the page: the song keeps its width, the list goes
		// above it, and the page's own list style stays out of the song list.
		const song = document.querySelector('.au-music .au-audio')!;
		const list = document.querySelector<HTMLElement>('.au-music .au-tracks')!;
		expect(song.getBoundingClientRect().width).toBeGreaterThan(400);
		expect(list.getBoundingClientRect().bottom).toBeLessThan(
			song.getBoundingClientRect().top
		);
		expect(getComputedStyle(list).listStyleType).toBe('none');
	});

	it('plays, pauses and steps through the songs from over their list', async () => {
		await show(block('songs/01 Morning.wav', 'songs/03 Evening.wav'));
		const controls = page.getByRole('group', { name: t('music.bar.label') });
		const current = () =>
			document
				.querySelector('.au-music .au-track[aria-current] .title')
				?.textContent?.trim();
		await expect.poll(current).toBe('01 Morning');
		await controls.getByRole('button', { name: t('music.bar.next') }).click();
		await expect.poll(current).toBe('03 Evening');
		await expect.poll(() => !player.el.paused || null).toBeTruthy();
		await expect
			.element(controls.getByRole('button', { name: t('music.bar.next') }))
			.toBeDisabled();
		await controls.getByRole('button', { name: t('music.pause') }).click();
		await expect.poll(() => player.el.paused).toBe(true);
	});

	it('scrolls a long album in its own box above the song, the one playing kept in view', async () => {
		const album = Array.from(
			{ length: 16 },
			(_, i) => `album/${String(i + 1).padStart(2, '0')}.wav`
		);
		const one = tone();
		await page.viewport(1200, 900);
		await render(Preview, {
			value: parseMarkdown(block(...album)),
			localFile: (path: string) =>
				Promise.resolve(path.startsWith('album/') ? one : undefined)
		});
		const list = await expect
			.poll(() => document.querySelectorAll('.au-music .au-track').length)
			.toBe(16)
			.then(() => document.querySelector<HTMLElement>('.au-music .au-tracks')!);
		const song = document.querySelector('.au-music .au-audio')!;
		// Its box ends well before sixteen rows would, and the song follows close under it.
		expect(list.clientHeight).toBeLessThan(list.scrollHeight);
		expect(song.getBoundingClientRect().top).toBeLessThan(700);

		list.scrollTop = list.scrollHeight;
		list.querySelectorAll<HTMLButtonElement>('.au-track')[15].click();
		list.scrollTop = 0;
		// The last one playing: the list brings it back into view.
		await expect.poll(() => list.scrollTop).toBeGreaterThan(0);
	});

	it('names as skipped what is neither a sound in the folder nor one on the web, never asking for it', async () => {
		const others = [
			'notes.txt',
			'C:\\Music\\a.mp3',
			'http://music.example.invalid/plain.mp3'
		];
		await show(block('songs/01 Morning.wav', ...others));
		await expect
			.poll(() => document.querySelector('.au-music .skipped')?.textContent)
			.toContain(
				t('music.fence.skipped', {
					lines: new Intl.ListFormat('en', { type: 'conjunction' }).format(
						others
					)
				})
			);
		expect(asked).not.toContain('C:\\Music\\a.mp3');
		expect(asked.some((p) => p.includes('example.invalid'))).toBe(false);
	});

	it('of links to pages alone stays code', async () => {
		await show(block('https://example.invalid/about.html'));
		await expect
			.poll(() => document.querySelector('figure.au-fence pre')?.textContent)
			.toContain('https://example.invalid/about.html');
		expect(document.querySelector('.au-music')).toBeNull();
	});
});

describe('a music block with a song on the web', () => {
	const url = 'https://music.example.invalid/songs/Night%20Drive.mp3';
	/** Holds what the web app and VS Code hand the viewer: the reader's own setting. */
	function web(on = false) {
		return {
			on,
			turned: 0,
			turnOn() {
				this.on = true;
				this.turned++;
			}
		};
	}
	const waits = () => document.querySelector('.au-music .au-web-songs');
	afterEach(() => {
		// A dialog a failed test left open would cover the next one's buttons.
		document.querySelectorAll('dialog').forEach((d) => d.remove());
	});

	it('shows it named by its file, says why it waits, and loads nothing until the reader agrees', async () => {
		await show(block(url), web());
		await expect
			.poll(() => document.querySelector('.au-music .title')?.textContent)
			.toBe('Night Drive');
		expect(waits()?.textContent).toContain(
			t('music.fence.webWaits', {
				hosts: 'music.example.invalid',
				count: 1
			})
		);
		expect(document.querySelector('.au-music .skipped')).toBeNull();
		expect(asked.some((p) => p.includes('example.invalid'))).toBe(false);
		expect(player.el.getAttribute('src')).toBeNull();

		await page.getByRole('button', { name: t('music.play') }).click();
		const dialog = page.getByRole('dialog', {
			name: appT('webMedia.title', { host: 'music.example.invalid' })
		});
		await expect.element(dialog).toBeVisible();
		await dialog.getByRole('button', { name: appT('webMedia.cancel') }).click();
		await expect.poll(() => document.querySelector('dialog')).toBeNull();
		expect(player.el.getAttribute('src')).toBeNull();

		await page.getByRole('button', { name: t('music.play') }).click();
		await page
			.getByRole('button', { name: appT('webMedia.once', { kind: 'sound' }) })
			.click();
		await expect.poll(() => player.el.getAttribute('src')).toBe(url);
		expect(asked.some((p) => p.includes('example.invalid'))).toBe(false);
	});

	it('offers to load from the web always, which the host keeps', async () => {
		const media = web();
		await show(block(url), media);
		await expect.poll(waits).toBeTruthy();
		await page.getByRole('button', { name: appT('webMedia.always') }).click();
		expect(media.turned).toBe(1);
	});

	it('with web media on, plays without asking and says nothing of waiting', async () => {
		await show(block(url), web(true));
		await expect
			.poll(() => document.querySelector('.au-music .title')?.textContent)
			.toBe('Night Drive');
		expect(waits()).toBeNull();
		await page.getByRole('button', { name: t('music.play') }).click();
		await expect.poll(() => player.el.getAttribute('src')).toBe(url);
		expect(document.querySelector('dialog')).toBeNull();
	});

	it('lists it in a playlist beside the songs in the folder', async () => {
		await show(block('songs/01 Morning.wav', url), web());
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-music .au-track .title')].map((e) =>
					e.textContent?.trim()
				)
			)
			.toEqual(['01 Morning', 'Night Drive']);
		expect(waits()).toBeTruthy();
		expect(asked.some((p) => p.includes('example.invalid'))).toBe(false);
	});
});

describe("a music block's visualizer", () => {
	afterEach(() => localStorage.clear());

	/** Plays the block's song and picks its visualizer, named by its file, over the picture. */
	async function pickShader(name: string) {
		await page.getByRole('button', { name: t('music.play') }).click();
		await expect
			.poll(() => document.querySelector('.au-music .au-sound-picture'))
			.toBeTruthy();
		const button = [
			...document.querySelectorAll<HTMLButtonElement>('.au-music .kind')
		].find((b) => b.textContent?.trim() === name)!;
		button.click();
	}

	it('draws a shader beside the song with the sound handed to it', async () => {
		await show(block('songs/03 Evening.wav', 'songs/glow.frag'));
		await pickShader('glow');
		const canvas = await expect
			.poll(() =>
				document.querySelector<HTMLCanvasElement>('.au-shader canvas')
			)
			.toBeTruthy()
			.then(() =>
				document.querySelector<HTMLCanvasElement>('.au-shader canvas')!
			);
		expect(document.querySelector('.au-shader .problem')).toBeNull();
		// Its blue channel is always full; its red follows the bass, so it moves once the sound plays.
		const pixel = () => {
			const copy = document.createElement('canvas');
			copy.width = canvas.width;
			copy.height = canvas.height;
			const g = copy.getContext('2d')!;
			g.drawImage(canvas, 0, 0);
			return [...g.getImageData(copy.width >> 1, copy.height >> 1, 1, 1).data];
		};
		await expect.poll(() => pixel()[2]).toBe(255);
		await expect.poll(() => pixel()[0]).toBeGreaterThan(0);
		// What it costs, measured while it plays.
		await expect
			.poll(() => document.querySelector('.au-shader-fps')?.textContent?.trim())
			.toMatch(/^[1-9]\d* fps · \d+ × \d+$/);
	});

	it("says where a shader doesn't compile, by its own line", async () => {
		await show(block('songs/03 Evening.wav', 'songs/broken.frag'));
		await pickShader('broken');
		await expect
			.poll(() => document.querySelector('.au-shader .problem')?.textContent)
			.toContain(t('music.shader.compile', { name: 'broken' }));
		expect(
			document.querySelector('.au-shader .problem pre')?.textContent
		).toMatch(/\b0?:?3:.*notDeclared/);
	});

	it("is there for each of a playlist's tracks", async () => {
		await show(
			block('songs/01 Morning.wav', 'songs/03 Evening.wav', 'songs/glow.frag')
		);
		await expect
			.poll(() => document.querySelectorAll('.au-music .au-track').length)
			.toBe(2);
		// The play over the list of songs, not the track's own.
		await page
			.getByRole('group', { name: t('music.bar.label') })
			.getByRole('button', { name: t('music.play') })
			.click();
		await expect
			.poll(() => document.querySelector('.au-music .au-sound-picture'))
			.toBeTruthy();
		[...document.querySelectorAll<HTMLButtonElement>('.au-music .kind')]
			.find((b) => b.textContent?.trim() === 'glow')!
			.click();
		await expect
			.poll(() => document.querySelector('.au-music .au-shader canvas'))
			.toBeTruthy();
		// The next track keeps the picked visualizer.
		await page.getByRole('button', { name: /Evening/ }).click();
		await expect
			.poll(
				() =>
					document.querySelector('.au-music .au-track[aria-current] .title')
						?.textContent
			)
			.toContain('Evening');
		await expect
			.poll(() => document.querySelector('.au-music .au-shader canvas'))
			.toBeTruthy();
		expect(document.querySelector('.au-music .au-shader .problem')).toBeNull();
	});

	it('is a line of the block, not one it skips', async () => {
		await show(block('songs/03 Evening.wav', 'songs/glow.frag'));
		await expect
			.poll(() => document.querySelector('.au-music .title')?.textContent)
			.toBeTruthy();
		expect(document.querySelector('.au-music .skipped')).toBeNull();
	});
});
