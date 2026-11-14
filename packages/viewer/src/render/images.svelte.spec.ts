import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { show, table } from './table-testing';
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

	it('an object that wraps an image shows in a cell as the image, the rest opening below', async () => {
		const rows = [1, 2, 3].map((id) => ({
			id,
			name: `Milk ${id}`,
			image: {
				path: `data:image/png;base64,${png}`,
				backgroundColor: '#F6F6F6'
			}
		}));
		await show(rows);
		const cells = () => [...document.querySelectorAll('.au-image-object')];
		await expect.poll(() => cells().length).toBe(3);
		expect(cells()[0].querySelector('img')?.getAttribute('src')).toBe(
			`data:image/png;base64,${png}`
		);
		// Not summed up by the one short value beside it.
		expect(table().innerText).not.toContain('#F6F6F6');
		const open = cells()[0].querySelector<HTMLButtonElement>('.au-expand')!;
		expect(open.dataset.tooltip).toBe('Show the rest below');
		open.click();
		await expect.poll(() => table().innerText).toContain('#F6F6F6');
	});

	it('a record that has a picture is still named by its title', async () => {
		await show(
			[1, 2].map((id) => ({
				id,
				product: { name: `Kettle ${id}`, image: `data:image/png;base64,${png}` }
			}))
		);
		expect(document.querySelector('.au-image-object')).toBeNull();
		expect(table().innerText).toContain('Kettle 1');
	});
});
