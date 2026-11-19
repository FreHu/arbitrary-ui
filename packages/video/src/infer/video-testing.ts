// Building video files' headers in specs: Matroska elements and MP4 boxes, as their specs lay
// them out. Only headers: no frame of picture or sound.
import {
	bytes,
	u16be,
	u32be,
	zeros
} from '@arbitrary-ui/core/infer/binary-testing';

const join = (parts: Uint8Array[]) => bytes(...parts);

/** An EBML element: its ID's bytes, its size as an 8-byte number (or unknown), its content. */
export function el(id: number[], ...content: (Uint8Array | string)[]) {
	const body = bytes(...content);
	const size = [
		0x01,
		...u32be(Math.floor(body.length / 2 ** 32)).slice(1),
		...u32be(body.length)
	];
	return bytes(id, size, body);
}

/** An element whose size the writer didn't know: a live recording's Segment, a MediaRecorder's. */
export const unsized = (id: number[], ...content: Uint8Array[]) =>
	bytes(id, [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], join(content));

export const uint = (id: number[], n: number) =>
	el(id, Uint8Array.from(u32be(n)));

export function float64(id: number[], n: number) {
	const b = new Uint8Array(8);
	new DataView(b.buffer).setFloat64(0, n);
	return el(id, b);
}

export interface MkvTrack {
	type: 'video' | 'audio' | 'subtitle';
	codec: string;
	language?: string;
	name?: string;
	width?: number;
	height?: number;
	channels?: number;
}

const TYPES = {
	video: 1,
	audio: 2,
	subtitle: 17
};

/** A Matroska file's start: its header, info and tracks, then a cluster's start. */
export function matroska(o: {
	docType?: string;
	/** Seconds. */
	duration?: number;
	tracks: MkvTrack[];
	unknownSize?: boolean;
}): Uint8Array {
	const header = el(
		[0x1a, 0x45, 0xdf, 0xa3],
		el([0x42, 0x82], o.docType ?? 'matroska')
	);
	const info = el(
		[0x15, 0x49, 0xa9, 0x66],
		uint([0x2a, 0xd7, 0xb1], 1_000_000),
		...(o.duration ? [float64([0x44, 0x89], o.duration * 1000)] : [])
	);
	const tracks = el(
		[0x16, 0x54, 0xae, 0x6b],
		...o.tracks.map((t) =>
			el(
				[0xae],
				uint([0x83], TYPES[t.type]),
				el([0x86], t.codec),
				...(t.language ? [el([0x22, 0xb5, 0x9c], t.language)] : []),
				...(t.name ? [el([0x53, 0x6e], t.name)] : []),
				...(t.width
					? [el([0xe0], uint([0xb0], t.width), uint([0xba], t.height ?? 0))]
					: []),
				...(t.channels ? [el([0xe1], uint([0x9f], t.channels))] : [])
			)
		)
	);
	const cluster = el([0x1f, 0x43, 0xb6, 0x75], Uint8Array.from(zeros(64)));
	return o.unknownSize
		? bytes(header, unsized([0x18, 0x53, 0x80, 0x67], info, tracks, cluster))
		: bytes(header, el([0x18, 0x53, 0x80, 0x67], info, tracks, cluster));
}

/** An MP4 box. */
export const box = (type: string, ...content: (Uint8Array | number[])[]) => {
	const body = bytes(...content);
	return bytes(u32be(body.length + 8), type, body);
};

export interface Mp4Track {
	handler: 'vide' | 'soun' | 'sbtl';
	entry: string;
	language?: string;
	width?: number;
	height?: number;
	channels?: number;
}

function mp4Track(t: Mp4Track) {
	const tkhd = box(
		'tkhd',
		zeros(76),
		u32be((t.width ?? 0) * 65536),
		u32be((t.height ?? 0) * 65536)
	);
	const lang = (t.language ?? 'und')
		.split('')
		.reduce((n, c) => (n << 5) | (c.charCodeAt(0) - 0x60), 0);
	const mdhd = box('mdhd', zeros(20), u16be(lang), zeros(2));
	const hdlr = box('hdlr', zeros(8), bytes(t.handler), zeros(12));
	const entry = box(t.entry, zeros(16), u16be(t.channels ?? 0), zeros(10));
	const stsd = box('stsd', zeros(4), u32be(1), entry);
	return box(
		'trak',
		tkhd,
		box('mdia', mdhd, hdlr, box('minf', box('stbl', stsd)))
	);
}

/** An MP4 file: `ftyp`, its picture and sound in `mdat`, and `moov` before or after it. */
export function mp4(o: {
	brand?: string;
	/** Seconds. */
	duration?: number;
	tracks: Mp4Track[];
	moovAtEnd?: boolean;
	mdat?: number;
}): Uint8Array {
	const ftyp = box('ftyp', bytes(o.brand ?? 'isom'), zeros(4));
	const mvhd = box(
		'mvhd',
		zeros(12),
		u32be(1000),
		u32be((o.duration ?? 0) * 1000),
		zeros(80)
	);
	const moov = box('moov', mvhd, ...o.tracks.map(mp4Track));
	const mdat = box('mdat', zeros(o.mdat ?? 100));
	return o.moovAtEnd ? bytes(ftyp, mdat, moov) : bytes(ftyp, moov, mdat);
}
