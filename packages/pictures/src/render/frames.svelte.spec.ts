import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
	renderView,
	showWithFiles,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import { pictures } from '../viewer';
import { pictureDocument } from '../infer/picture';
import { t } from '../i18n/index';
import { FrameDecoder } from './frame-decoder';

withPlugin(pictures);

/**
 * Builds a 1×1 GIF that plays a white frame for 0.5 s, then a black one for 0.2 s, forever. The
 * image data is LZW at a minimum code size of 2: clear, the palette's index, end.
 */
function blink(): Uint8Array<ArrayBuffer> {
	const frame = (delay: number, index: 0 | 1) => [
		...[0x21, 0xf9, 4, 0, delay, 0, 0, 0],
		...[0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0],
		...[2, 2, index === 0 ? 0x44 : 0x4c, 0x01, 0]
	];
	return new Uint8Array([
		...new TextEncoder().encode('GIF89a'),
		...[1, 0, 1, 0, 0x80, 0, 0],
		...[255, 255, 255, 0, 0, 0],
		...[0x21, 0xff, 11, ...new TextEncoder().encode('NETSCAPE2.0')],
		...[3, 1, 0, 0, 0],
		...frame(50, 0),
		...frame(20, 1),
		0x3b
	]);
}

const thumbs = () => [
	...document.querySelectorAll<HTMLCanvasElement>('.au-frames canvas')
];
/** Reads a canvas's first pixel, red green blue. */
const pixel = (c: HTMLCanvasElement) => [
	...c.getContext('2d')!.getImageData(0, 0, 1, 1).data.slice(0, 3)
];

describe("an animated picture's frames", () => {
	it('show as a filmstrip above their table, each decoded whole, a click showing one large', async () => {
		const bytes = blink();
		const doc = await pictureDocument('blink.gif', bytes);
		expect(doc.animation).toMatchObject({
			durationMs: 700,
			plays: 'forever'
		});
		await showWithFiles(doc, {
			'blink.gif': new Blob([bytes], { type: 'image/gif' })
		});

		await expect.poll(() => thumbs().length).toBe(2);
		expect(thumbs().map(pixel)).toEqual([
			[255, 255, 255],
			[0, 0, 0]
		]);
		const strip = document.querySelector('.au-frames')!;
		expect(strip.textContent).toContain('500 ms');
		// Above the frames' table.
		const table = [...document.querySelectorAll('table')].find((el) =>
			el.textContent?.includes('Disposal')
		)!;
		expect(
			strip.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();

		document.querySelectorAll<HTMLButtonElement>('.au-frames-thumb')[1].click();
		const large = () =>
			document.querySelector<HTMLCanvasElement>('.au-frames-large canvas');
		await expect.poll(() => large()?.width).toBe(1);
		expect(pixel(large()!)).toEqual([0, 0, 0]);
		expect(document.querySelector('.au-frames-large')?.textContent).toContain(
			t('pictures.frames.position', { at: '2', total: '2' })
		);
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => pixel(large()!)).toEqual([255, 255, 255]);
	});

	it("a frame's row revealed (Alt+click where the host has no text to show it in) focuses the frame in the strip", async () => {
		const bytes = blink();
		await renderView(Preview, {
			value: await pictureDocument('blink.gif', bytes),
			localFile: () =>
				Promise.resolve(new Blob([bytes], { type: 'image/gif' })),
			reveal: { path: ['animation', 'frames', 1], seq: 1 }
		});
		const buttons = () =>
			document.querySelectorAll<HTMLButtonElement>('.au-frames-thumb');
		await expect
			.poll(() => buttons()[1]?.classList.contains('picked'))
			.toBe(true);
		expect(document.activeElement).toBe(buttons()[1]);
		expect(buttons()[0].classList.contains('picked')).toBe(false);
	});
});

describe('FrameDecoder', () => {
	it('gives nothing for the decodes under way when it closes, instead of failing them', async () => {
		const decoder = new FrameDecoder(
			new Blob([blink()], { type: 'image/gif' }),
			'image/gif'
		);
		const pending = [decoder.frame(0), decoder.thumbnail(1)];
		decoder.close();
		expect(await Promise.all(pending)).toEqual([undefined, undefined]);
		expect(await decoder.frame(0)).toBeUndefined();
	});
});
