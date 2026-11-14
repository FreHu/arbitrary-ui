// How a sound file is encoded, from its bytes: the codec, whether it is lossless, the rate it
// decodes at, and for MP3 the bitrate and the encoder's tag. Containers by their specs: MPEG audio
// frame headers with Xing/Info and LAME tags, FLAC and WAV through soundTags, Ogg (Opus, Vorbis),
// Matroska/WebM by its codec ID, MP4 by its sample entry, raw AAC by its ADTS header.
import { soundTags } from './sound-tags';

export interface SoundFormat {
	codec:
		'MP3' | 'AAC' | 'Opus' | 'Vorbis' | 'FLAC' | 'ALAC' | 'WAV' | 'unknown';
	lossless?: boolean;
	sampleRate?: number;
	channels?: number;
	/** Bits per sample, for a lossless file. */
	bitDepth?: number;
	/** Seconds, where the file says or its bitrate tells. */
	duration?: number;
	/** Average, over the whole file. */
	kbps?: number;
	vbr?: boolean;
	/** The encoder's own tag: `LAME3.100`, `Lavc58.54`. */
	encoder?: string;
}

const ascii = (b: Uint8Array, at: number, n: number) =>
	String.fromCharCode(...b.subarray(at, at + n));

function find(b: Uint8Array, s: string, from = 0, to = b.length): number {
	const end = Math.min(to, b.length) - s.length;
	outer: for (let i = Math.max(0, from); i <= end; i++) {
		for (let k = 0; k < s.length; k++)
			if (b[i + k] !== s.charCodeAt(k)) continue outer;
		return i;
	}
	return -1;
}

const u32be = (b: Uint8Array, at: number) =>
	((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const u32le = (b: Uint8Array, at: number) =>
	(b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

export function soundFormat(bytes: Uint8Array): SoundFormat {
	const head = ascii(bytes, 0, 4);
	if (head === 'fLaC') return fromTags(bytes, 'FLAC');
	if (head === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE')
		return fromTags(bytes, 'WAV');
	if (head === 'OggS')
		return withLength(ogg(bytes), oggSeconds(bytes), bytes.length);
	if (head === '\x1a\x45\xdf\xa3')
		return withLength(matroska(bytes), matroskaSeconds(bytes), bytes.length);
	if (ascii(bytes, 4, 4) === 'ftyp')
		return withLength(mp4(bytes), mp4Seconds(bytes), bytes.length);
	return mpeg(bytes);
}

/** Its length, and the average bitrate the file's size gives over it. */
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
 * The last page's granule position: samples at 48 kHz for Opus (less the pre-skip its head
 * names), at the stream's rate for Vorbis.
 */
function oggSeconds(bytes: Uint8Array): number | undefined {
	let last = -1;
	for (
		let i = bytes.length - 27;
		i >= Math.max(0, bytes.length - (1 << 16));
		i--
	)
		if (bytes[i] === 0x4f && ascii(bytes, i, 4) === 'OggS') {
			last = i;
			break;
		}
	if (last < 0) return undefined;
	const granule = u32le(bytes, last + 6) + u32le(bytes, last + 10) * 2 ** 32;
	const opus = find(bytes, 'OpusHead', 0, 512);
	if (opus >= 0)
		return (granule - (bytes[opus + 10] | (bytes[opus + 11] << 8))) / 48000;
	const vorbis = find(bytes, '\x01vorbis', 0, 512);
	if (vorbis >= 0) return granule / u32le(bytes, vorbis + 12);
	return undefined;
}

/** Big-endian, as Matroska's elements store them. */
const uintBe = (b: Uint8Array, at: number, n: number) => {
	let v = 0;
	for (let i = 0; i < n; i++) v = v * 256 + b[at + i];
	return v;
};

/**
 * The segment's Duration (EBML ID 0x4489, a float) in ticks of its TimecodeScale (0x2AD7B1,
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

/** The movie header (`mvhd`): its duration in its timescale's units. */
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

/** MP4/M4A: the sample entry under `stsd` says the codec, its channels and rate. */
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
/** The header's version bits: 3 MPEG-1, 2 MPEG-2, 0 MPEG-2.5 (1 is reserved). */
const MPEG_VERSION: Record<number, 1 | 2 | 25> = {
	3: 1,
	2: 2,
	0: 25
};
const ADTS_RATES = [
	96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025,
	8000, 7350
];

/** An MP3 (MPEG audio layer III) or raw AAC (ADTS), by its first frame after any ID3v2 tag. */
function mpeg(bytes: Uint8Array): SoundFormat {
	let p = 0;
	if (ascii(bytes, 0, 3) === 'ID3')
		p = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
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
		const audio = bytes.length - p;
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
