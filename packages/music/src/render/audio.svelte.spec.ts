import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { install } from '@arbitrary-ui/viewer/plugins';
import { music } from '../viewer';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

install(music);

/** A short 8-bit mono WAV of a tone, as a data: URI. */
function toneWav(): string {
	const rate = 8000;
	const n = rate / 4;
	const b = new Uint8Array(44 + n);
	const v = new DataView(b.buffer);
	const ascii = (at: number, s: string) =>
		[...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
	ascii(0, 'RIFF');
	v.setUint32(4, 36 + n, true);
	ascii(8, 'WAVEfmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true);
	v.setUint16(22, 1, true);
	v.setUint32(24, rate, true);
	v.setUint32(28, rate, true);
	v.setUint16(32, 1, true);
	v.setUint16(34, 8, true);
	ascii(36, 'data');
	v.setUint32(40, n, true);
	for (let i = 0; i < n; i++)
		b[44 + i] =
			128 + Math.round(100 * Math.sin((2 * Math.PI * 440 * i) / rate));
	return `data:audio/wav;base64,${btoa(String.fromCharCode(...b))}`;
}

describe('a sound in the data', () => {
	it('that is the whole document, or a top-level field of it, takes the page; one deeper stays compact', async () => {
		await page.viewport(1400, 1000);
		const { unmount } = await render(Preview, { value: toneWav() });
		await expect
			.poll(() => document.querySelector('.au-audio .au-waveform'))
			.toBeTruthy();
		const stage = document.querySelector<HTMLElement>('.au-audio')!;
		expect(stage.getBoundingClientRect().width).toBeGreaterThan(600);
		await unmount();

		await render(Preview, {
			value: { album: { title: 'Tone', sound: toneWav() } }
		});
		await expect
			.poll(() => document.querySelector('.au-audio .au-waveform'))
			.toBeTruthy();
		expect(
			document.querySelector('.au-audio')!.getBoundingClientRect().width
		).toBeLessThan(500);
	});
});

describe("a playing sound's picture", () => {
	it('switches between the spectrogram and the visualizations, the same for every player', async () => {
		localStorage.clear();
		await page.viewport(1400, 1000);
		const { unmount } = await render(Preview, { value: toneWav() });
		await page.getByRole('button', { name: 'Play' }).click();
		await expect
			.poll(() => document.querySelector('.au-spectrogram'))
			.toBeTruthy();
		await page.getByRole('button', { name: 'Tunnel', exact: true }).click();
		await expect
			.poll(
				() =>
					document.querySelector<HTMLElement>('.au-visualizer')?.dataset.visual
			)
			.toBe('tunnel');
		expect(document.querySelector('.au-spectrogram')).toBeNull();
		await unmount();

		await render(Preview, { value: toneWav() });
		await page.getByRole('button', { name: 'Play' }).click();
		await expect
			.poll(
				() =>
					document.querySelector<HTMLElement>('.au-visualizer')?.dataset.visual
			)
			.toBe('tunnel');
		localStorage.clear();
	});
});

describe('a full-screen picture', () => {
	it('fills the screen, named by the song, with its lyrics sung over it', async () => {
		await page.viewport(1400, 800);
		await render(Preview, {
			value: {
				title: 'Tone',
				artist: 'Sine',
				sound: toneWav(),
				lyrics: '[00:00.00]First line\n[00:00.10]Second line'
			}
		});
		await page.getByRole('button', { name: 'Play' }).click();
		await page.getByRole('button', { name: 'Full screen' }).click();
		await expect
			.poll(() =>
				document.fullscreenElement?.classList.contains('au-sound-picture')
			)
			.toBe(true);
		const picture = document.fullscreenElement!;
		await expect.poll(() => picture.textContent).toContain('Tone · Sine');
		await expect
			.poll(() => picture.querySelector('.au-sung-full')?.textContent)
			.toMatch(/Second line|First line/);
		await page.getByRole('button', { name: 'Exit full screen' }).click();
		await expect.poll(() => document.fullscreenElement).toBeNull();
	});
});

describe('a playlist', () => {
	it('plays its track across the page, a click plays another, and the next starts when one ends', async () => {
		await page.viewport(1400, 1000);
		await render(Preview, {
			value: [
				{
					sound: toneWav(),
					title: 'First',
					artist: 'Tone',
					duration: 0.25
				},
				{
					sound: toneWav(),
					title: 'Second',
					duration: 0.25
				},
				{
					sound: toneWav(),
					title: 'Third',
					duration: 0.25
				}
			],
			hints: { $: { view: 'playlist' } }
		});
		const tracks = () =>
			[...document.querySelectorAll('.au-track')].map((b) => ({
				title: b.querySelector('.truncate')?.textContent?.trim(),
				current: b.hasAttribute('aria-current')
			}));
		await expect.poll(() => tracks().length).toBe(3);
		expect(document.querySelector('.au-playlist')?.textContent).toContain(
			'3 songs · 0:00'
		);
		expect(
			document.querySelector('.au-audio')!.getBoundingClientRect().width
		).toBeGreaterThan(600);
		expect(document.querySelectorAll('audio')).toHaveLength(1);

		await page.getByRole('button', { name: /Second/ }).click();
		expect(tracks()[1].current).toBe(true);
		// Second plays, ends, and Third follows on its own.
		await expect.poll(() => tracks()[2].current, { timeout: 3000 }).toBe(true);
		await expect
			.poll(() => !document.querySelector('audio')!.paused || null)
			.toBeTruthy();
	});
});

describe('paths to files beside the data', () => {
	const DOT =
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
	const bytes = (b64: string) =>
		Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
	const folder: Record<string, Blob> = {
		'img/dot.png': new Blob([bytes(DOT)], { type: 'image/png' }),
		'clips/tone.wav': new Blob([bytes(toneWav().split(',')[1])], {
			type: 'audio/wav'
		})
	};
	const value = {
		photo: 'img/dot.png',
		voice: 'clips/tone.wav',
		gone: 'clips/missing.mp3'
	};

	it('show and play what the opened folder holds, and say what it lacks', async () => {
		await page.viewport(1400, 1000);
		await render(Preview, {
			value,
			localFile: (path: string) => Promise.resolve(folder[path])
		});
		await expect
			.poll(
				() => document.querySelector<HTMLImageElement>('.au-image img')?.src
			)
			.toMatch(/^blob:/);
		// Read from the folder, so it's drawn as audio in the data is.
		await expect
			.poll(() => document.querySelectorAll('.au-audio .au-waveform').length)
			.toBe(1);
		const captions = [
			...document.querySelectorAll<HTMLElement>('.au-audio .truncate')
		];
		const gone = captions.find((c) => c.textContent?.includes('missing.mp3'))!;
		await expect
			.poll(() => gone.textContent)
			.toContain('not in the opened folder');
		expect(gone.dataset.tooltip).toMatch(
			/^clips\/missing\.mp3 isn't in the opened folder/
		);
	});

	it('stay paths, saying why, with no folder to read them from', async () => {
		await render(Preview, { value });
		await expect
			.poll(
				() =>
					document.querySelector<HTMLElement>('.au-image-local')?.dataset
						.tooltip
			)
			.toMatch(/^img\/dot\.png isn't in the opened folder/);
		expect(document.querySelector('.au-image img')).toBeNull();
	});
});

describe('synchronized lyrics', () => {
	const lrc = '[00:00.05]<00:00.05>first <00:00.10>line\n[00:00.15]second line';

	it('beside a sound list their lines by time, and a click plays from there', async () => {
		await page.viewport(1400, 1000);
		await render(Preview, { value: { sound: toneWav(), lyrics: lrc } });
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-lyric')].map((l) => {
					// What shows; a screen reader hears each time as a length.
					const shown = l.cloneNode(true) as Element;
					shown.querySelectorAll('.sr-only').forEach((s) => s.remove());
					return shown.textContent?.replace(/\s+/g, ' ').trim();
				})
			)
			.toEqual(['0:00 first line', '0:00 second line']);
		const audio = document.querySelector('audio')!;
		await page.getByRole('button', { name: '0 seconds' }).nth(1).click();
		await expect.poll(() => audio.currentTime).toBeGreaterThanOrEqual(0.15);
		// Under the waveform, the line being sung.
		await expect
			.poll(() => document.querySelector('.au-audio .au-sung')?.textContent)
			.toContain('second line');
	});

	it('keep the line being sung in the middle of their list, never scrolling the page', async () => {
		// Narrow, so the lyrics stack under the player, past the bottom of the window.
		await page.viewport(900, 500);
		const many = Array.from(
			{ length: 40 },
			(_, i) => `[00:00.${String(i * 5).padStart(3, '0')}]Line ${i + 1}`
		).join('\n');
		await render(Preview, { value: { sound: toneWav(), lyrics: many } });
		await page.getByRole('button', { name: 'Play' }).click();
		const list = document.querySelector<HTMLElement>('.au-lyrics')!;
		await expect.poll(() => list.scrollTop).toBeGreaterThan(0);
		await new Promise((r) => setTimeout(r, 500));
		const scrolled = [];
		for (let e = list.parentElement; e; e = e.parentElement)
			if (e.scrollTop) scrolled.push(e.tagName);
		expect([scrolled, window.scrollY]).toEqual([[], 0]);
	});

	it('go with their song: the next song in the same place, without lyrics, shows none', async () => {
		await page.viewport(1400, 1000);
		const { rerender } = await render(Preview, {
			value: { sound: toneWav(), lyrics: lrc }
		});
		await expect
			.poll(() => document.querySelector('.au-audio .au-sung'))
			.toBeTruthy();
		await rerender({ value: { sound: toneWav(), title: 'Next' } });
		await expect.poll(() => document.querySelector('.au-lyrics')).toBeNull();
		await page.getByRole('button', { name: 'Play' }).click();
		await expect
			.poll(() => document.querySelector('audio')!.currentTime)
			.toBeGreaterThan(0.12);
		expect(document.querySelector('.au-sung')).toBeNull();
	});

	it('another sound in the same place gets a player of its own, its time from the start', async () => {
		const { rerender } = await render(Preview, {
			value: { sound: toneWav() }
		});
		await page.getByRole('button', { name: 'Play' }).click();
		await expect.poll(() => document.querySelector('audio')!.ended).toBe(true);
		const first = document.querySelector('audio');
		// A different sound: the same tone a sample shorter.
		const other = toneWav().replace(/.{4}$/, 'AAA=');
		await rerender({ value: { sound: other } });
		await expect.poll(() => document.querySelector('audio')).not.toBe(first);
		expect(document.querySelector('audio')!.currentTime).toBe(0);
	});

	it('in a .lrc file alone list their lines, nothing to play from', async () => {
		await render(Preview, { value: parseResponse(lrc, 'song.lrc').value });
		await expect
			.poll(() => document.querySelectorAll('.au-lyric').length)
			.toBe(2);
		expect(
			document.querySelector<HTMLButtonElement>('.au-lyric button')!.disabled
		).toBe(true);
	});

	it('in a table cell read as how many lines they have', async () => {
		// A song's worth of lines, as lrclib's syncedLyrics holds them.
		const song = Array.from(
			{ length: 12 },
			(_, i) =>
				`[00:${String(i * 4).padStart(2, '0')}.00]Line number ${i + 1} of the song`
		).join('\n');
		await render(Preview, {
			value: [
				{ song: 'A', syncedLyrics: song },
				{ song: 'B', syncedLyrics: song }
			]
		});
		await expect
			.poll(() => document.querySelector('.au-table')?.textContent)
			.toContain('Lyrics · 12 lines');
		expect(document.querySelector('.au-lyrics')).toBeNull();
	});
});

