import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { highlight, twoColors, type PixelPair } from './picture-diff';

// Node has no ImageData; the specs read only its pixels.
beforeAll(() =>
	vi.stubGlobal(
		'ImageData',
		class {
			data: Uint8ClampedArray;
			constructor(data: Uint8ClampedArray) {
				this.data = data;
			}
		}
	)
);
afterAll(() => vi.unstubAllGlobals());

/** Builds two 4×4 pictures of one color, the second with `changed` pixels (by index) in another. */
function pair(
	background: number[],
	ink: number[],
	changed: number[],
	firstInk: number[] = []
): PixelPair {
	const picture = (marked: number[]) => {
		const d = new Uint8ClampedArray(4 * 4 * 4);
		for (let p = 0; p < 16; p++)
			d.set([...(marked.includes(p) ? ink : background), 255], p * 4);
		return d;
	};
	return {
		first: picture(firstInk),
		second: picture(changed),
		width: 4,
		height: 4
	};
}

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const at = (d: ImageData, p: number) => [...d.data.slice(p * 4, p * 4 + 3)];

describe('comparing two pictures pixel by pixel', () => {
	it('Highlight counts the pixels that differ and marks them red', async () => {
		const { image, differ } = await highlight(pair(WHITE, BLACK, [5, 10]));
		expect(differ).toBe(2);
		expect(at(image, 5)).toEqual([230, 30, 30]);
		expect(at(image, 0)).not.toEqual([230, 30, 30]);
	});

	it('Highlight counts none in two equal pictures', async () => {
		expect((await highlight(pair(WHITE, BLACK, []))).differ).toBe(0);
	});

	it("Two colors shows the first's ink red and the second's cyan, on a light picture and a dark one", () => {
		// Ink only in the first at 3, only in the second at 5, in both at 9.
		for (const [background, ink] of [
			[WHITE, BLACK],
			[BLACK, WHITE]
		]) {
			const image = twoColors(pair(background, ink, [5, 9], [3, 9]));
			expect(at(image, 3)).toEqual([255, 0, 0]);
			expect(at(image, 5)).toEqual([0, 255, 255]);
			expect(at(image, 9)).toEqual(ink);
			expect(at(image, 0)).toEqual(background);
		}
	});
});
