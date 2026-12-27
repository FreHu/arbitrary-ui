// Reads how a sound file is encoded, from its bytes: the codec, whether it is lossless, the rate it
// decodes at, and for MP3 the bitrate and the encoder's tag. Containers by their specs: MPEG audio
// frame headers with Xing/Info and LAME tags, FLAC and WAV through soundTags, Ogg (Opus, Vorbis),
// Matroska/WebM by its codec ID, MP4 by its sample entry, raw AAC by its ADTS header.
import { ascii, find, u32be, u32le } from '@arbitrary-ui/core/infer/binary';
import { soundTags, syncsafe } from './sound-tags';

export interface SoundFormat {
	codec:
		| 'MP3'
		| 'AAC'
		| 'Opus'
		| 'Vorbis'
		| 'FLAC'
		| 'ALAC'
		| 'WAV'
		| 'unknown';
	lossless?: boolean;
	sampleRate?: number;
	channels?: number;
	/** Holds the bits per sample, for a lossless file. */
	bitDepth?: number;
	/** Holds the seconds, where the file says or its bitrate tells. */
	duration?: number;
	/** Holds the average over the whole file. */
	kbps?: number;
	vbr?: boolean;
	/** Holds the encoder's own tag: `LAME3.100`, `Lavc58.54`. */
	encoder?: string;
}

/** Matches a Matroska track's CodecID that is a picture: such a WebM is a video, not a song. */
const VIDEO_CODECS = /V_(VP8|VP9|AV1|MPEG|THEORA|MS\/|QUICKTIME|UNCOMPRESSED)/;

/**
 * Decides whether a file's first bytes are sound, by its container's signature and an audio codec in it:
 * a WebM with a picture track is a video's. MP3 and raw AAC count only by a frame at the very
 * start (or an ID3 tag, which only sound files begin with): a frame header's 11 bits also turn
 * up inside any other binary file.
 */
export function isSound(head: Uint8Array): boolean {
	const s = ascii(head, 0, 4);
	if (s === 'fLaC' || ascii(head, 0, 3) === 'ID3') return true;
	if (s === 'RIFF') return ascii(head, 8, 4) === 'WAVE';
	if (s === 'OggS') return ogg(head).codec !== 'unknown';
	if (s === '\x1a\x45\xdf\xa3') {
		const tracks = ascii(head, 0, Math.min(head.length, 1 << 16));
		return !VIDEO_CODECS.test(tracks) && /A_[A-Z]/.test(tracks);
	}
	if (ascii(head, 4, 4) === 'ftyp')
		return /^(M4A |M4B |M4P |F4A |F4B )$/.test(ascii(head, 8, 4));
	return head[0] === 0xff && (head[1] & 0xe0) === 0xe0 && frameAt(head, 0);
}

/** Checks for a valid MPEG audio or ADTS frame header at `p`: sync, a known version, layer, bitrate and rate. */
function frameAt(b: Uint8Array, p: number): boolean {
	const version = (b[p + 1] >> 3) & 3;
	const layer = (b[p + 1] >> 1) & 3;
	if (layer === 0)
		return (b[p + 1] & 0xf0) === 0xf0 && ((b[p + 2] >> 2) & 15) < 13;
	const rate = (b[p + 2] >> 2) & 3;
	const bitrate = b[p + 2] >> 4;
	return version !== 1 && rate !== 3 && bitrate !== 0 && bitrate !== 15;
}

/**
 * Reads how a sound file is encoded. `bytes` may be only its start, `whole` then saying how big the
 * file is and holding its last bytes: where an Ogg's length is (its last page), and an MP4's when its
 * index sits at the end.
 */
