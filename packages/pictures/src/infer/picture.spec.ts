import { describe, expect, it } from 'vitest';
import {
	bytes,
	u16be,
	u16le,
	u24le,
	u32be,
	u32le
} from '@arbitrary-ui/core/infer/binary-testing';
import { isPicture, pictureFormat } from './picture-format';
import { pictureDocument } from './picture';

/** A PNG chunk; the CRC isn't checked by the reader, so zeros stand in for it. */
const chunk = (type: string, data: number[] | Uint8Array) =>
	bytes(u32be(data.length), type, data, [0, 0, 0, 0]);

/** A PNG: its signature, a W×H header of the bit depth and colour type, `more` chunks, its end. */
const png = (
	w: number,
	h: number,
	depth: number,
	colour: number,
	...more: Uint8Array[]
) =>
	bytes(
		[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
		chunk('IHDR', [...u32be(w), ...u32be(h), depth, colour, 0, 0, 0]),
		...more,
		chunk('IEND', [])
	);

/** A JPEG's start of frame: 8-bit, H×W, three components. */
const frame = (h: number, w: number) =>
	bytes(
		[0xff, 0xc0],
		u16be(17),
		[8],
		u16be(h),
		u16be(w),
		[3],
		new Array(9).fill(0)
	);

async function deflate(s: string): Promise<Uint8Array> {
	const stream = new Blob([new TextEncoder().encode(s)])
		.stream()
		.pipeThrough(new CompressionStream('deflate'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * A little-endian TIFF block as EXIF writes one: IFD0 (Make, Model, pointers), the EXIF IFD
 * (exposure 1/250 s, f/2.8, ISO 400, 35 mm, taken 2024-05-01 14:22:10 +02:00) and the GPS IFD
 * (50° 5' 0" N, 14° 25' 0" E, 200 m up).
 */
function exifBlock(): Uint8Array {
	type Entry = [tag: number, type: number, count: number, value: number[]];
	const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);
	const rational = (...pairs: [number, number][]) =>
		pairs.flatMap(([n, d]) => [...u32le(n), ...u32le(d)]);
	// Laid out after the header: IFD0, then the EXIF IFD, then GPS, then values too long for an entry.
	const ifd0: Entry[] = [
		[0x010f, 2, 0, ascii('Fujifilm')],
		[0x0110, 2, 0, ascii('X-T4')],
		[0x8769, 4, 1, []],
		[0x8825, 4, 1, []]
	];
	const exif: Entry[] = [
		[0x829a, 5, 1, rational([1, 250])],
		[0x829d, 5, 1, rational([28, 10])],
		[0x8827, 3, 1, u16le(400).concat(0, 0)],
		[0x9003, 2, 0, ascii('2024:05:01 14:22:10')],
		[0x9011, 2, 0, ascii('+02:00')],
		[0x920a, 5, 1, rational([35, 1])]
	];
	const gps: Entry[] = [
		[0x0001, 2, 2, ascii('N').concat(0, 0)],
		[0x0002, 5, 3, rational([50, 1], [5, 1], [0, 1])],
		[0x0003, 2, 2, ascii('E').concat(0, 0)],
		[0x0004, 5, 3, rational([14, 1], [25, 1], [0, 1])],
		[0x0006, 5, 1, rational([200, 1])]
	];
	const ifdSize = (e: Entry[]) => 2 + e.length * 12 + 4;
	const exifAt = 8 + ifdSize(ifd0);
	const gpsAt = exifAt + ifdSize(exif);
	let dataAt = gpsAt + ifdSize(gps);
	const data: number[] = [];
	const write = (entries: Entry[]) => {
		const out = [...u16le(entries.length)];
		for (const [tag, type, count, value] of entries) {
			const n = type === 2 && count === 0 ? value.length : count;
			let field: number[];
			if (tag === 0x8769) field = u32le(exifAt);
			else if (tag === 0x8825) field = u32le(gpsAt);
			else if (value.length <= 4) field = [...value, 0, 0, 0, 0].slice(0, 4);
			else {
				field = u32le(dataAt);
				data.push(...value);
				dataAt += value.length;
			}
			out.push(...u16le(tag), ...u16le(type), ...u32le(n), ...field);
		}
		return out.concat(0, 0, 0, 0);
	};
	return bytes(
		'II',
		[42, 0],
		u32le(8),
		write(ifd0),
		write(exif),
		write(gps),
		data
	);
}

describe('pictureFormat', () => {
	it("reads a PNG's size, colours, frames and DPI, and its text, compressed or not", async () => {
		const picture = png(
			640,
			480,
			16,
			6,
			chunk('acTL', [...u32be(12), ...u32be(0)]),
			chunk('pHYs', [...u32be(11811), ...u32be(11811), 1]),
			chunk('tEXt', bytes('parameters\0', 'a cat, 20 steps')),
			chunk(
				'iTXt',
				bytes('XML:com.adobe.xmp\0', [0, 0], '\0\0', '<x:xmpmeta/>')
			),
			chunk('zTXt', bytes('Comment\0', [0], await deflate('made by hand'))),
			chunk(
				'iTXt',
				bytes('Title\0', [1, 0], 'cs\0', 'Název\0', await deflate('Kočka'))
			)
		);
		expect(await pictureFormat(picture)).toEqual({
			format: 'PNG',
			width: 640,
			height: 480,
			bitDepth: 16,
			color: 'RGB with alpha',
			frames: 12,
			dpi: 300,
			text: {
				parameters: 'a cat, 20 steps',
				Comment: 'made by hand',
				Title: 'Kočka'
			}
		});
	});

	it("reads a JPEG's size, depth and colours from its frame, and its DPI from JFIF", async () => {
		const jpeg = bytes(
			[0xff, 0xd8],
			[0xff, 0xe0],
			u16be(16),
			'JFIF\0',
			[1, 1, 1],
			u16be(240),
			u16be(240),
			[0, 0],
			frame(3000, 4000),
			[0xff, 0xd9]
		);
		expect(await pictureFormat(jpeg)).toEqual({
			format: 'JPEG',
			width: 4000,
			height: 3000,
			bitDepth: 8,
			color: 'RGB',
			dpi: 240
		});
	});

	it("counts a GIF's frames, and a WebP's, and reads their size", async () => {
		const gifFrame = bytes(
			[0x21, 0xf9, 4, 0, 0, 0, 0, 0],
			[0x2c],
			u16le(0),
			u16le(0),
			u16le(2),
			u16le(2),
			[0],
			[2, 2, 0x4c, 0x01, 0]
		);
		const gif = bytes(
			'GIF89a',
			u16le(120),
			u16le(80),
			[0x80, 0, 0],
			new Array(6).fill(0),
			gifFrame,
			gifFrame,
			[0x3b]
		);
		expect(await pictureFormat(gif)).toEqual({
			format: 'GIF',
			width: 120,
			height: 80,
			color: 'palette',
			frames: 2
		});
		const vp8x = bytes(
			'VP8X',
			u32le(10),
			[0x02, 0, 0, 0],
			u24le(1919),
			u24le(1079)
		);
		const anmf = bytes('ANMF', u32le(2), [0, 0]);
		const body = bytes('WEBP', vp8x, anmf, anmf, anmf);
		const webp = bytes('RIFF', u32le(body.length), body);
		expect(await pictureFormat(webp)).toEqual({
			format: 'WebP',
			width: 1920,
			height: 1080,
			frames: 3
		});
	});

	it('reads a BMP stored top down by its negative height', async () => {
		const bmp = bytes(
			'BM',
			new Array(16).fill(0),
			u32le(300),
			u32le(-200 >>> 0),
			[1, 0, 24, 0]
		);
		expect(await pictureFormat(bmp)).toEqual({
			format: 'BMP',
			width: 300,
			height: 200
		});
	});
});

describe('isPicture', () => {
	it('knows a picture by its signature, and a BMP only with its header size', () => {
		expect(isPicture(png(1, 1, 8, 2))).toBe(true);
		expect(isPicture(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
		expect(isPicture(bytes(u32be(28), 'ftypavif'))).toBe(true);
		expect(isPicture(bytes(u32be(28), 'ftypM4A '))).toBe(false);
		expect(isPicture(bytes('BM', new Array(12).fill(0), u32le(40)))).toBe(true);
		// A CSV of cars starts with the same two letters.
		expect(isPicture(bytes('BMW,320d,2019\nAudi,A4,2020\n'))).toBe(false);
		expect(isPicture(bytes('{"a":1}'))).toBe(false);
	});
});

describe('pictureDocument', () => {
	it('names the picture, then what its headers and its EXIF say: camera, exposure, when with its offset, where', async () => {
		const exif = exifBlock();
		const jpeg = bytes(
			[0xff, 0xd8],
			[0xff, 0xe1],
			u16be(2 + 6 + exif.length),
			'Exif\0\0',
			exif,
			frame(3000, 4000),
			[0xff, 0xd9]
		);
		expect(await pictureDocument('cat.jpg', jpeg)).toEqual({
			picture: 'cat.jpg',
			format: 'JPEG',
			mimeType: 'image/jpeg',
			width: 4000,
			height: 3000,
			bitDepth: 8,
			color: 'RGB',
			taken: '2024-05-01T14:22:10+02:00',
			camera: 'Fujifilm X-T4',
			exposure: '1/250 s',
			aperture: 'f/2.8',
			ISO: 400,
			focalLength: '35 mm',
			location: {
				latitude: 50 + 5 / 60,
				longitude: 14 + 25 / 60,
				altitude: '200 m'
			}
		});
	});

	it("a picture with no EXIF is what its headers say; a PNG's text comes along", async () => {
		const picture = png(
			2,
			2,
			8,
			2,
			chunk('tEXt', bytes('prompt\0', '{"3":{"class_type":"KSampler"}}'))
		);
		expect(await pictureDocument('render.png', picture)).toEqual({
			picture: 'render.png',
			format: 'PNG',
			mimeType: 'image/png',
			width: 2,
			height: 2,
			bitDepth: 8,
			color: 'RGB',
			text: { prompt: '{"3":{"class_type":"KSampler"}}' }
		});
	});
});
