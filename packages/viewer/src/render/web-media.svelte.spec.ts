import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

const logo = 'https://cdn.example.com/logo.png';
const doc = {
	name: 'Acme',
	logo,
	about: `Our logo: ![Acme](${logo})`
};
const webImages = () =>
	[...document.querySelectorAll('img')].filter((i) =>
		i.getAttribute('src')?.startsWith('https:')
	);
const turnedOn = (on: boolean) => ({ on, turnOn: () => {} });

describe('images on the web', () => {
	it('are links while web media is off: the page puts no image from the web on it', async () => {
		await render(Preview, {
			value: doc,
			hints: { about: { format: 'markdown' } },
			webMedia: turnedOn(false)
		});
		await expect
			.poll(() => document.querySelectorAll('a.au-image-link').length)
			.toBe(2);
		expect(webImages()).toEqual([]);
		// The link says how to show them, in a host that has the setting.
		expect(
			document.querySelector('a.au-image')?.getAttribute('data-tooltip')
		).toContain('Load images and sounds from the web');
	});

	it('show, from their site, telling it nothing of the page, once the reader turned it on', async () => {
		await render(Preview, {
			value: doc,
			hints: { about: { format: 'markdown' } },
			webMedia: turnedOn(true)
		});
		await expect.poll(() => webImages().length).toBe(2);
		for (const img of webImages()) {
			expect(img.getAttribute('src')).toBe(logo);
			expect(img.referrerPolicy).toBe('no-referrer');
		}
	});

	it('are links where no host keeps the choice (an exported page)', async () => {
		await render(Preview, {
			value: doc,
			hints: { about: { format: 'markdown' } }
		});
		await expect
			.poll(() => document.querySelectorAll('a.au-image-link').length)
			.toBe(2);
		expect(webImages()).toEqual([]);
		expect(
			document.querySelector('a.au-image')?.getAttribute('data-tooltip')
		).not.toContain('display settings');
	});
});
