import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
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

/** Shows the document, with the reader's choice when a host keeps one. */
const showDoc = (webMedia?: ReturnType<typeof turnedOn>) =>
	render(Preview, {
		value: doc,
		auiOptions: { about: { format: 'markdown' } },
		webMedia
	});

/** Shows both images as links, nothing loaded from the web, and returns what a link's tooltip says. */
async function linkTooltip() {
	await expect
		.poll(() => document.querySelectorAll('a.au-image-link').length)
		.toBe(2);
	expect(webImages()).toEqual([]);
	return document.querySelector('a.au-image')?.getAttribute('data-tooltip');
}

describe('images on the web', () => {
	it('are links while web media is off: the page puts no image from the web on it', async () => {
		await showDoc(turnedOn(false));
		// The link says how to show them, in a host that has the setting.
		expect(await linkTooltip()).toContain(t('webMedia.setting'));
	});

	it('show, from their site, telling it nothing of the page, once the reader turned it on', async () => {
		await showDoc(turnedOn(true));
		await expect.poll(() => webImages().length).toBe(2);
		for (const img of webImages()) {
			expect(img.getAttribute('src')).toBe(logo);
			expect(img.referrerPolicy).toBe('no-referrer');
		}
	});

	it('are links where no host keeps the choice (an exported page), never fetched', async () => {
		await showDoc();
		expect(await linkTooltip()).not.toContain(t('webMedia.setting'));
		const link = page.getByRole('link', { name: /logo\.png/ });
		await expect.element(link).toBeVisible();
		expect(link.element().getAttribute('href')).toBe(logo);
		expect(document.querySelector('img')).toBeNull();
		expect(
			performance
				.getEntriesByType('resource')
				.some((e) => e.name.startsWith('https://cdn.example.com'))
		).toBe(false);
	});
});
