import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { withPlugin } from '@arbitrary-ui/viewer/render/table-testing';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import { pictures } from '../viewer';
import { pictureDocument } from '../infer/picture';

withPlugin(pictures);

/** A PNG of one colour, `width` × `height`. */
async function png(width: number, height: number): Promise<Blob> {
	const canvas = new OffscreenCanvas(width, height);
	const g = canvas.getContext('2d')!;
	g.fillStyle = 'teal';
	g.fillRect(0, 0, width, height);
	return canvas.convertToBlob({ type: 'image/png' });
}

/** `value` in the preview, the files it names read from beside it, once every image has loaded. */
async function show(value: unknown, files: Record<string, Blob>) {
	await page.viewport(1200, 900);
	await render(Preview, {
		value,
		localFile: (path: string) => Promise.resolve(files[path])
	});
	await expect
		.poll(() => {
			const images = [...document.querySelectorAll('img')];
			return images.length > 0 && images.every((i) => i.naturalWidth > 0);
		})
		.toBe(true);
}

/** An opened picture file's document, as the pictures plugin reads it. */
async function opened(name: string, width: number, height: number) {
	const blob = await png(width, height);
	const doc = await pictureDocument(
		name,
		new Uint8Array(await blob.arrayBuffer())
	);
	await show(doc, { [name]: blob });
}

const image = () => document.querySelector('img')!;
const shownWidth = () => image().getBoundingClientRect().width;
const objectWidth = () =>
	document.querySelector('.au-object')!.getBoundingClientRect().width;

describe('an opened picture file', () => {
	it('shows its picture across the pane, above its details; a click shows it at its own size', async () => {
		await opened('panorama.png', 3000, 300);
		// Fitted to the width the details have, its 1px border inside it.
		expect(shownWidth()).toBeGreaterThanOrEqual(objectWidth() - 2);
		expect(shownWidth()).toBeLessThan(3000);
		const details = document.querySelector('.au-field[data-key="format"]')!;
		expect(image().getBoundingClientRect().bottom).toBeLessThanOrEqual(
			details.getBoundingClientRect().top
		);

		const button = image().closest('button')!;
		expect(button.disabled).toBe(false);
		button.click();
		await expect.poll(shownWidth).toBeGreaterThanOrEqual(3000);
		button.click();
		await expect.poll(shownWidth).toBeLessThan(3000);
	});

	it('never grows a small picture past its own size, and has nothing more to show on a click', async () => {
		await opened('icon.png', 120, 80);
		expect(Math.round(shownWidth())).toBe(122);
		expect(image().closest('button')!.disabled).toBe(true);
	});
});

describe('a picture inside data', () => {
	it('stays a thumbnail, at the top of the data or in an object inside it', async () => {
		const blob = await png(3000, 300);
		await show(
			{
				trip: 'Alps',
				photo: 'panorama.png',
				cover: { picture: 'panorama.png', mimeType: 'image/png' }
			},
			{ 'panorama.png': blob }
		);
		const images = [...document.querySelectorAll('img')];
		expect(images).toHaveLength(2);
		for (const i of images)
			expect(i.getBoundingClientRect().height).toBeLessThanOrEqual(42);
	});
});
