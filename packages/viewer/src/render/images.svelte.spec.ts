import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

const png =
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('images', () => {
	it('an image online is a link with an icon, never fetched', async () => {
		const avatar = 'https://attachments.example.com/profiles/avatar.png';
		await render(Preview, { value: { name: 'My Workspace', avatar } });
		const link = page.getByRole('link', { name: /avatar\.png/ });
		await expect.element(link).toBeVisible();
		expect(link.element().getAttribute('href')).toBe(avatar);
		expect(document.querySelector('img')).toBeNull();
		expect(
			performance
				.getEntriesByType('resource')
				.some((e) => e.name.startsWith('https://attachments.example.com'))
		).toBe(false);
	});

	it('an image in the data itself shows: its bytes are in the file', async () => {
		await render(Preview, {
			value: { name: 'My Workspace', avatar: `data:image/png;base64,${png}` }
		});
		await expect
			.poll(() => document.querySelector('.au-image img')?.getAttribute('src'))
			.toBe(`data:image/png;base64,${png}`);
	});
});
