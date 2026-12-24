import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import ValueViewer from './ValueViewer.svelte';
import { keyboardShows, touchScreen } from './render/touch-testing';

/** Holds orders whose one in Lisbon lies far down the page. */
const orders = Array.from({ length: 25 }, (_, i) => ({
	id: i + 1,
	city: i === 21 ? 'Lisbon' : 'Vienna'
}));

describe.each([
	['upright', 432, 842],
	['in landscape', 842, 432]
])('an exported page’s search on a phone %s', (_, width, height) => {
	it('keeps its field on the screen while it scrolls to what it finds', async () => {
		await touchScreen();
		await page.viewport(width, height);
		await render(ValueViewer, {
			value: orders,
			settings: {
				auiOptions: { $: { pageSize: 50 } },
				format: { locale: 'en-US' },
				theme: '',
				css: '',
				language: 'en'
			}
		});
		await page.getByRole('button', { name: t('find.open') }).click();
		const field = () =>
			document.querySelector<HTMLInputElement>('.au-find-box input')!;
		await expect.poll(() => document.activeElement).toBe(field());
		const shows = await keyboardShows(0.3);
		// As a phone shows the field its keyboard is for.
		field().scrollIntoView({ block: 'nearest' });
		expect(shows(field())).toBe(true);
		await userEvent.keyboard('lisbon');
		// The match is marked once the page has scrolled to it.
		await expect.poll(() => scrollY).toBeGreaterThan(0);
		await new Promise((r) => setTimeout(r, 500));
		expect(shows(field())).toBe(true);
	});
});