describe('a sound that will not play', () => {
	it('says so in its caption, with why in the tooltip, instead of doing nothing', async () => {
		// WAV by its type, but not a WAV the browser can read.
		await render(Preview, {
			value: {
				sound: `data:audio/wav;base64,${btoa('RIFF not a wave '.repeat(30))}`
			}
		});
		await page.getByRole('button', { name: 'Play' }).click();
		const caption = page.getByText(/couldn't play$/);
		await expect.element(caption).toBeVisible();
		expect(caption.element().getAttribute('data-tooltip')).toMatch(
			/^The browser couldn't play/
		);
	});
});

describe('an audio link', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		// A dialog a failed test left open would cover the next one's buttons.
		document.querySelectorAll('dialog').forEach((d) => d.remove());
	});

	/** A song whose preview is a link to a sound on the web; its player's Play button. */
	async function showAudioLink() {
		await render(Preview, {
			value: { title: 'Intro', preview: 'https://cdn.example.com/intro.mp3' }
		});
		const play = page.getByRole('button', { name: 'Play' });
		await expect.element(play).toBeVisible();
		return play;
	}

	it('plays from where it lives: nothing is downloaded, and the caption says why nothing is drawn', async () => {
		const fetch = vi.spyOn(window, 'fetch');
		// The link goes nowhere real here: the sound plays as if its site answered.
		vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
		const play = await showAudioLink();
		const caption = () =>
			document.querySelector<HTMLElement>(
				'.au-audio span[data-tooltip], .au-audio .truncate'
			);
		expect(caption()?.textContent).not.toContain('no waveform');

		await play.click();
		await page.getByRole('button', { name: 'Play this one' }).click();
		await expect.poll(() => caption()?.textContent).toContain('no waveform');
		expect(caption()?.dataset.tooltip).toMatch(
			/^A link plays from where it lives/
		);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('from the web, asks first: nothing loads until the reader agrees, and Cancel loads nothing', async () => {
		const src = () =>
			document.querySelector('.au-audio audio')?.getAttribute('src');
		const play = await showAudioLink();
		expect(src()).toBeNull();

		await play.click();
		const dialog = page.getByRole('dialog', {
			name: 'Load from cdn.example.com?'
		});
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent).toContain(
			'This sound is on cdn.example.com, not in your file'
		);
		// No host keeps the choice here, so there's no "Always".
		expect(
			dialog.getByRole('button', { name: 'Always load from the web' }).query()
		).toBeNull();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect.poll(() => document.querySelector('dialog')).toBeNull();
		expect(src()).toBeNull();

		await play.click();
		await page.getByRole('button', { name: 'Play this one' }).click();
		await expect.poll(src).toBe('https://cdn.example.com/intro.mp3');
	});

	it('from the web, where the host loads nothing from it, is a link to open in the browser, with no player to offer it', async () => {
		await render(Preview, {
			value: { title: 'Intro', preview: 'https://cdn.example.com/intro.mp3' },
			blocksWebMedia: true
		});
		const link = page.getByRole('link', {
			name: 'https://cdn.example.com/intro.mp3'
		});
		await expect.element(link).toBeVisible();
		expect(link.element().getAttribute('href')).toBe(
			'https://cdn.example.com/intro.mp3'
		);
		expect(link.element().getAttribute('data-tooltip')).toMatch(
			/^A sound on the web, not played here/
		);
		expect(page.getByRole('button', { name: 'Play' }).query()).toBeNull();
		expect(document.querySelector('.au-audio audio')).toBeNull();
	});

	it('with web media turned on, plays without asking; "Always" turns it on', async () => {
		let on = false;
		const webMedia = {
			get on() {
				return on;
			},
			turnOn: () => (on = true)
		};
		const src = () => document.querySelectorAll('.au-audio audio');
		await render(Preview, {
			value: {
				a: 'https://cdn.example.com/a.mp3',
				b: 'https://cdn.example.com/b.mp3'
			},
			webMedia
		});
		const [first, second] = page.getByRole('button', { name: 'Play' }).all();
		await first.click();
		await page
			.getByRole('button', { name: 'Always load from the web' })
			.click();
		expect(on).toBe(true);
		await expect
			.poll(() => src()[0].getAttribute('src'))
			.toBe('https://cdn.example.com/a.mp3');

		await second.click();
		await expect
			.poll(() => src()[1].getAttribute('src'))
			.toBe('https://cdn.example.com/b.mp3');
		expect(document.querySelector('dialog')).toBeNull();
	});
});
