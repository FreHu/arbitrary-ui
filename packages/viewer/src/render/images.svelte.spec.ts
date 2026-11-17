import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { show, table, tooltipOf } from './table-testing';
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

	it('an SVG shows as a picture and nothing in it runs or fetches: its scripts, handlers, outside images', async () => {
		// The broken image's onerror runs if this markup is ever put in the page (checked by hand:
		// inserted as a fragment it fires; the script and an onload don't, inserted that way).
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="window.svgHit = 'onload'">
			<script>window.svgHit = 'script'</script>
			<image href="data:," onerror="window.svgHit = 'onerror'"/>
			<image href="https://tracker.example.com/pixel.png" width="1" height="1"/>
			<rect width="10" height="10" fill="red" onmouseover="window.svgHit = 'hover'"/>
		</svg>`;
		const inData = `data:image/svg+xml;base64,${btoa(svg)}`;
		const beside = new Blob([svg], { type: 'image/svg+xml' });
		await render(Preview, {
			value: { inData, beside: 'logo.svg' },
			localFile: () => Promise.resolve(beside)
		});
		await expect
			.poll(() => document.querySelectorAll('.au-image img').length)
			.toBe(2);
		const imgs = [
			...document.querySelectorAll<HTMLImageElement>('.au-image img')
		];
		await expect.poll(() => imgs.every((i) => i.complete)).toBe(true);
		// Drawn: it loaded as an image, at its size.
		expect(imgs.map((i) => i.naturalWidth)).toEqual([10, 10]);
		for (const img of imgs) await page.elementLocator(img).hover();
		expect((window as { svgHit?: string }).svgHit).toBeUndefined();
		// Only ever as an <img>: the file's markup is never put in the page.
		expect(document.querySelector('.au-image svg rect')).toBeNull();
		expect(
			performance
				.getEntriesByType('resource')
				.some((e) => e.name.startsWith('https://tracker.example.com'))
		).toBe(false);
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

	it('an image beside the data the host couldn’t read says why, not that it isn’t there', async () => {
		await render(Preview, {
			value: { logo: 'logo.png', other: 'gone.png' },
			localFile: (path: string) =>
				path === 'logo.png'
					? Promise.reject(new Error('Permission was taken back'))
					: Promise.resolve(undefined)
		});
		await expect
			.poll(() => tooltipOf('logo.png'))
			.toBe("Couldn't read logo.png: Permission was taken back");
		await expect
			.poll(() => tooltipOf('gone.png'))
			.toMatch(/isn't in the opened folder/);
	});
});
