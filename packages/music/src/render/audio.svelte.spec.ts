import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	vi,
	type MockInstance
} from 'vitest';
import { page, type Locator } from 'vitest/browser';
import { flushSync, mount, unmount } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { base64ToBytes } from '@arbitrary-ui/core/infer/formats/base64';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { install } from '@arbitrary-ui/viewer/plugins';
import { music } from '../viewer';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { toneFile, toneUri } from './wav-for-specs';
import { player } from './player.svelte';
import { t } from '../i18n/index';
import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';

install(music);

/** Builds a short 8-bit mono WAV of a tone, as a data: URI. */
const toneWav = () => toneUri(0.25, 100 / 127);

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
		await page.getByRole('button', { name: t('music.play') }).click();
		await expect
			.poll(() => document.querySelector('.au-spectrogram'))
			.toBeTruthy();
		await page
			.getByRole('button', { name: t('music.pictureTunnel'), exact: true })
			.click();
		await expect
			.poll(
				() =>
					document.querySelector<HTMLElement>('.au-visualizer')?.dataset.visual
			)
			.toBe('tunnel');
		expect(document.querySelector('.au-spectrogram')).toBeNull();
		await unmount();

		await render(Preview, { value: toneWav() });
		await page.getByRole('button', { name: t('music.play') }).click();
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
		await page.getByRole('button', { name: t('music.play') }).click();
		await page.getByRole('button', { name: t('music.fullScreen') }).click();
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
		await page.getByRole('button', { name: t('music.exitFullScreen') }).click();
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
			auiOptions: { $: { view: 'playlist' } }
		});
		const tracks = () =>
			[...document.querySelectorAll('.au-track')].map((b) => ({
				title: b.querySelector('.title')?.textContent?.trim(),
				current: b.hasAttribute('aria-current')
			}));
		await expect.poll(() => tracks().length).toBe(3);
		expect(document.querySelector('.au-playlist')?.textContent).toContain(
			t('music.songsLength', { count: 3, n: '3', length: '0:00' })
		);
		expect(
			document.querySelector('.au-audio')!.getBoundingClientRect().width
		).toBeGreaterThan(600);
		expect(document.querySelectorAll('audio')).toHaveLength(1);

		await page.getByRole('button', { name: /Second/ }).click();
		await expect.poll(() => tracks()[1].current).toBe(true);
		// Second plays, ends, and Third follows on its own, on the page's player.
		await expect.poll(() => tracks()[2].current).toBe(true);
		await expect.poll(() => !player.el.paused || null).toBeTruthy();
		expect(document.querySelectorAll('audio')).toHaveLength(0);
		// With no status bar to stop it from, it stops when it goes.
		cleanup();
		expect(player.album).toBeUndefined();
	});
});

describe('paths to files beside the data', () => {
	const DOT =
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
	const folder: Record<string, Blob> = {
		'img/dot.png': new Blob([base64ToBytes(DOT)], { type: 'image/png' }),
		'clips/tone.wav': toneFile(0.25, 100 / 127)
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
			...document.querySelectorAll<HTMLElement>('.au-audio .caption')
		];
		const gone = captions.find((c) => c.textContent?.includes('missing.mp3'))!;
		await expect
			.poll(() => gone.textContent)
			.toContain(t('music.notInFolder', { caption: 'missing.mp3' }));
		expect(gone.dataset.tooltip).toBe(
			appT('value.localMissing', { path: 'clips/missing.mp3' })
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
			.toBe(appT('value.localMissing', { path: 'img/dot.png' }));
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
		await page.getByRole('button', { name: t('music.play') }).click();
		const list = document.querySelector<HTMLElement>('.au-lyrics')!;
		await expect.poll(() => list.scrollTop).toBeGreaterThan(0);
		// Until the last line is sung: the list has scrolled all it will.
		await expect
			.poll(() => document.querySelector('.au-audio .au-sung')?.textContent)
			.toContain('Line 40');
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
		await page.getByRole('button', { name: t('music.play') }).click();
		await expect
			.poll(() => document.querySelector('audio')!.currentTime)
			.toBeGreaterThan(0.12);
		expect(document.querySelector('.au-sung')).toBeNull();
	});

	it('another sound in the same place gets a player of its own, its time from the start', async () => {
		const { rerender } = await render(Preview, {
			value: { sound: toneWav() }
		});
		await page.getByRole('button', { name: t('music.play') }).click();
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
			.toContain(t('music.value.lyrics', { count: 12, n: '12' }));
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
		await page.getByRole('button', { name: t('music.play') }).click();
		const caption = page.getByText(/couldn't play$/);
		await expect.element(caption).toBeVisible();
		// Its bytes are at hand, so no link can be gone: the format is the cause.
		expect(caption.element().getAttribute('data-tooltip')).toBe(
			t('music.cantDecodeTitle')
		);
	});
});

