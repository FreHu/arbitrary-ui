import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { install } from '@arbitrary-ui/viewer/plugins';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { music } from '../viewer';
import NowPlaying from './NowPlaying.svelte';
import { player } from './player.svelte';
import { toneUri } from './wav-for-specs';
import { t } from '../i18n/index';
import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';

install(music);

/** Builds two seconds of a quiet tone, long enough to still play when the checks look. */
const tone = () => toneUri(2, 0.1);

describe('the status bar player', () => {
	it('plays on while another document shows, with the line being sung, and stops from there', async () => {
		await page.viewport(1400, 1000);
		await render(NowPlaying);
		const bar = () => document.querySelector<HTMLElement>('.au-now-playing');
		const { rerender } = await render(Preview, {
			value: [
				{
					sound: tone(),
					title: 'First',
					artist: 'Tone'
				},
				{
					sound: tone(),
					title: 'Second',
					artist: 'Tone',
					lyrics: '[00:00.00]Sung at once\n[00:01.50]Sung later'
				}
			],
			auiOptions: { $: { view: 'playlist' } }
		});
		expect(bar()).toBeNull();
		await page.getByRole('button', { name: /Second/ }).click();
		await expect.poll(() => bar()?.textContent).toContain('Second');
		expect(bar()!.textContent).toContain('Tone');

		await rerender({ value: { other: 'document' }, auiOptions: undefined });
		await expect.poll(() => document.querySelector('.au-playlist')).toBeNull();
		await expect.poll(() => !player.el.paused || null).toBeTruthy();
		await expect
			.poll(() => bar()?.querySelector('.au-now-lyric')?.textContent)
			.toContain('Sung at once');

		await page.getByRole('button', { name: 'Pause' }).click();
		await expect.poll(() => player.el.paused).toBe(true);
		await page.getByRole('button', { name: 'Stop' }).click();
		expect(player.album).toBeUndefined();
		expect(bar()).toBeNull();
	});

	it('says why a song couldn’t play: not in the folder, unreadable, or a format the browser lacks', async () => {
		await page.viewport(1400, 1000);
		await render(NowPlaying);
		const files: Record<string, Blob | Error> = {
			'locked.mp3': new Error('The folder was closed'),
			'odd.wav': new Blob(['RIFF not a wave '.repeat(30)], {
				type: 'audio/wav'
			})
		};
		await render(Preview, {
			value: ['gone.mp3', 'locked.mp3', 'odd.wav'].map((sound, i) => ({
				sound,
				title: `Song ${i + 1}`
			})),
			auiOptions: { $: { view: 'playlist' } },
			localFile: (path: string) => {
				const f = files[path];
				return f instanceof Error ? Promise.reject(f) : Promise.resolve(f);
			}
		});
		const why = () =>
			document.querySelector<HTMLElement>('.au-now-playing .names')?.dataset
				.tooltip;
		// None plays: the playlist goes past each, and stops on the last with its reason.
		await page.getByRole('button', { name: /Song 1/ }).click();
		await expect.poll(why).toBe(t('music.cantDecodeTitle'));
		expect(player.at).toBe(2);
		expect(failedRows()).toEqual([
			appT('value.localMissing', { path: 'gone.mp3' }),
			appT('value.localUnreadable', {
				path: 'locked.mp3',
				reason: 'The folder was closed'
			}),
			t('music.cantDecodeTitle')
		]);
		player.stop();
	});

	it('goes past a song that can’t be read, marks it, and stops on a last one that can’t play', async () => {
		await page.viewport(1400, 1000);
		await render(NowPlaying);
		await render(Preview, {
			value: [
				{ sound: 'gone.mp3', title: 'Song 1' },
				{ sound: toneUri(0.4, 0.1), title: 'Song 2' },
				{
					sound: 'odd.wav',
					title: 'Song 3'
				}
			],
			auiOptions: { $: { view: 'playlist' } },
			localFile: (path: string) =>
				Promise.resolve(
					path === 'odd.wav'
						? new Blob(['RIFF not a wave '.repeat(30)], { type: 'audio/wav' })
						: undefined
				)
		});
		await page.getByRole('button', { name: /Song 1/ }).click();
		await expect.poll(() => player.at).toBe(1);
		await expect.poll(() => player.playback.playing).toBe(true);
		expect(failedRows()).toEqual([
			appT('value.localMissing', { path: 'gone.mp3' })
		]);
		// Song 2 ends on its own and hands over to Song 3, which can't play: it stops there.
		await expect.poll(() => player.failure?.cause).toBe('unsupported');
		expect(player.at).toBe(2);
		expect(player.playback.playing).toBe(false);
		expect(failedRows()).toHaveLength(2);
		player.stop();
	});
});

/** Reads each song row's note on why it couldn't play, by its tooltip. */
const failedRows = () =>
	[...document.querySelectorAll<HTMLElement>('.au-track .failed')].map(
		(e) => e.dataset.tooltip
	);
