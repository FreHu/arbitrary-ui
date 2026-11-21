import { afterAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { picturesCore } from '../core';
import {
	bytes,
	u16be,
	u16le,
	u24le,
	u32be,
	u32le
} from '@arbitrary-ui/core/infer/binary-testing';
import { isPicture, pictureFormat } from './picture-format';
import { pictureColumns, pictureDocument } from './picture';
import { exifBlock } from './exif-testing';

/** Builds a PNG chunk; the CRC isn't checked by the reader, so zeros stand in for it. */
const chunk = (type: string, data: number[] | Uint8Array) =>
	bytes(u32be(data.length), type, data, [0, 0, 0, 0]);

/** Builds a PNG: its signature, a W×H header of the bit depth and colour type, `more` chunks, its end. */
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

/** Builds a JPEG's start of frame: 8-bit, H×W, three components. */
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

describe("a picture's columns in a folder's table", () => {
	// Its words: the dimensions are a message.
	install(picturesCore);
	afterAll(() => uninstall('pictures'));

	it('reads its dimensions, when and with what it was taken, from its start alone', async () => {
		const exif = exifBlock({
			make: 'Fujifilm',
			model: 'X-T4',
			taken: '2024:05:01 14:22:10'
		});
		const head = bytes(
			[0xff, 0xd8],
			[0xff, 0xe1],
			u16be(2 + 6 + exif.length),
			'Exif\0\0',
			exif,
			frame(3000, 4000)
		);
		// The picture's own data, megabytes of it, isn't read.
		const file = new Blob([
			head as Uint8Array<ArrayBuffer>,
			new Uint8Array(5 * 1024 * 1024),
			new Uint8Array([0xff, 0xd9])
		]);
		let read = 0;
		const spy = {
			size: file.size,
			slice(start = 0, end = file.size) {
				read += Math.min(end, file.size) - start;
				return file.slice(start, end);
			}
		} as Blob;
		const got = await pictureColumns(spy);
		expect(got).toEqual({
			dimensions: expect.stringMatching(/^4\D?000 × 3\D?000$/),
			taken: '2024-05-01T14:22:10',
			camera: 'Fujifilm X-T4'
		});
		expect(read).toBeLessThanOrEqual(256 * 1024);
	});
});

describe('pictureDocument', () => {
	it('names the picture, then what its headers and its EXIF say: camera, exposure, when with its offset, where', async () => {
		const exif = exifBlock({
			make: 'Fujifilm',
			model: 'X-T4',
			taken: '2024:05:01 14:22:10',
			offset: '+02:00',
			exposure: true,
			gps: {
				lat: [50, 5],
				lon: [14, 25],
				altitude: 200
			}
		});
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
			fileSize: jpeg.length,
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
			fileSize: picture.length,
			width: 2,
			height: 2,
			bitDepth: 8,
			color: 'RGB',
			text: { prompt: '{"3":{"class_type":"KSampler"}}' }
		});
	});
});