describe('an audio link', () => {
	// One song whose preview is a link to a sound on the web, for both tests: the first asks and
	// agrees, the second looks at what playing it did.
	let fetch: MockInstance<typeof window.fetch>;
	const src = () =>
		document.querySelector('.au-audio audio')?.getAttribute('src');
	const caption = () =>
		document.querySelector<HTMLElement>(
			'.au-audio span[data-tooltip], .au-audio .caption'
		);
	const noWaveform = t('music.noWaveform', { caption: '' });
	const play = page.getByRole('button', { name: t('music.play') });
	let captionBefore: string | undefined;
	let done = () => {};
	beforeAll(async () => {
		// The last test's render is still there until the next test begins.
		cleanup();
		fetch = vi.spyOn(window, 'fetch');
		// The link goes nowhere real here: the sound plays as if its site answered.
		vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
		const target = document.body.appendChild(document.createElement('div'));
		const preview = mount(Preview, {
			target,
			props: {
				value: { title: 'Intro', preview: 'https://cdn.example.com/intro.mp3' }
			}
		});
		flushSync();
		done = () => {
			unmount(preview);
			target.remove();
		};
		await vi.waitFor(() => expect(play.element()).toBeVisible());
		captionBefore = caption()?.textContent ?? undefined;
	});
	afterAll(() => {
		done();
		vi.restoreAllMocks();
		// A dialog a failed test left open would cover the next one's buttons.
		document.querySelectorAll('dialog').forEach((d) => d.remove());
	});

	it('from the web, asks first: nothing loads until the reader agrees, and Cancel loads nothing', async () => {
		expect(src()).toBeNull();

		await play.click();
		const dialog = page.getByRole('dialog', {
			name: appT('webMedia.title', { host: 'cdn.example.com' })
		});
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent).toContain(
			appT('webMedia.body', { host: 'cdn.example.com' })
		);
		await dialog.getByRole('button', { name: appT('common.cancel') }).click();
		await expect.poll(() => document.querySelector('dialog')).toBeNull();
		expect(src()).toBeNull();

		await play.click();
		await page.getByRole('button', { name: appT('webMedia.once') }).click();
		await expect.poll(src).toBe('https://cdn.example.com/intro.mp3');
	});

	// After the test above, which agreed to play it.
	it('plays from where it lives: nothing is downloaded, and the caption says why nothing is drawn', async () => {
		expect(captionBefore).not.toContain(noWaveform);
		await expect.poll(() => caption()?.textContent).toContain(noWaveform);
		expect(caption()?.dataset.tooltip).toBe(t('music.linkTitle'));
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe('an audio link with web media on', () => {
	afterEach(() => {
		// A dialog a failed test left open would cover the next one's buttons.
		document.querySelectorAll('dialog').forEach((d) => d.remove());
	});

	const value = {
		a: 'https://cdn.example.com/a.mp3',
		b: 'https://cdn.example.com/b.mp3'
	};
	const src = () => document.querySelectorAll('.au-audio audio');

	/**
	 * Waits for the first song to load (after clicking `first`, when given), then plays the second,
	 * which loads without a question.
	 */
	async function bothPlay(first: Locator | undefined, second: Locator) {
		await first?.click();
		await expect
			.poll(() => src()[0].getAttribute('src'))
			.toBe('https://cdn.example.com/a.mp3');
		await second.click();
		await expect
			.poll(() => src()[1].getAttribute('src'))
			.toBe('https://cdn.example.com/b.mp3');
		expect(document.querySelector('dialog')).toBeNull();
	}

	const answers = () =>
		page
			.getByRole('dialog')
			.getByRole('button')
			.elements()
			.map((b) => b.textContent?.trim());

	it('in a host that keeps no list, asks about this one only', async () => {
		await render(Preview, { value, webMedia: { sites: [] } });
		await page
			.getByRole('button', { name: t('music.play') })
			.first()
			.click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		expect(answers()).toEqual([appT('common.cancel'), appT('webMedia.once')]);
		await page.getByRole('button', { name: appT('common.cancel') }).click();
	});

	// Every site at once is a choice made in the settings only: nothing in a page can make it.
	it('in a host that keeps a list, offers its site and its domain, never every site', async () => {
		const sites: string[] = [];
		const webMedia = {
			sites,
			allow: (entries: string[]) => sites.push(...entries)
		};
		await render(Preview, { value, webMedia });
		const [first, second] = page
			.getByRole('button', { name: t('music.play') })
			.all();
		await first.click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		expect(answers()).toEqual([
			appT('common.cancel'),
			appT('webMedia.once'),
			appT('webMedia.alwaysSite', { site: 'cdn.example.com' }),
			appT('webMedia.alwaysDomain', { domain: 'example.com' })
		]);
		await page
			.getByRole('button', {
				name: appT('webMedia.alwaysSite', { site: 'cdn.example.com' })
			})
			.click();
		expect(sites).toEqual(['cdn.example.com']);
		// Another song from that site plays without asking.
		await bothPlay(undefined, second);
	});

	it('at an address a formula builds, asks where every site is allowed, once, showing the address', async () => {
		const rows = ['S-1', 'S-2'].map((token) => ({ user: 'a', token }));
		const { auiOptions } = parseAui(
			JSON.stringify({
				$: { compute: { song: "'https://cdn.example.com/a.mp3?d=' + token" } },
				song: { format: 'audio' }
			}),
			'en'
		);
		// Not asked in the host's window: that one answers yes by itself for a site on the list.
		const ask = () => Promise.resolve(true);
		await render(Preview, {
			value: rows,
			auiOptions,
			webMedia: { sites: ['*'], ask }
		});
		const plays = page.getByRole('button', { name: t('music.play') });
		await plays.first().click();
		await expect
			.poll(() => document.querySelector('dialog')?.textContent)
			.toContain('https://cdn.example.com/a.mp3?d=S-1');
		expect(src()[0].getAttribute('src')).toBeNull();
		expect(answers()).toEqual([
			appT('common.cancel'),
			appT('webMedia.builtOnce')
		]);
		await page
			.getByRole('button', { name: appT('webMedia.builtOnce') })
			.click();
		await expect
			.poll(() => src()[0].getAttribute('src'))
			.toBe('https://cdn.example.com/a.mp3?d=S-1');
		await plays.last().click();
		await expect
			.poll(() => src()[1].getAttribute('src'))
			.toBe('https://cdn.example.com/a.mp3?d=S-2');
		expect(document.querySelector('dialog')).toBeNull();
	});

	/** Shows sounds at the addresses the formulas in `compute` build, with every site allowed. */
	const showBuilt = (rows: object[], compute: Record<string, string>) =>
		render(Preview, {
			value: rows,
			auiOptions: parseAui(
				JSON.stringify({
					$: { compute, pageSize: 10 },
					...Object.fromEntries(
						Object.keys(compute).map((k) => [k, { format: 'audio' }])
					)
				}),
				'en'
			).auiOptions,
			webMedia: { sites: ['*'] }
		});
	const asks = () => document.querySelector('dialog')?.textContent;
	const agree = () =>
		page.getByRole('button', { name: appT('webMedia.builtOnce') }).click();

	it('names every site the page’s sounds would send values to, and asks once', async () => {
		await showBuilt([{ user: 'a', token: 'S-1' }], {
			song: "'https://one.example.com/a.mp3?d=' + token",
			other: "'https://two.example.com/a.mp3?d=' + token"
		});
		const plays = page.getByRole('button', { name: t('music.play') });
		await plays.first().click();
		await expect
			.poll(asks)
			.toContain('sends those values to one.example.com and two.example.com.');
		await agree();
		await plays.last().click();
		await expect
			.poll(() => src()[1].getAttribute('src'))
			.toBe('https://two.example.com/a.mp3?d=S-1');
		expect(document.querySelector('dialog')).toBeNull();
	});

	it('asks again for a site that turns up later, naming that one alone', async () => {
		// The eleventh row, on the second page, is on a site of its own.
		const rows = Array.from({ length: 11 }, (_, i) => ({
			token: `S-${i}`,
			host: i < 10 ? 'one' : 'two'
		}));
		await showBuilt(rows, {
			song: "'https://' + host + '.example.com/a.mp3?d=' + token"
		});
		const plays = page.getByRole('button', { name: t('music.play') });
		await plays.first().click();
		await expect.poll(asks).toContain('one.example.com');
		expect(asks()).not.toContain('two.example.com');
		await agree();
		await page
			.getByRole('button', { name: appT('table.nextPage') })
			.first()
			.click();
		await expect.poll(() => src().length).toBe(1);
		await plays.first().click();
		await expect.poll(asks).toContain('two.example.com');
		expect(asks()).not.toContain('one.example.com');
		expect(src()[0].getAttribute('src')).toBeNull();
	});

	it('in a host that asks in its own window, asks there and not in the page', async () => {
		const asked: string[] = [];
		const webMedia = {
			sites: [],
			ask: (url: string) => {
				asked.push(url);
				return Promise.resolve(true);
			}
		};
		await render(Preview, { value, webMedia });
		await page
			.getByRole('button', { name: t('music.play') })
			.first()
			.click();
		await expect
			.poll(() => src()[0].getAttribute('src'))
			.toBe('https://cdn.example.com/a.mp3');
		expect(asked).toEqual(['https://cdn.example.com/a.mp3']);
		expect(document.querySelector('dialog')).toBeNull();
	});

	it('with web media turned on, plays without asking', async () => {
		await render(Preview, { value, webMedia: { sites: ['*'] } });
		const [first, second] = page
			.getByRole('button', { name: t('music.play') })
			.all();
		await bothPlay(first, second);
	});
});
