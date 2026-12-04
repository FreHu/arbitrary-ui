import { describe, expect, it } from 'vitest';
import {
	showWithFiles,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { images } from '../viewer';
import { imageDocument } from '../infer/image';

withPlugin(images);

/** Makes a PNG of one color, `width` × `height`. */
async function png(width: number, height: number): Promise<Blob> {
	const canvas = new OffscreenCanvas(width, height);
	const g = canvas.getContext('2d')!;
	g.fillStyle = 'teal';
	g.fillRect(0, 0, width, height);
	return canvas.convertToBlob({ type: 'image/png' });
}

/** Shows `value` in the preview, the files it names read from beside it, once every image has loaded. */
async function show(value: unknown, files: Record<string, Blob>) {
	await showWithFiles(value, files);
	await expect
		.poll(() => {
			const images = [...document.querySelectorAll('img')];
			return images.length > 0 && images.every((i) => i.naturalWidth > 0);
		})
		.toBe(true);
}

/** Builds an opened image file's document, read by the images plugin. */
async function opened(name: string, width: number, height: number) {
	const blob = await png(width, height);
	const doc = await imageDocument(
		name,
		new Uint8Array(await blob.arrayBuffer())
	);
	await show(doc, { [name]: blob });
}

const image = () => document.querySelector('img')!;
const shownWidth = () => image().getBoundingClientRect().width;
const objectWidth = () =>
	document.querySelector('.au-object')!.getBoundingClientRect().width;

describe('an opened image file', () => {
	it('shows its image across the pane, above its details; a click shows it at its own size', async () => {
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

	it('never grows a small image past its own size, and has nothing more to show on a click', async () => {
		await opened('icon.png', 120, 80);
		expect(Math.round(shownWidth())).toBe(122);
		expect(image().closest('button')!.disabled).toBe(true);
	});
});

describe('an image inside data', () => {
	it('stays a thumbnail, at the top of the data or in an object inside it', async () => {
		const blob = await png(3000, 300);
		await show(
			{
				trip: 'Alps',
				photo: 'panorama.png',
				cover: { image: 'panorama.png', mimeType: 'image/png' }
			},
			{ 'panorama.png': blob }
		);
		const images = [...document.querySelectorAll('img')];
		expect(images).toHaveLength(2);
		for (const i of images)
			expect(i.getBoundingClientRect().height).toBeLessThanOrEqual(42);
	});
});
