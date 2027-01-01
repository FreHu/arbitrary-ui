// Reads what an image file's own headers say: its format, size, bit depth, colors, frames and DPI,
// and the text a PNG carries (an AI image tool's prompt and settings, a ComfyUI workflow). Read
// from the bytes by each format's spec: PNG chunks (w3.org/TR/png-3), JPEG markers (ITU T.81)
// with JFIF's density, GIF blocks (GIF89a), WebP's RIFF chunks, ISO BMFF's `ispe` (AVIF, HEIC),
// BMP's header. EXIF, XMP and ICC are exifr's (image.ts).
import {
	ascii,
	u16be,
	u16le,
	u24le,
	u32be,
	u32le
} from '@arbitrary-ui/core/infer/binary';
import { setOwn } from '@arbitrary-ui/core/infer/record';

export interface ImageFormat {
	format:
		| 'JPEG'
		| 'PNG'
		| 'GIF'
		| 'WebP'
		| 'AVIF'
		| 'HEIC'
		| 'TIFF'
		| 'BMP'
		| 'unknown';
	width?: number;
	height?: number;
	/** Holds the bits per channel. */
	bitDepth?: number;
	/** Names the color model: `RGB`, `RGB with alpha`, `grayscale`, `palette`, `CMYK`… */
	color?: string;
	/** Counts the frames, more than one for an animation. */
	frames?: number;
	/** Holds an animation's frames as its headers lay them out, and how often it plays. */
	animation?: Animation;
	/** Holds the pixels per inch the file asks to be printed at. */
	dpi?: number;
	/** Holds a PNG's text chunks (tEXt, zTXt, iTXt), by keyword. */
	text?: Record<string, string>;
	/** Holds a block of EXIF (TIFF) data where exifr wouldn't find it itself: a WebP's EXIF chunk. */
	exif?: Uint8Array;
}

/**
 * Describes one frame of an animation: how long it shows, the part of the image it draws (a frame
 * often redraws only what changed), and what is left of it before the next: `keep` it, clear it to
 * the `background`, or put back the `previous` image.
 */
export interface AnimationFrame {
	durationMs: number;
	left: number;
	top: number;
	width: number;
	height: number;
	disposal: 'keep' | 'background' | 'previous';
}

/** Holds an animation: its frames, and how many times it plays (0: forever). */
export interface Animation {
	plays: number;
	frames: AnimationFrame[];
}

const PNG_COLOR: Record<number, string> = {
	0: 'grayscale',
	2: 'RGB',
	3: 'palette',
	4: 'grayscale with alpha',
	6: 'RGB with alpha'
};

/**
 * Decides whether a file's first bytes are an image, by its format's signature. A BMP's two letters
 * also need its header's size, or a CSV starting "BMW," would be one.
 */
export function isImage(head: Uint8Array): boolean {
	if (u32be(head, 0) === 0x89504e47) return true;
	if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return true;
	if (ascii(head, 0, 4) === 'GIF8') return true;
	if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP') return true;
	if (ascii(head, 4, 4) === 'ftyp')
		return /^(avif|avis|heic|heix|hevc|mif1|msf1)$/.test(ascii(head, 8, 4));
	const tiff = ascii(head, 0, 4);
	if (tiff === 'II*\0' || tiff === 'MM\0*') return true;
	return ascii(head, 0, 2) === 'BM' && [40, 108, 124].includes(u32le(head, 14));
}

export async function imageFormat(bytes: Uint8Array): Promise<ImageFormat> {
	if (u32be(bytes, 0) === 0x89504e47) return png(bytes);
	if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpeg(bytes);
	if (ascii(bytes, 0, 4) === 'GIF8') return gif(bytes);
	if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP')
		return webp(bytes);
	if (ascii(bytes, 4, 4) === 'ftyp') return isoBmff(bytes);
	if (ascii(bytes, 0, 2) === 'BM') return bmp(bytes);
	const tiff = ascii(bytes, 0, 4);
	if (tiff === 'II*\0' || tiff === 'MM\0*') return { format: 'TIFF' };
	return { format: 'unknown' };
}

