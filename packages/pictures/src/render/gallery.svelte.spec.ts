import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { flushSync, mount, unmount } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { withPlugin } from '@arbitrary-ui/viewer/render/table-testing';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import { pictures } from '../viewer';
import { tiffWith, withExif, type ExifFacts } from '../infer/exif-testing';
import { t } from '../i18n/index';
import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';

withPlugin(pictures);

/** Builds a small JPEG of one color, with EXIF saying what the camera would. */
async function jpeg(color: string, facts: ExifFacts = {}): Promise<Blob> {
	const canvas = new OffscreenCanvas(48, 36);
	const g = canvas.getContext('2d')!;
	g.fillStyle = color;
	g.fillRect(0, 0, 48, 36);
	const plain = await canvas.convertToBlob({ type: 'image/jpeg' });
	const bytes = withExif(new Uint8Array(await plain.arrayBuffer()), facts);
	return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
}

/** Builds a folder of pictures as their documents name them, and the documents. */
async function folder() {
	const files: Record<string, Blob> = {
		'IMG_10.jpg': await jpeg('red', { taken: '2024:05:02 08:00:00' }),
		'IMG_2.jpg': await jpeg('green'),
		'IMG_1.jpg': await jpeg('blue', { taken: '2024:05:03 09:00:00' })
	};
	const docs = [
		{
			picture: 'IMG_1.jpg',
			taken: '2024-05-03T09:00:00',
			camera: 'Fujifilm X-T4',
			fileSize: 2048,
			width: 48,
			height: 36
		},
		{
			picture: 'IMG_2.jpg',
			camera: 'Pixel 8',
			width: 48,
			height: 36
		},
		{
			picture: 'IMG_10.jpg',
			taken: '2024-05-02T08:00:00',
			camera: 'Fujifilm X-T4',
			location: { latitude: 50.08333, longitude: 14.41667 }
		}
	];
	return { files, docs };
}

const names = () =>
	[...document.querySelectorAll('.au-gallery-thumb .name')].map(
		(n) => n.textContent
	);
const dialog = () => document.querySelector<HTMLDialogElement>('dialog')!;

/** Shows the folder's pictures as a gallery, and `more` the folder lacks. */
async function showGallery(more: Record<string, unknown>[] = []) {
	const { files, docs } = await folder();
	await page.viewport(1400, 1000);
	await render(Preview, {
		value: [...docs, ...more],
		auiOptions: { $: { view: 'gallery' } },
		localFile: (path: string) => Promise.resolve(files[path])
	});
	await expect.poll(names).toHaveLength(docs.length + more.length);
}

describe('a gallery of the folder', () => {
	let done = () => {};
	beforeAll(async () => {
		// The last test's render is still there until the next test begins.
		cleanup();
		const { files, docs } = await folder();
		await page.viewport(1400, 1000);
		const target = document.body.appendChild(document.createElement('div'));
		const preview = mount(Preview, {
			target,
			props: {
				value: docs,
				auiOptions: { $: { view: 'gallery' } },
				localFile: (path: string) => Promise.resolve(files[path])
			}
		});
		flushSync();
		done = () => {
			unmount(preview);
			target.remove();
		};
		await vi.waitFor(() => expect(names()).toHaveLength(docs.length));
	});
	afterAll(() => done());

	it('opens one large over the page; the arrow keys step through them, Esc closes and focus goes back', async () => {
		const second = page.getByRole('button', { name: 'IMG_2.jpg' });
		// Reached by keyboard: Tab lands on the thumbnails, Enter opens one.
		(second.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => dialog().open).toBe(true);
		expect(dialog().getAttribute('aria-label')).toBe('IMG_2.jpg');
		expect(dialog().textContent).toContain(
			t('pictures.gallery.position', { at: 2, total: 3 })
		);
		expect(dialog().textContent).toContain('Pixel 8');
		await expect
			.poll(() => dialog().querySelector<HTMLImageElement>('img')?.src)
			.toMatch(/^blob:/);

		await userEvent.keyboard('{ArrowRight}');
		expect(dialog().getAttribute('aria-label')).toBe('IMG_10.jpg');
		await userEvent.keyboard('{ArrowRight}');
		expect(dialog().getAttribute('aria-label')).toBe('IMG_1.jpg');
		await userEvent.keyboard('{ArrowLeft}');
		expect(dialog().getAttribute('aria-label')).toBe('IMG_10.jpg');
		await page
			.getByRole('button', { name: t('pictures.gallery.previous') })
			.click();
		expect(dialog().getAttribute('aria-label')).toBe('IMG_2.jpg');

		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog().open).toBe(false);
		// Focus is in the preview's shadow-free DOM here: the thumbnail of the one last shown.
		expect(document.activeElement?.textContent).toContain('IMG_2.jpg');
	});

	// After the test above, which leaves them sorted by name.
	it('shows the pictures from the folder as thumbnails, by name or by date, the undated last', async () => {
		expect(names()).toEqual(['IMG_1.jpg', 'IMG_2.jpg', 'IMG_10.jpg']);
		// Each drawn once from its file into a canvas, not the full picture scaled by CSS.
		await expect
			.poll(
				() =>
					[
						...document.querySelectorAll<HTMLCanvasElement>(
							'.au-gallery-thumb canvas'
						)
					].filter((c) => c.width === 48 && c.height === 36).length
			)
			.toBe(3);
		expect(document.querySelectorAll('.au-gallery-thumb img')).toHaveLength(0);
		expect(document.querySelector('.au-gallery')?.textContent).toContain(
			t('pictures.gallery.count', { count: 3, n: '3' })
		);

		await page
			.getByRole('button', { name: t('pictures.gallery.byDate') })
			.click();
		expect(names()).toEqual(['IMG_10.jpg', 'IMG_1.jpg', 'IMG_2.jpg']);
		await expect
			.element(page.getByRole('button', { name: t('pictures.gallery.byDate') }))
			.toHaveAttribute('aria-pressed', 'true');

		// The details below, a row per picture, the location as text.
		const table = document.querySelector('.au-gallery .au-table')!;
		expect(table.querySelectorAll('tbody tr')).toHaveLength(3);
		expect(table.textContent).toContain('48 × 36');
		expect(table.textContent).toContain('50.08333, 14.41667');
	});
});

