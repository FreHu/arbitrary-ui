import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Notes } from '../infer/sounds';
import { install } from '@arbitrary-ui/viewer/plugins';
import { music } from '../viewer';
import PianoRoll from './PianoRoll.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

install(music);

/** Holds three notes over 17 seconds. */
const notes: Notes = {
	tracks: ['Melody'],
	notes: [
		{
			time: 0,
			duration: 1,
			midi: 60,
			track: 'Melody'
		},
		{
			time: 8,
			duration: 1,
			midi: 64,
			track: 'Melody'
		},
		{
			time: 16,
			duration: 1,
			midi: 67,
			track: 'Melody'
		}
	]
};

describe('a piano roll', () => {
	it('has seconds under it at round steps, as many as fit its width', async () => {
		await page.viewport(420, 600);
		await render(PianoRoll, { notes });
		const axis = () =>
			[...document.querySelectorAll('.au-time-axis span')].map((s) =>
				s.textContent?.trim()
			);
		await expect.poll(axis).toEqual(['0 s', '5 s', '10 s', '15 s']);
		await page.viewport(1400, 600);
		// Wider, every second fits, up to the last that leaves its label room.
		await expect
			.poll(axis)
			.toEqual(Array.from({ length: 17 }, (_, s) => `${s} s`));
	});

	it('says its length to a screen reader as a length, not as a clock', async () => {
		await render(PianoRoll, { notes });
		const caption = page.getByRole('button', { expanded: true });
		await expect.element(caption).toHaveAccessibleName(/17 seconds/);
		// What shows stays the clock.
		expect(
			caption.element().querySelector('span[aria-hidden="true"]')?.textContent
		).toContain('0:17');
	});
});