/** Inflates zlib-wrapped data (zTXt, a compressed iTXt); returns undefined if it won't. */
async function inflate(data: Uint8Array): Promise<Uint8Array | undefined> {
	try {
		const stream = new Blob([data as Uint8Array<ArrayBuffer>])
			.stream()
			.pipeThrough(new DecompressionStream('deflate'));
		return new Uint8Array(await new Response(stream).arrayBuffer());
	} catch {
		return undefined;
	}
}

async function png(bytes: Uint8Array): Promise<ImageFormat> {
	const out: ImageFormat = { format: 'PNG' };
	const frames: AnimationFrame[] = [];
	let plays = 0;
	const text: Record<string, string> = {};
	const latin1 = new TextDecoder('latin1');
	const utf8 = new TextDecoder();
	for (let p = 8; p + 8 <= bytes.length;) {
		const length = u32be(bytes, p);
		const type = ascii(bytes, p + 4, 4);
		const data = bytes.subarray(p + 8, p + 8 + length);
		if (type === 'IHDR') {
			out.width = u32be(data, 0);
			out.height = u32be(data, 4);
			out.bitDepth = data[8];
			out.color = PNG_COLOR[data[9]];
		} else if (type === 'acTL') {
			out.frames = u32be(data, 0);
			plays = u32be(data, 4);
		} else if (type === 'fcTL' && length >= 26) {
			// The delay is a fraction of a second; a denominator of 0 means hundredths.
			const den = u16be(data, 22) || 100;
			frames.push({
				width: u32be(data, 4),
				height: u32be(data, 8),
				left: u32be(data, 12),
				top: u32be(data, 16),
				durationMs: shownMs(Math.round((u16be(data, 20) * 1000) / den)),
				// APNG numbers its disposals one lower than GIF.
				disposal: DISPOSAL[data[24] + 1] ?? 'keep'
			});
		}
		// Pixels per metre, when the unit says metres: 2835 is 72 dpi.
		else if (type === 'pHYs' && data[8] === 1)
			out.dpi = Math.round(u32be(data, 0) * 0.0254);
		else if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
			const nul = data.indexOf(0);
			const keyword = nul > 0 ? latin1.decode(data.subarray(0, nul)) : '';
			// XMP rides in a text chunk by this name; it's metadata, read as such (image.ts).
			if (keyword && keyword !== 'XML:com.adobe.xmp') {
				const value = await chunkText(
					type,
					data.subarray(nul + 1),
					latin1,
					utf8
				);
				if (value !== undefined) setOwn(text, keyword, value);
			}
		} else if (type === 'IEND') break;
		p += 12 + length;
	}
	if (Object.keys(text).length) out.text = text;
	// acTL's count stands where the frames' own chunks lie beyond what was read.
	return frames.length > 1 ? animated(out, frames, plays) : out;
}

/** Reads a text chunk's text after its keyword: tEXt as written, zTXt inflated, iTXt as its flag says. */
async function chunkText(
	type: string,
	rest: Uint8Array,
	latin1: TextDecoder,
	utf8: TextDecoder
): Promise<string | undefined> {
	if (type === 'tEXt') return latin1.decode(rest);
	if (type === 'zTXt') {
		const inflated = await inflate(rest.subarray(1));
		return inflated && latin1.decode(inflated);
	}
	// iTXt: compressed flag, method, language\0, translated keyword\0, then UTF-8 text.
	const compressed = rest[0] === 1;
	const language = rest.indexOf(0, 2);
	const translated = rest.indexOf(0, language + 1);
	if (language < 0 || translated < 0) return undefined;
	const body = rest.subarray(translated + 1);
	if (!compressed) return utf8.decode(body);
	const inflated = await inflate(body);
	return inflated && utf8.decode(inflated);
}

