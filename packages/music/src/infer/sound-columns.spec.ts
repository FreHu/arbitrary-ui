import { describe, expect, it } from 'vitest';
import {
	bytes,
	u32be,
	u32le,
	zeros
} from '@arbitrary-ui/core/infer/binary-testing';
import { soundColumns } from './sound-columns';

const syncsafe = (n: number) => [
	(n >> 21) & 127,
	(n >> 14) & 127,
	(n >> 7) & 127,
	n & 127
];
const frame = (id: string, body: Uint8Array) =>
	bytes(id, u32be(body.length), [0, 0], body);

/** Wraps `parts` as a file, counting the bytes each read of it takes. */
function counted(...parts: Uint8Array[]) {
	const file = new Blob(parts as Uint8Array<ArrayBuffer>[]);
	const reads: number[] = [];
	const spy = {
		size: file.size,
		slice(start = 0, end = file.size) {
			reads.push(Math.min(end, file.size) - start);
			return file.slice(start, end);
		}
	} as Blob;
	return { file: spy, read: () => reads.reduce((a, b) => a + b, 0) };
}

describe("a song's columns in a folder's table", () => {
	it('reads the artist behind a cover longer than the reading allows, and an MP3’s length by its size', async () => {
		const cover = new Uint8Array(400 * 1024);
		const frames = bytes(
			frame('APIC', bytes([0], 'image/png', [0], [3], [0], cover)),
			frame('TPE1', bytes([0], 'Iron Maiden')),
			frame('TALB', bytes([0], 'Dance Of Death'))
		);
		const tag = bytes('ID3', [3, 0, 0], syncsafe(frames.length), frames);
		// MPEG-1 layer III, 128 kbps, 44.1 kHz, mono, without a Xing frame: a minute of it.
		const audio = new Uint8Array((128000 / 8) * 60);
		audio.set([0xff, 0xfb, 0x90, 0xc4]);
		const { file, read } = counted(tag, audio);
		const got = await soundColumns(file);
		expect(got).toMatchObject({
			artist: 'Iron Maiden',
			album: 'Dance Of Death'
		});
		expect(got.length).toBeCloseTo(60, 0);
		// The tag, a little past it, and the end: not the minute of audio.
		expect(read()).toBeLessThan(tag.length + 256 * 1024);
	});

	it('reads an Ogg’s length from its last page, at the end of the file', async () => {
		const page = (granule: number, ...packet: (string | number[])[]) =>
			bytes('OggS', [0, 0], u32le(granule), u32le(0), zeros(14), ...packet);
		// Opus, two channels, a pre-skip of 312 samples; ten seconds at 48 kHz.
		const head = page(0, 'OpusHead', [1, 2], [312 & 255, 312 >> 8], zeros(8));
		const { file, read } = counted(
			head,
			new Uint8Array(2 * 1024 * 1024),
			page(480000 + 312)
		);
		expect(await soundColumns(file)).toEqual({ length: 10 });
		expect(read()).toBeLessThan(256 * 1024);
	});
});
