import { describe, expect, it } from 'vitest';
import {
	bytes,
	u32be,
	u32le,
	zeros
} from '@arbitrary-ui/core/infer/binary-testing';
import { isSound, soundFormat } from './sound-format';

describe('isSound', () => {
	it('knows sound by its container and an audio codec in it, and an MP3 only by a frame at its start', () => {
		expect(isSound(bytes('ID3', [4, 0, 0, 0, 0, 0, 0]))).toBe(true);
		expect(isSound(bytes([0xff, 0xfb, 0x90, 0x64]))).toBe(true);
		expect(isSound(bytes('fLaC'))).toBe(true);
		expect(isSound(bytes('OggS', zeros(24), 'OpusHead'))).toBe(true);
		const webm = (codecs: string) =>
			bytes([0x1a, 0x45, 0xdf, 0xa3], zeros(20), codecs);
		expect(isSound(webm('A_OPUS'))).toBe(true);
		// A video: its picture track makes it the video's, though it has sound too.
		expect(isSound(webm('V_VP9 A_OPUS'))).toBe(false);
		expect(isSound(bytes(u32be(28), 'ftypM4A '))).toBe(true);
		expect(isSound(bytes(u32be(28), 'ftypisom'))).toBe(false);
		// A frame header's bits deep inside another file don't make it sound.
		expect(
			isSound(
				bytes([0xff, 0xd8, 0xff, 0xe0], zeros(100), [0xff, 0xfb, 0x90, 0x64])
			)
		).toBe(false);
		expect(isSound(bytes([0x89], 'PNG\r\n'))).toBe(false);
	});
});

describe('soundFormat', () => {
	it('reads a CBR MP3: bitrate, rate and LAME tag from its Info frame', () => {
		// MPEG-1 layer III, 320 kbps (index 14), 44.1 kHz, joint stereo; Info tag at 36 with frames.
		const frame = [0xff, 0xfb, 0xe0, 0x64];
		const info = bytes(
			frame,
			zeros(32),
			'Info',
			u32be(1),
			u32be(1000),
			zeros(100),
			'LAME3.100',
			zeros(20)
		);
		const file = new Uint8Array(1044 * 1000);
		file.set(info);
		expect(soundFormat(file)).toEqual({
			codec: 'MP3',
			lossless: false,
			sampleRate: 44100,
			channels: 2,
			duration: (1000 * 1152) / 44100,
			kbps: Math.round((file.length * 8) / ((1000 * 1152) / 44100) / 1000),
			vbr: false,
			encoder: 'LAME3.100'
		});
	});

	it('reads an MP3 behind its ID3 tag, without a Xing frame, by its bitrate', () => {
		const id3 = bytes('ID3', [4, 0, 0, 0, 0, 0, 10], zeros(10));
		const file = new Uint8Array(id3.length + 128000 / 8);
		file.set(id3);
		file.set([0xff, 0xfb, 0x90, 0xc4], id3.length);
		const f = soundFormat(file);
		expect(f).toMatchObject({
			codec: 'MP3',
			sampleRate: 44100,
			channels: 1,
			kbps: 128
		});
		expect(f.duration).toBeCloseTo(1, 1);
	});

	it('reads Opus and Vorbis in Ogg', () => {
		const page = (packet: (string | number[])[]) =>
			bytes('OggS', zeros(24), ...packet);
		expect(soundFormat(page(['OpusHead', [1, 2], zeros(10)]))).toEqual({
			codec: 'Opus',
			lossless: false,
			sampleRate: 48000,
			channels: 2
		});
		expect(
			soundFormat(page(['\x01vorbis', u32le(0), [2], u32le(44100)]))
		).toEqual({
			codec: 'Vorbis',
			lossless: false,
			channels: 2,
			sampleRate: 44100
		});
	});

	it('reads WebM by its codec ID', () => {
		expect(
			soundFormat(
				bytes([0x1a, 0x45, 0xdf, 0xa3], zeros(40), [0x86, 0x86], 'A_OPUS')
			)
		).toEqual({
			codec: 'Opus',
			lossless: false,
			sampleRate: 48000
		});
	});

	it('reads AAC and ALAC in MP4 by the sample entry', () => {
		const entry = (type: string) =>
			bytes(
				u32be(0),
				'ftyp',
				'M4A ',
				zeros(20),
				'stsd',
				zeros(8),
				u32be(36),
				type,
				zeros(16),
				[0, 2, 0, 16],
				zeros(4),
				[0xac, 0x44, 0, 0]
			);
		expect(soundFormat(entry('mp4a'))).toEqual({
			codec: 'AAC',
			lossless: false,
			channels: 2,
			sampleRate: 44100
		});
		expect(soundFormat(entry('alac'))).toMatchObject({
			codec: 'ALAC',
			lossless: true
		});
	});

	it('reads a WAV as lossless with its bit depth', () => {
		const data = 48000 * 2 * 3;
		const wav = bytes(
			'RIFF',
			u32le(36 + data),
			'WAVEfmt ',
			u32le(16),
			[1, 0, 2, 0],
			u32le(48000),
			u32le(48000 * 6),
			[6, 0, 24, 0],
			'data',
			u32le(data)
		);
		expect(soundFormat(wav)).toMatchObject({
			codec: 'WAV',
			lossless: true,
			sampleRate: 48000,
			channels: 2,
			bitDepth: 24
		});
	});

	it('reads the length WebM, Ogg and MP4 give, and the average bitrate over it', () => {
		// Matroska: TimecodeScale 1 ms (uint, 3 bytes), Duration 5000 ticks as a 4-byte float.
		const duration = new Uint8Array(4);
		new DataView(duration.buffer).setFloat32(0, 5000);
		// 625 000 bytes over 5 s: 1000 kbps.
		const webm = new Uint8Array(625000);
		webm.set(
			bytes(
				[0x1a, 0x45, 0xdf, 0xa3],
				zeros(20),
				[0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40],
				[0x44, 0x89, 0x84],
				duration,
				'A_OPUS'
			)
		);
		expect(soundFormat(webm)).toMatchObject({
			codec: 'Opus',
			duration: 5,
			kbps: 1000
		});
		// Ogg Opus: pre-skip 312 in its head; the last page's granule position 2 s and the pre-skip.
		const lastPage = bytes(
			'OggS',
			[0, 4],
			u32le(96000 + 312),
			u32le(0),
			zeros(13)
		);
		const ogg = bytes(
			'OggS',
			zeros(24),
			'OpusHead',
			[1, 2, 0x38, 0x01],
			zeros(8),
			lastPage
		);
		expect(soundFormat(ogg).duration).toBe(2);
		// MP4: mvhd version 0, timescale 1000, duration 3500.
		const mp4 = bytes(
			u32be(0),
			'ftyp',
			'M4A ',
			u32be(0),
			'mvhd',
			[0, 0, 0, 0],
			zeros(8),
			u32be(1000),
			u32be(3500),
			'stsd',
			zeros(8),
			u32be(36),
			'mp4a',
			zeros(16),
			[0, 2, 0, 16],
			zeros(4),
			[0xac, 0x44, 0, 0]
		);
		expect(soundFormat(mp4)).toMatchObject({ codec: 'AAC', duration: 3.5 });
	});

	it('knows nothing of bytes no format starts with', () => {
		expect(soundFormat(bytes('{"a":1}'))).toEqual({ codec: 'unknown' });
	});
});