const JPEG_COLOR: Record<number, string> = {
	1: 'grayscale',
	3: 'RGB',
	4: 'CMYK'
};

function jpeg(bytes: Uint8Array): ImageFormat {
	const out: ImageFormat = { format: 'JPEG' };
	for (let p = 2; p + 4 <= bytes.length;) {
		if (bytes[p] !== 0xff) {
			p++;
			continue;
		}
		const marker = bytes[p + 1];
		// Padding, and markers that stand alone.
		if (
			marker === 0xff
			|| (marker >= 0xd0 && marker <= 0xd9)
			|| marker === 0x01
		) {
			p += 2;
			continue;
		}
		const length = u16be(bytes, p + 2);
		const at = p + 4;
		// JFIF's density: units 1 dots per inch, 2 per centimetre.
		if (marker === 0xe0 && ascii(bytes, at, 5) === 'JFIF\0') {
			const units = bytes[at + 7];
			const x = u16be(bytes, at + 8);
			if (units === 1) out.dpi = x;
			else if (units === 2) out.dpi = Math.round(x * 2.54);
		}
		// A start of frame (not DHT C4, JPG C8, DAC CC): precision, height, width, components.
		if (
			marker >= 0xc0
			&& marker <= 0xcf
			&& marker !== 0xc4
			&& marker !== 0xc8
			&& marker !== 0xcc
		) {
			out.bitDepth = bytes[at];
			out.height = u16be(bytes, at + 1);
			out.width = u16be(bytes, at + 3);
			out.color = JPEG_COLOR[bytes[at + 5]];
			break;
		}
		p += 2 + length;
	}
	return out;
}

/** Names GIF's and APNG's disposal methods by their number; anything else keeps the frame. */
const DISPOSAL: Record<number, AnimationFrame['disposal']> = {
	2: 'background',
	3: 'previous'
};

/**
 * Holds how long a frame shows as browsers play it: they show one asking for 10 ms or less for
 * 100 ms (Chromium's and Firefox's rule), as GIFs written with no delay expect.
 */
const shownMs = (ms: number) => (ms <= 10 ? 100 : ms);

/** Adds an animation of more than one frame to `out`, with its count. */
function animated(
	out: ImageFormat,
	frames: AnimationFrame[],
	plays: number
): ImageFormat {
	if (frames.length > 1) {
		out.frames = frames.length;
		out.animation = { plays, frames };
	}
	return out;
}

/**
 * Reads GIF: the screen's size, and its frames by their image descriptors, each with the delay
 * and disposal its graphic control extension gives it; how often it plays from the NETSCAPE2.0
 * extension (none: once).
 */
