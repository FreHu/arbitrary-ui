import { describe, expect, it } from 'vitest';
import { soundTags } from './sound-tags';

const bytes = (...parts: (number[] | Uint8Array | string)[]) =>
	Uint8Array.from(
		parts.flatMap((p) =>
			typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : [...p]
		)
	);
const be32 = (n: number) => [
	n >>> 24,
	(n >> 16) & 255,
	(n >> 8) & 255,
	n & 255
];
const le32 = (n: number) => [
	n & 255,
	(n >> 8) & 255,
	(n >> 16) & 255,
	n >>> 24
];
const syncsafe = (n: number) => [
	(n >> 21) & 127,
	(n >> 14) & 127,
	(n >> 7) & 127,
	n & 127
];
const utf16bom = (s: string) =>
	bytes([0xff, 0xfe], ...[...s].map((c) => [c.charCodeAt(0), 0]));
/** A 1×1 PNG's opening bytes stand in for a picture. */
const PICTURE = bytes([0x89], 'PNG');

describe('soundTags', () => {
	it("reads an MP3's ID3v2.3 frames: texts in UTF-16 and Latin-1, a comment and the front cover", () => {
		const frame = (id: string, body: Uint8Array) =>
			bytes(id, be32(body.length), [0, 0], body);
		const frames = bytes(
			frame('TIT2', bytes([1], utf16bom('Dance Of Death'))),
			frame('TPE1', bytes([0], 'Iron Maiden')),
			frame('TRCK', bytes([0], '05/11')),
			frame('TXYZ', bytes([0], 'kept as written')),
			frame('COMM', bytes([0], 'eng', [0], 'Great')),
			frame('APIC', bytes([0], 'image/png', [0], [3], 'front', [0], PICTURE))
		);
		const file = bytes('ID3', [3, 0, 0], syncsafe(frames.length), frames);
		expect(soundTags(file)).toEqual({
			title: 'Dance Of Death',
			artist: 'Iron Maiden',
			track: '05/11',
			comment: 'Great',
			cover: `data:image/png;base64,${btoa('\x89PNG')}`,
			tags: { TXYZ: 'kept as written' }
		});
	});

	it('reads lyrics from ID3v2: SYLT as LRC, word by word where entries break lines, over USLT', () => {
		const frame = (id: string, body: Uint8Array) =>
			bytes(id, be32(body.length), [0, 0], body);
		const tag = (...frames: Uint8Array[]) => {
			const all = bytes(...frames);
			return bytes('ID3', [3, 0, 0], syncsafe(all.length), all);
		};
		const uslt = frame('USLT', bytes([0], 'eng', [0], 'First line\r\nSecond'));
		// Latin-1, milliseconds, content type 1 (lyrics), no descriptor.
		const sylt = (...entries: [string, number][]) =>
			frame(
				'SYLT',
				bytes(
					[0],
					'eng',
					[2, 1, 0],
					...entries.map(([text, ms]) => bytes(text, [0], be32(ms)))
				)
			);
		expect(soundTags(tag(uslt)).lyrics).toBe('First line\nSecond');
		expect(
			soundTags(tag(uslt, sylt(['First line', 1500], ['Second', 62250]))).lyrics
		).toBe('[00:01.50]First line\n[01:02.25]Second');
		expect(
			soundTags(tag(sylt(['\nHel', 1000], ['lo', 1400], ['\nAgain', 3000])))
				.lyrics
		).toBe('[00:01.00]<00:01.00>Hel <00:01.40>lo\n[00:03.00]Again');
	});

	it('falls back to ID3v1 at the end of a file without ID3v2', () => {
		const pad = (s: string, n: number) => s.padEnd(n, '\0');
		const v1 = bytes(
			'TAG',
			pad('Title', 30),
			pad('Artist', 30),
			pad('Album', 30),
			'1999',
			pad('', 28),
			[0, 7],
			[255]
		);
		expect(soundTags(bytes(new Uint8Array(200), v1))).toEqual({
			title: 'Title',
			artist: 'Artist',
			album: 'Album',
			year: '1999',
			track: '7'
		});
	});

	it("reads a FLAC's stream, Vorbis comments with the track count, and its picture", () => {
		// 96 kHz, 2 channels, 24 bit, 96,000 × 10 samples.
		const rate = 96000;
		const info = bytes(
			new Uint8Array(10),
			[
				rate >> 12,
				(rate >> 4) & 255,
				((rate & 15) << 4) | (1 << 1) | 1,
				(7 << 4) | 0
			],
			be32(rate * 10),
			new Uint8Array(16)
		);
		const comment = (s: string) => {
			const b = new TextEncoder().encode(s);
			return bytes(le32(b.length), b);
		};
		const comments = bytes(
			comment('vendor'),
			le32(5),
			comment('TITLE=Incinerator'),
			comment('TRACKNUMBER=2'),
			comment('TRACKTOTAL=8'),
			comment('LABEL=Relapse'),
			comment('LYRICS=[00:01.00]Burn\n[00:02.00]Again')
		);
		const picture = bytes(
			be32(3),
			be32(9),
			'image/png',
			be32(0),
			new Uint8Array(16),
			be32(PICTURE.length),
			PICTURE
		);
		const block = (type: number, body: Uint8Array, last = false) =>
			bytes(
				[
					(last ? 0x80 : 0) | type,
					body.length >> 16,
					(body.length >> 8) & 255,
					body.length & 255
				],
				body
			);
		const file = bytes(
			'fLaC',
			block(0, info),
			block(4, comments),
			block(6, picture, true)
		);
		expect(soundTags(file)).toEqual({
			sampleRate: 96000,
			channels: 2,
			bitDepth: 24,
			duration: 10,
			title: 'Incinerator',
			track: '2/8',
			cover: `data:image/png;base64,${btoa('\x89PNG')}`,
			lyrics: '[00:01.00]Burn\n[00:02.00]Again',
			tags: { label: 'Relapse' }
		});
	});

	it("reads a WAV's format, INFO tags and length", () => {
		const fmt = bytes(
			[1, 0, 2, 0],
			le32(48000),
			le32(48000 * 4),
			[4, 0, 16, 0]
		);
		const info = bytes('INAM', le32(6), 'Voided', 'ISFT', le32(4), 'Lavf');
		const data = 48000 * 4 * 3;
		const file = bytes(
			'RIFF',
			le32(0),
			'WAVE',
			'fmt ',
			le32(fmt.length),
			fmt,
			'LIST',
			le32(4 + info.length),
			'INFO',
			info,
			'data',
			le32(data)
		);
		expect(soundTags(file)).toEqual({
			channels: 2,
			sampleRate: 48000,
			bitDepth: 16,
			title: 'Voided',
			duration: 3,
			tags: { software: 'Lavf' }
		});
	});

	describe('Ogg', () => {
		const comments = (...entries: string[]) =>
			bytes(
				le32(4),
				'test',
				le32(entries.length),
				...entries.flatMap((e) => {
					const utf8 = new TextEncoder().encode(e);
					return [le32(utf8.length), utf8];
				})
			);
		/** Builds a page holding `data` whole, its lacing ending the packet unless `open`. */
		const page = (data: Uint8Array, open = false) => {
			const lacing = Array<number>(Math.floor(data.length / 255)).fill(255);
			if (!open) lacing.push(data.length % 255);
			return bytes(
				'OggS',
				[0, 0],
				new Uint8Array(20),
				[lacing.length],
				lacing,
				data
			);
		};

		it('reads Vorbis comments split over pages, with a cover in METADATA_BLOCK_PICTURE', () => {
			const picture = bytes(
				be32(3),
				be32(9),
				'image/png',
				be32(0),
				new Uint8Array(16),
				be32(PICTURE.length),
				PICTURE
			);
			const comment = bytes(
				'\x03vorbis',
				comments(
					'TITLE=Sports',
					'ARTIST=Viagra Boys',
					'TRACKNUMBER=2',
					'TRACKTOTAL=12',
					`METADATA_BLOCK_PICTURE=${btoa(String.fromCharCode(...picture))}`,
					`ENCODER=${'x'.repeat(300)}`
				),
				[1]
			);
			const file = bytes(
				page(bytes('\x01vorbis', new Uint8Array(23))),
				page(comment.subarray(0, 255), true),
				page(comment.subarray(255))
			);
			expect(soundTags(file)).toEqual({
				title: 'Sports',
				artist: 'Viagra Boys',
				track: '2/12',
				cover: `data:image/png;base64,${btoa('\x89PNG')}`,
				tags: { encoder: 'x'.repeat(300) }
			});
		});

		it("reads Opus's OpusTags", () => {
			const file = bytes(
				page(bytes('OpusHead', new Uint8Array(11))),
				page(
					bytes('OpusTags', comments('title=Ain’t Nice', 'album=Welfare Jazz'))
				)
			);
			expect(soundTags(file)).toEqual({
				title: 'Ain’t Nice',
				album: 'Welfare Jazz'
			});
		});
	});

	it("reads an M4A's iTunes atoms: texts, the track and its count, the cover, a free-form tag", () => {
		const box = (type: string, ...body: (number[] | Uint8Array | string)[]) => {
			const inner = bytes(...body);
			return bytes(be32(inner.length + 8), type, inner);
		};
		const data = (type: number, ...value: (number[] | Uint8Array | string)[]) =>
			box('data', be32(type), be32(0), ...value);
		const utf8 = (s: string) => new TextEncoder().encode(s);
		const ilst = box(
			'ilst',
			box('\xa9nam', data(1, utf8('Creatures'))),
			box('\xa9ART', data(1, utf8('Viagra Boys'))),
			box('trkn', data(0, [0, 0, 0, 6, 0, 12, 0, 0])),
			box('covr', data(14, PICTURE)),
			box(
				'----',
				box('mean', [0, 0, 0, 0], 'com.apple.iTunes'),
				box('name', [0, 0, 0, 0], 'MOOD'),
				data(1, 'Grim')
			)
		);
		const file = bytes(
			box('ftyp', 'M4A ', be32(0)),
			box('mdat', 'ilst inside the audio'),
			box(
				'moov',
				box('udta', box('meta', be32(0), box('hdlr', new Uint8Array(25)), ilst))
			)
		);
		expect(soundTags(file)).toEqual({
			title: 'Creatures',
			artist: 'Viagra Boys',
			track: '6/12',
			cover: `data:image/png;base64,${btoa('\x89PNG')}`,
			tags: { MOOD: 'Grim' }
		});
	});

	it("says nothing of a format it doesn't know", () => {
		expect(soundTags(bytes('OggS', new Uint8Array(40)))).toEqual({});
	});
});