export function soundFormat(
	bytes: Uint8Array,
	whole: { size: number; tail: Uint8Array } = {
		size: bytes.length,
		tail: bytes
	}
): SoundFormat {
	const head = ascii(bytes, 0, 4);
	const { size, tail } = whole;
	if (head === 'fLaC') return fromTags(bytes, 'FLAC');
	if (head === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE')
		return fromTags(bytes, 'WAV');
	if (head === 'OggS')
		return withLength(ogg(bytes), oggSeconds(bytes, tail), size);
	if (head === '\x1a\x45\xdf\xa3')
		return withLength(matroska(bytes), matroskaSeconds(bytes), size);
	if (ascii(bytes, 4, 4) === 'ftyp')
		return withLength(mp4(bytes), mp4Seconds(bytes) ?? mp4Seconds(tail), size);
	return mpeg(bytes, size);
}

/** Fills in its length, and the average bitrate the file's size gives over it. */
function withLength(
	f: SoundFormat,
	seconds: number | undefined,
	size?: number
): SoundFormat {
	if (!seconds || !Number.isFinite(seconds) || f.codec === 'unknown') return f;
	return {
		...f,
		duration: seconds,
		...(size
			&& !f.lossless && { kbps: Math.round((size * 8) / seconds / 1000) })
	};
}

/**
 * Reads the last page's granule position, from the file's `tail`: samples at 48 kHz for Opus (less
 * the pre-skip its head names), at the stream's rate for Vorbis, which its start (`bytes`) names.
 */
function oggSeconds(bytes: Uint8Array, tail: Uint8Array): number | undefined {
	let last = -1;
	for (let i = tail.length - 27; i >= Math.max(0, tail.length - (1 << 16)); i--)
		if (tail[i] === 0x4f && ascii(tail, i, 4) === 'OggS') {
			last = i;
			break;
		}
	if (last < 0) return undefined;
	const granule = u32le(tail, last + 6) + u32le(tail, last + 10) * 2 ** 32;
	const opus = find(bytes, 'OpusHead', 0, 512);
	if (opus >= 0)
		return (granule - (bytes[opus + 10] | (bytes[opus + 11] << 8))) / 48000;
	const vorbis = find(bytes, '\x01vorbis', 0, 512);
	if (vorbis >= 0) return granule / u32le(bytes, vorbis + 12);
	return undefined;
}

/** Reads big-endian, as Matroska's elements store them. */
const uintBe = (b: Uint8Array, at: number, n: number) => {
	let v = 0;
	for (let i = 0; i < n; i++) v = v * 256 + b[at + i];
	return v;
};

/**
 * Reads the segment's Duration (EBML ID 0x4489, a float) in ticks of its TimecodeScale (0x2AD7B1,
 * nanoseconds, 1 ms unless written), both in its Info near the start.
 */
function matroskaSeconds(bytes: Uint8Array): number | undefined {
	const near = Math.min(bytes.length, 1 << 16);
	const at = find(bytes, '\x44\x89', 0, near);
	if (at < 0) return undefined;
	const size = bytes[at + 2] & 0x7f;
	if (size !== 4 && size !== 8) return undefined;
	const v = new DataView(bytes.buffer, bytes.byteOffset + at + 3, size);
	const ticks = size === 4 ? v.getFloat32(0) : v.getFloat64(0);
	const s = find(bytes, '\x2a\xd7\xb1', 0, near);
	const scale = s < 0 ? 1e6 : uintBe(bytes, s + 4, bytes[s + 3] & 0x7f);
	return (ticks * scale) / 1e9;
}

/** Reads the movie header (`mvhd`): its duration in its timescale's units. */
function mp4Seconds(bytes: Uint8Array): number | undefined {
	const at = find(bytes, 'mvhd');
	if (at < 0) return undefined;
	const long = bytes[at + 4] === 1;
	const scale = u32be(bytes, at + (long ? 24 : 16));
	const length = long ? uintBe(bytes, at + 28, 8) : u32be(bytes, at + 20);
	return scale ? length / scale : undefined;
}

function fromTags(bytes: Uint8Array, codec: 'FLAC' | 'WAV'): SoundFormat {
	const { sampleRate, channels, bitDepth, duration } = soundTags(bytes);
	return {
		codec,
		lossless: true,
		sampleRate,
		channels,
		bitDepth,
		duration
	};
}

/** Ogg's first page holds the codec's identification header. */
function ogg(bytes: Uint8Array): SoundFormat {
	const opus = find(bytes, 'OpusHead', 0, 512);
	// Opus always decodes at 48 kHz; the header's own rate is only the input's.
	if (opus >= 0)
		return {
			codec: 'Opus',
			lossless: false,
			sampleRate: 48000,
			channels: bytes[opus + 9]
		};
	const vorbis = find(bytes, '\x01vorbis', 0, 512);
	if (vorbis >= 0)
		return {
			codec: 'Vorbis',
			lossless: false,
			channels: bytes[vorbis + 11],
			sampleRate: u32le(bytes, vorbis + 12)
		};
	if (find(bytes, '\x7fFLAC', 0, 512) >= 0)
		return { codec: 'FLAC', lossless: true };
	return { codec: 'unknown' };
}

/** Matroska and WebM name the codec in the track's CodecID: A_OPUS, A_VORBIS, A_AAC… */
function matroska(bytes: Uint8Array): SoundFormat {
	const near = Math.min(bytes.length, 1 << 16);
	if (find(bytes, 'A_OPUS', 0, near) >= 0)
		return {
			codec: 'Opus',
			lossless: false,
			sampleRate: 48000
		};
	if (find(bytes, 'A_VORBIS', 0, near) >= 0)
		return { codec: 'Vorbis', lossless: false };
	if (find(bytes, 'A_AAC', 0, near) >= 0)
		return { codec: 'AAC', lossless: false };
	if (find(bytes, 'A_FLAC', 0, near) >= 0)
		return { codec: 'FLAC', lossless: true };
	return { codec: 'unknown' };
}

/** Reads MP4/M4A: the sample entry under `stsd` says the codec, its channels and rate. */
function mp4(bytes: Uint8Array): SoundFormat {
	const stsd = find(bytes, 'stsd');
	if (stsd < 0) return { codec: 'unknown' };
	const entry = (type: string) => {
		const at = find(bytes, type, stsd, stsd + 64);
		return at < 0
			? undefined
			: {
					channels: (bytes[at + 20] << 8) | bytes[at + 21],
					sampleRate: (bytes[at + 28] << 8) | bytes[at + 29]
				};
	};
	const aac = entry('mp4a');
	if (aac)
		return {
			codec: 'AAC',
			lossless: false,
			...aac
		};
	const alac = entry('alac');
	if (alac)
		return {
			codec: 'ALAC',
			lossless: true,
			...alac
		};
	const flac = entry('fLaC');
	if (flac)
		return {
			codec: 'FLAC',
			lossless: true,
			...flac
		};
	const opus = entry('Opus');
	if (opus)
		return {
			codec: 'Opus',
			lossless: false,
			...opus,
			sampleRate: 48000
		};
	return { codec: 'unknown' };
}

const MP3_KBPS = {
	1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
	2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const MP3_RATES = {
	1: [44100, 48000, 32000],
	2: [22050, 24000, 16000],
	25: [11025, 12000, 8000]
};
/** Maps the header's version bits: 3 MPEG-1, 2 MPEG-2, 0 MPEG-2.5 (1 is reserved). */
const MPEG_VERSION: Record<number, 1 | 2 | 25> = {
	3: 1,
	2: 2,
	0: 25
};
const ADTS_RATES = [
	96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025,
	8000, 7350
];

/** Reads an MP3 (MPEG audio layer III) or raw AAC (ADTS), by its first frame after any ID3v2 tag. */
function mpeg(bytes: Uint8Array, size = bytes.length): SoundFormat {
	let p = 0;
	if (ascii(bytes, 0, 3) === 'ID3') p = 10 + syncsafe(bytes, 6);
	const end = Math.min(bytes.length - 4, p + (1 << 16));
	for (; p < end; p++) {
		if (bytes[p] !== 0xff || (bytes[p + 1] & 0xe0) !== 0xe0) continue;
		const version = (bytes[p + 1] >> 3) & 3; // 3: MPEG-1, 2: MPEG-2, 0: MPEG-2.5
		const layer = (bytes[p + 1] >> 1) & 3; // 1: layer III; 0 with the 0xFFF sync: ADTS
		if (layer === 0 && (bytes[p + 1] & 0xf0) === 0xf0) {
			const rate = ADTS_RATES[(bytes[p + 2] >> 2) & 15];
			return {
				codec: 'AAC',
				lossless: false,
				sampleRate: rate
			};
		}
		if (layer !== 1 || version === 1) continue;
		const v = version === 3 ? 1 : 2;
		const kbps = MP3_KBPS[v][bytes[p + 2] >> 4];
		const sampleRate =
			MP3_RATES[MPEG_VERSION[version]][(bytes[p + 2] >> 2) & 3];
		if (!kbps || !sampleRate) continue;
		const channels = bytes[p + 3] >> 6 === 3 ? 1 : 2;
		const audio = size - p;
		const xing = Math.max(
			find(bytes, 'Xing', p, p + 64),
			find(bytes, 'Info', p, p + 64)
		);
		let frames: number | undefined;
		if (xing >= 0 && u32be(bytes, xing + 4) & 1)
			frames = u32be(bytes, xing + 8);
		const tag = ['LAME', 'Lavc', 'Lavf', 'GOGO']
			.map((s) => find(bytes, s, p, p + 512))
			.find((at) => at >= 0);
		const encoder =
			tag === undefined
				? undefined
				: ascii(bytes, tag, 9).replace(/[^\x21-\x7e]+$/, '');
		const perFrame = v === 1 ? 1152 : 576;
		const duration = frames
			? (frames * perFrame) / sampleRate
			: (audio * 8) / (kbps * 1000);
		return {
			codec: 'MP3',
			lossless: false,
			sampleRate,
			channels,
			duration,
			kbps: Math.round((audio * 8) / duration / 1000),
			vbr: xing >= 0 && ascii(bytes, xing, 4) === 'Xing',
			encoder
		};
	}
	return { codec: 'unknown' };
}
