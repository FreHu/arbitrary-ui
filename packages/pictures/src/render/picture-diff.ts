// Compares two pictures pixel by pixel, for the comparison's Highlight and Two colors: both drawn at
// their own size from the top left of one frame, as the comparison shows them.

/** Holds two pictures' pixels on one frame, RGBA, `width` × `height`. */
export interface PixelPair {
	first: Uint8ClampedArray<ArrayBuffer>;
	second: Uint8ClampedArray<ArrayBuffer>;
	width: number;
	height: number;
}

/** Reads two drawn pictures' pixels, each at its own size from the top left of a frame as large as both. */
export function pixelsOf(
	first: HTMLImageElement,
	second: HTMLImageElement
): PixelPair {
	const width = Math.max(first.naturalWidth, second.naturalWidth);
	const height = Math.max(first.naturalHeight, second.naturalHeight);
	const read = (img: HTMLImageElement) => {
		const g = new OffscreenCanvas(width, height).getContext('2d', {
			willReadFrequently: true
		})!;
		g.drawImage(img, 0, 0);
		return g.getImageData(0, 0, width, height).data;
	};
	return { first: read(first), second: read(second), width, height };
}

/**
 * Marks every pixel that differs in red over a faded copy of the second picture, and counts them.
 * Ignores what font smoothing changes (pixelmatch's anti-aliasing check): text drawn again the same
 * way doesn't light up.
 */
export async function highlight(
	p: PixelPair
): Promise<{ image: ImageData; differ: number }> {
	const { default: pixelmatch } = await import('pixelmatch');
	const out = new Uint8ClampedArray(p.width * p.height * 4);
	const differ = pixelmatch(p.first, p.second, out, p.width, p.height, {
		threshold: 0.1,
		alpha: 0.2,
		diffColor: [230, 30, 30],
		// Edges font smoothing changed are left out of the count: gray, so only red reads as a difference.
		aaColor: [170, 170, 170]
	});
	return { image: new ImageData(out, p.width, p.height), differ };
}

const luminance = (d: Uint8ClampedArray, i: number) =>
	(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;

/** Tells whether a picture is mostly light (a light theme's screenshot), from every 16th pixel. */
function mostlyLight(d: Uint8ClampedArray): boolean {
	let sum = 0;
	let n = 0;
	for (let i = 0; i < d.length; i += 64) {
		sum += luminance(d, i);
		n++;
	}
	return n > 0 && sum / n > 0.5;
}

/**
 * Lays the two over each other in two colors: what stands out from the background in the first
 * shows red, in the second cyan, and what both have stays gray. What stands out is dark on a light
 * picture and light on a dark one, so the channels swap with the first picture's background.
 */
export function twoColors(p: PixelPair): ImageData {
	const out = new Uint8ClampedArray(p.width * p.height * 4);
	const light = mostlyLight(p.first);
	for (let i = 0; i < out.length; i += 4) {
		const a = luminance(p.first, i) * 255;
		const b = luminance(p.second, i) * 255;
		const [red, cyan] = light ? [b, a] : [a, b];
		out[i] = red;
		out[i + 1] = cyan;
		out[i + 2] = cyan;
		out[i + 3] = 255;
	}
	return new ImageData(out, p.width, p.height);
}
