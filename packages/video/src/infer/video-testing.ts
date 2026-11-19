// Builds video files' headers in specs: Matroska elements and MP4 boxes, as their specs lay
// them out. Only headers: no frame of picture or sound.
import {
	bytes,
	u16be,
	u32be,
	zeros
} from '@arbitrary-ui/core/infer/binary-testing';

const join = (parts: Uint8Array[]) => bytes(...parts);

/** Builds an EBML element: its ID's bytes, its size as an 8-byte number (or unknown), its content. */
export function el(id: number[], ...content: (Uint8Array | string)[]) {
	const body = bytes(...content);
	const size = [
		0x01,
		...u32be(Math.floor(body.length / 2 ** 32)).slice(1),
		...u32be(body.length)
	];
	return bytes(id, size, body);
}

/** Builds an element whose size the writer didn't know: a live recording's Segment, a MediaRecorder's. */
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
	number?: number;
	forced?: boolean;
}

const TYPES = {
	video: 1,
	audio: 2,
	subtitle: 17
};

/** Builds a Tracks element. */
const trackEntries = (list: MkvTrack[]) =>
	el(
		[0x16, 0x54, 0xae, 0x6b],
		...list.map((t) =>
			el(
				[0xae],
				...(t.number ? [uint([0xd7], t.number)] : []),
				uint([0x83], TYPES[t.type]),
				...(t.forced ? [uint([0x55, 0xaa], 1)] : []),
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

/** Builds a Matroska file's start: its header, info and tracks, then a cluster's start. */
export function matroska(o: {
	docType?: string;
	/** Holds the seconds. */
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
	const tracks = trackEntries(o.tracks);
	const cluster = el([0x1f, 0x43, 0xb6, 0x75], Uint8Array.from(zeros(64)));
	return o.unknownSize
		? bytes(header, unsized([0x18, 0x53, 0x80, 0x67], info, tracks, cluster))
		: bytes(header, el([0x18, 0x53, 0x80, 0x67], info, tracks, cluster));
}

/** Describes a subtitle line in a Matroska file: in a block of its track, at `ms`. */
export interface MkvLine {
	track: number;
	ms: number;
	text: string;
	/** Holds the milliseconds; a block group carries it, the index does for a simple block. */
	duration?: number;
	/** Puts the line in a BlockGroup rather than a SimpleBlock. */
	group?: boolean;
}

const ID = {
	header: [0x1a, 0x45, 0xdf, 0xa3],
	segment: [0x18, 0x53, 0x80, 0x67],
	seekHead: [0x11, 0x4d, 0x9b, 0x74],
	seek: [0x4d, 0xbb],
	seekId: [0x53, 0xab],
	seekPosition: [0x53, 0xac],
	info: [0x15, 0x49, 0xa9, 0x66],
	cluster: [0x1f, 0x43, 0xb6, 0x75],
	timestamp: [0xe7],
	simpleBlock: [0xa3],
	blockGroup: [0xa0],
	block: [0xa1],
	blockDuration: [0x9b],
	cues: [0x1c, 0x53, 0xbb, 0x6b],
	cuePoint: [0xbb],
	cueTime: [0xb3],
	cueTrackPositions: [0xb7],
	cueTrack: [0xf7],
	cueClusterPosition: [0xf1],
	cueRelativePosition: [0xf0],
	cueDuration: [0xb2]
};

/** Builds a block's content: its track (a one-byte number), timecode 0 within its cluster, its data. */
const blockOf = (track: number, data: Uint8Array | string) =>
	bytes(
		[0x80 | track, 0, 0, 0x80],
		typeof data === 'string' ? new TextEncoder().encode(data) : data
	);

/**
 * Builds a Matroska file with a picture track (number 1) and subtitle lines, one cluster each, every
 * cluster led by a picture block of `picture` bytes. Its Cues index points to each line's block
 * (`relative`), to its cluster only (`cluster`), or is left out (`none`), as remuxers do.
 */
export function matroskaWithLines(o: {
	tracks: MkvTrack[];
	lines: MkvLine[];
	index?: 'relative' | 'cluster' | 'none';
	picture?: number;
}): Uint8Array {
	const index = o.index ?? 'relative';
	const header = el(ID.header, el([0x42, 0x82], 'matroska'));
	const info = el(ID.info, uint([0x2a, 0xd7, 0xb1], 1_000_000));
	const tracks = trackEntries([
		{
			type: 'video',
			codec: 'V_VP9',
			number: 1,
			width: 64,
			height: 36
		},
		...o.tracks
	]);
	const seekHead = (cuesAt: number) =>
		el(
			ID.seekHead,
			el(
				ID.seek,
				el(ID.seekId, Uint8Array.from(ID.cues)),
				uint(ID.seekPosition, cuesAt)
			)
		);
	const picture = el(
		ID.simpleBlock,
		blockOf(1, Uint8Array.from(zeros(o.picture ?? 100_000)))
	);
	let at =
		(index === 'none' ? 0 : seekHead(0).length) + info.length + tracks.length;
	const clusters: Uint8Array[] = [];
	const points: Uint8Array[] = [];
	for (const line of o.lines) {
		const timestamp = uint(ID.timestamp, line.ms);
		const sub = line.group
			? el(
					ID.blockGroup,
					el(ID.block, blockOf(line.track, line.text)),
					...(line.duration ? [uint(ID.blockDuration, line.duration)] : [])
				)
			: el(ID.simpleBlock, blockOf(line.track, line.text));
		const cluster = el(ID.cluster, timestamp, picture, sub);
		points.push(
			el(
				ID.cuePoint,
				uint(ID.cueTime, line.ms),
				el(
					ID.cueTrackPositions,
					uint(ID.cueTrack, line.track),
					uint(ID.cueClusterPosition, at),
					...(index === 'relative'
						? [uint(ID.cueRelativePosition, timestamp.length + picture.length)]
						: []),
					...(line.duration && !line.group
						? [uint(ID.cueDuration, line.duration)]
						: [])
				)
			)
		);
		clusters.push(cluster);
		at += cluster.length;
	}
	const content =
		index === 'none'
			? [info, tracks, ...clusters]
			: [seekHead(at), info, tracks, ...clusters, el(ID.cues, ...points)];
	return bytes(header, el(ID.segment, ...content));
}

/** Describes a subtitle line in an MP4 file's timed text track, in milliseconds. */
export interface Mp4Line {
	start: number;
	end: number;
	text: string;
}

/**
 * Builds an MP4 file with a timed text track (3GPP, `tx3g`): a sample per line, an empty one for each
 * gap between them, each its own chunk in `mdat`, which comes after `moov` or before it.
 */
export function mp4WithLines(o: {
	lines: Mp4Line[];
	language?: string;
	moovAtEnd?: boolean;
}): Uint8Array {
	const samples: { duration: number; data: Uint8Array }[] = [];
	let t = 0;
	for (const line of o.lines) {
		if (line.start > t)
			samples.push({ duration: line.start - t, data: bytes(u16be(0)) });
		const text = new TextEncoder().encode(line.text);
		samples.push({
			duration: line.end - line.start,
			data: bytes(u16be(text.length), text)
		});
		t = line.end;
	}
	const ftyp = box('ftyp', bytes('isom'), zeros(4));
	const lang = (o.language ?? 'eng')
		.split('')
		.reduce((n, c) => (n << 5) | (c.charCodeAt(0) - 0x60), 0);
	const moovFor = (offsets: number[]) =>
		box(
			'moov',
			box('mvhd', zeros(12), u32be(1000), u32be(t), zeros(80)),
			box(
				'trak',
				box('tkhd', zeros(84)),
				box(
					'mdia',
					box('mdhd', zeros(12), u32be(1000), u32be(t), u16be(lang), zeros(2)),
					box('hdlr', zeros(8), bytes('sbtl'), zeros(12)),
					box(
						'minf',
						box(
							'stbl',
							box('stsd', zeros(4), u32be(1), box('tx3g', zeros(30))),
							box(
								'stts',
								zeros(4),
								u32be(samples.length),
								...samples.flatMap((s) => [u32be(1), u32be(s.duration)])
							),
							box(
								'stsz',
								zeros(4),
								u32be(0),
								u32be(samples.length),
								...samples.map((s) => u32be(s.data.length))
							),
							box('stsc', zeros(4), u32be(1), u32be(1), u32be(1), u32be(1)),
							box(
								'stco',
								zeros(4),
								u32be(offsets.length),
								...offsets.map((n) => u32be(n))
							)
						)
					)
				)
			)
		);
	const mdat = box('mdat', ...samples.map((s) => s.data));
	const placeholder = moovFor(samples.map(() => 0));
	const mdatAt = o.moovAtEnd ? ftyp.length : ftyp.length + placeholder.length;
	const offsets: number[] = [];
	let at = mdatAt + 8;
	for (const s of samples) {
		offsets.push(at);
		at += s.data.length;
	}
	const moov = moovFor(offsets);
	return o.moovAtEnd ? bytes(ftyp, mdat, moov) : bytes(ftyp, moov, mdat);
}

/** Makes a reader over bytes in memory that counts what it was asked for. */
export function counting(file: Uint8Array) {
	const counted = { reads: 0, bytes: 0 };
	const read = (at: number, length: number) => {
		counted.reads++;
		const b = file.subarray(at, Math.min(file.length, at + length));
		counted.bytes += b.length;
		return Promise.resolve(b);
	};
	return { read, counted };
}

/** Builds an MP4 box. */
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

/** Builds an MP4 file: `ftyp`, its picture and sound in `mdat`, and `moov` before or after it. */
export function mp4(o: {
	brand?: string;
	/** Holds the seconds. */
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