function gif(bytes: Uint8Array): ImageFormat {
	const out: ImageFormat = {
		format: 'GIF',
		width: u16le(bytes, 6),
		height: u16le(bytes, 8),
		color: 'palette'
	};
	const flags = bytes[10];
	let p = 13 + (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
	const frames: AnimationFrame[] = [];
	let plays = 1;
	/** Holds the graphic control extension read last: it governs the image after it. */
	let control = { delayMs: 0, disposal: 'keep' as AnimationFrame['disposal'] };
	const skipBlocks = () => {
		while (p < bytes.length && bytes[p] !== 0) p += bytes[p] + 1;
		p++;
	};
	while (p < bytes.length) {
		const block = bytes[p];
		if (block === 0x3b) break;
		if (block === 0x21) {
			const label = bytes[p + 1];
			if (label === 0xf9 && bytes[p + 2] === 4)
				control = {
					delayMs: u16le(bytes, p + 4) * 10,
					disposal: DISPOSAL[(bytes[p + 3] >> 2) & 7] ?? 'keep'
				};
			else if (
				label === 0xff
				&& ascii(bytes, p + 3, 11) === 'NETSCAPE2.0'
				&& bytes[p + 15] === 1
			) {
				// 0 loops forever; n loops n times after the first play.
				const loops = u16le(bytes, p + 16);
				plays = loops === 0 ? 0 : loops + 1;
			}
			p += 2;
			skipBlocks();
		} else if (block === 0x2c) {
			frames.push({
				durationMs: shownMs(control.delayMs),
				left: u16le(bytes, p + 1),
				top: u16le(bytes, p + 3),
				width: u16le(bytes, p + 5),
				height: u16le(bytes, p + 7),
				disposal: control.disposal
			});
			control = { delayMs: 0, disposal: 'keep' };
			const local = bytes[p + 9];
			p += 10 + (local & 0x80 ? 3 * 2 ** ((local & 7) + 1) : 0) + 1;
			skipBlocks();
		} else break;
	}
	return animated(out, frames, plays);
}

function webp(bytes: Uint8Array): ImageFormat {
	const out: ImageFormat = { format: 'WebP' };
	const frames: AnimationFrame[] = [];
	let plays = 0;
	for (let p = 12; p + 8 <= bytes.length;) {
		const type = ascii(bytes, p, 4);
		const length = u32le(bytes, p + 4);
		const at = p + 8;
		if (type === 'VP8X') {
			out.width = u24le(bytes, at + 4) + 1;
			out.height = u24le(bytes, at + 7) + 1;
		} else if (type === 'VP8 ' && out.width === undefined) {
			out.width = u16le(bytes, at + 6) & 0x3fff;
			out.height = u16le(bytes, at + 8) & 0x3fff;
			out.color = 'RGB';
		} else if (type === 'VP8L' && out.width === undefined) {
			const bits = u32le(bytes, at + 1);
			out.width = (bits & 0x3fff) + 1;
			out.height = ((bits >> 14) & 0x3fff) + 1;
			out.color = (bits >> 28) & 1 ? 'RGB with alpha' : 'RGB';
		} else if (type === 'ANIM' && length >= 6) plays = u16le(bytes, at + 4);
		// Its offsets are halved, its sizes less one; bit 0 of its flags clears it to the background.
		else if (type === 'ANMF' && length >= 16)
			frames.push({
				left: u24le(bytes, at) * 2,
				top: u24le(bytes, at + 3) * 2,
				width: u24le(bytes, at + 6) + 1,
				height: u24le(bytes, at + 9) + 1,
				durationMs: shownMs(u24le(bytes, at + 12)),
				disposal: bytes[at + 15] & 1 ? 'background' : 'keep'
			});
		else if (type === 'EXIF') {
			const block = bytes.subarray(at, at + length);
			// Some writers keep JPEG's "Exif\0\0" before the TIFF header.
			out.exif = ascii(block, 0, 4) === 'Exif' ? block.subarray(6) : block;
		}
		p = at + length + (length & 1);
	}
	return animated(out, frames, plays);
}

/** Reads AVIF and HEIC: the brand in `ftyp`, the size in the image's `ispe` property. */
function isoBmff(bytes: Uint8Array): ImageFormat {
	const brand = ascii(bytes, 8, 4);
	const format = brand === 'avif' || brand === 'avis' ? 'AVIF' : 'HEIC';
	const near = bytes.subarray(0, Math.min(bytes.length, 1 << 16));
	for (let i = 0; i + 16 <= near.length; i++)
		if (near[i] === 0x69 && ascii(near, i, 4) === 'ispe')
			return {
				format,
				width: u32be(near, i + 8),
				height: u32be(near, i + 12)
			};
	return { format };
}

/** Reads BMP: its size; the height is negative for an image stored top down. */
function bmp(bytes: Uint8Array): ImageFormat {
	return {
		format: 'BMP',
		width: u32le(bytes, 18),
		height: Math.abs(u32le(bytes, 22) | 0)
	};
}
