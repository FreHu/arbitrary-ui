import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import Preview from './Preview.svelte';
import './layout.css';

const files = [
	{ path: 'docs', type: 'folder' },
	{ path: 'orders.json', type: 'json' },
	{ path: 'logo.png', type: 'png' }
];
const hints = {
	$: { view: 'tiles' as const, title: 'path' },
	path: { format: 'text' as const, linkTemplate: '{value}' },
	type: { icons: { folder: 'folder' as const, json: 'file-json' as const } }
};

describe('the tiles view', () => {
	it('shows a tile per row, named and linked by its title field', async () => {
		const asked: string[] = [];
		await render(Preview, {
			value: files,
			hints,
			openLink: (href: string) => {
				asked.push(href);
				return { opened: true };
			}
		});
		const tiles = () => [...document.querySelectorAll('.au-tile')];
		await expect.poll(() => tiles().length).toBe(3);
		expect(tiles().map((t) => t.textContent?.trim())).toEqual([
			'docs',
			'orders.json',
			'logo.png'
		]);
		await page.getByRole('link', { name: 'orders.json' }).click();
		expect(asked).toEqual(['orders.json']);
		// Anywhere on the tile, the icon too, opens it.
		const icon = tiles()[0].querySelector('.glyph')!.getBoundingClientRect();
		await page.elementLocator(document.body).click({
			position: {
				x: icon.left + icon.width / 2,
				y: icon.top + icon.height / 2
			}
		});
		expect(asked).toEqual(['orders.json', 'docs']);
	});

	it("shows a row's picture, from the folder, in place of its icon", async () => {
		const png = new Blob([new Uint8Array([137, 80, 78, 71])], {
			type: 'image/png'
		});
		await render(Preview, {
			value: files,
			hints,
			localFile: (path: string) =>
				Promise.resolve(path === 'logo.png' ? png : undefined)
		});
		await expect
			.poll(() => document.querySelectorAll('.au-tile img').length)
			.toBe(1);
		// The others show the icon their type's hint gives, or a file's.
		expect(document.querySelectorAll('.au-tile svg').length).toBe(2);
	});

	it("offers the host's actions on a tile's row", async () => {
		await render(Preview, {
			value: files,
			hints,
			rowActions: (path: Path) => [
				{ label: `Rename ${String(path[0])}`, onclick: () => {} }
			]
		});
		await expect
			.poll(() => document.querySelectorAll('.au-tile').length)
			.toBe(3);
		const tile = document.querySelectorAll('.au-tile')[1];
		const r = tile.getBoundingClientRect();
		tile.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: r.left + 5,
				clientY: r.top + 5
			})
		);
		await expect
			.element(page.getByRole('menuitem', { name: 'Rename 1' }))
			.toBeVisible();
	});
});
