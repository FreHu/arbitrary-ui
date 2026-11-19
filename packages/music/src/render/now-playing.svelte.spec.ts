import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { install } from '@arbitrary-ui/viewer/plugins';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { music } from '../viewer';
import NowPlaying from './NowPlaying.svelte';
import { player } from './player.svelte';
import { wavUri } from './wav-for-specs';

install(music);

/** Builds two seconds of a quiet tone, long enough to still play when the checks look. */
const tone = () => {
	const rate = 8000;
	return wavUri(
		Array.from(
			{ length: rate * 2 },
			(_, i) => 0.1 * Math.sin((2 * Math.PI * 440 * i) / rate)
		),
		rate,
		8
	);
};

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
			hints: { $: { view: 'playlist' } }
		});
		expect(bar()).toBeNull();
		await page.getByRole('button', { name: /Second/ }).click();
		await expect.poll(() => bar()?.textContent).toContain('Second');
		expect(bar()!.textContent).toContain('Tone');

		await rerender({ value: { other: 'document' }, hints: undefined });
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
});
