import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import ThemesSection from './ThemesSection.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const props = { groups: [], active: '' };
const heading = () => page.getByRole('button', { name: 'Themes' });
const defaultLook = () => page.getByRole('button', { name: 'Default look' });

beforeEach(() => localStorage.clear());

describe('the themes in the sidebar', () => {
	it('start folded, and stay open on the next visit once the reader opens them', async () => {
		const first = await render(ThemesSection, props);
		await expect.element(heading()).toHaveAttribute('aria-expanded', 'false');
		expect(defaultLook().query()).toBeNull();

		await heading().click();
		await expect.element(defaultLook()).toBeVisible();
		await first.unmount();

		await render(ThemesSection, props);
		await expect.element(heading()).toHaveAttribute('aria-expanded', 'true');
	});
});