describe('a picture the gallery can not show', () => {
	it('says why: gone, unreadable, damaged, or a format the browser lacks, showing the preview it carries', async () => {
		cleanup();
		const preview = new Uint8Array(await (await jpeg('orange')).arrayBuffer());
		const files: Record<string, Blob | Error> = {
			'locked.jpg': new Error('The folder was closed'),
			'broken.jpg': new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2])]),
			'scan.tif': new Blob([tiffWith(preview) as Uint8Array<ArrayBuffer>]),
			'plain.tif': new Blob([tiffWith() as Uint8Array<ArrayBuffer>])
		};
		const pictures = ['gone.jpg', ...Object.keys(files)];
		await page.viewport(1400, 1000);
		await render(Preview, {
			value: pictures.map((picture) => ({
				picture,
				mimeType: picture.endsWith('.tif') ? 'image/tiff' : 'image/jpeg'
			})),
			auiOptions: { $: { view: 'gallery' } },
			localFile: (path: string) => {
				const f = files[path];
				return f instanceof Error ? Promise.reject(f) : Promise.resolve(f);
			}
		});
		const tooltipOn = (name: string) =>
			[...document.querySelectorAll('.au-gallery-thumb')]
				.find((b) => b.querySelector('.name')?.textContent === name)
				?.querySelector<HTMLElement>('[data-tooltip]')?.dataset.tooltip;
		await expect.poll(names, { timeout: 5000 }).toHaveLength(5);
		await expect
			.poll(() => pictures.map(tooltipOn), { timeout: 3000 })
			.toEqual([
				t('pictures.gallery.missing'),
				t('pictures.gallery.readFailed', { reason: 'The folder was closed' }),
				t('pictures.gallery.damaged'),
				t('pictures.gallery.preview', { format: 'TIFF' }),
				t('pictures.gallery.cantShow', { format: 'TIFF' })
			]);
		const scan = [...document.querySelectorAll('.au-gallery-thumb')]
			.find((b) => b.querySelector('.name')?.textContent === 'scan.tif')!
			.querySelector('img')!;
		await expect.poll(() => scan.naturalWidth).toBe(48);
	});
});

describe('a gallery', () => {
	it("the table's search narrows the thumbnails; one the folder lacks says so", async () => {
		await showGallery(
			['IMG_20.jpg', 'IMG_21.jpg', 'IMG_22.jpg'].map((picture) => ({
				picture,
				camera: 'Pixel 8'
			}))
		);
		await expect
			.poll(
				() => document.querySelectorAll('.au-gallery-thumb .unreadable').length
			)
			.toBe(3);
		await page.getByRole('button', { name: appT('table.searchItems') }).click();
		await userEvent.keyboard('Fujifilm');
		await expect.poll(names).toEqual(['IMG_1.jpg', 'IMG_10.jpg']);
		expect(document.querySelector('.au-gallery')?.textContent).toContain(
			t('pictures.gallery.countOf', { n: '2', total: '6' })
		);
	});
});
