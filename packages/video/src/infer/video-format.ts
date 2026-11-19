// What a video file's headers say: its container, length, size in pixels and the codecs of its
// tracks. Matroska and WebM by their EBML elements (matroska.org's spec), MP4 and QuickTime by
// their boxes (ISO/IEC 14496-12). Only the file's ends are read: a Matroska file's tracks sit at
// its start, an MP4's `moov` box at its start or its end.
import { ascii, u16be, u32be } from '@arbitrary-ui/core/infer/binary';

export interface Track {
	codec: string;
	/** ISO 639-2 (`eng`) or BCP 47 (`en-GB`), as the file names it. */
	language?: string;
	/** The track's own title: `Director's commentary`, `SDH`. */
	name?: string;
	channels?: number;
}

export interface VideoFormat {
	format: 'Matroska' | 'WebM' | 'MP4' | 'QuickTime' | 'unknown';
	/** Seconds. */
	duration?: number;
	width?: number;
	height?: number;
	video: Track[];
	audio: Track[];
	subtitles: Track[];
}

const EBML = '\x1a\x45\xdf\xa3';

/**
 * Whether a file's first bytes are a video: Matroska with a picture track (or no track read yet),
 * MP4 or QuickTime that isn't an audio-only brand. A WebM of sound alone is a song's.
 */
export function isVideo(head: Uint8Array): boolean {
	if (ascii(head, 0, 4) === EBML) {
		const f = videoFormat(head);
		return f.video.length > 0 || f.audio.length === 0;
	}
	if (ascii(head, 4, 4) === 'ftyp')
		return !/^(M4A |M4B |M4P |F4A |F4B )$/.test(ascii(head, 8, 4));
	return false;
}

/**
 * What the headers say, from a file's start and (for a file larger than both) its end: `tail`
 * holds its last bytes and `size` the whole file's length.
 */
export function videoFormat(
	head: Uint8Array,
	end?: { tail: Uint8Array; size: number }
): VideoFormat {
	try {
		if (ascii(head, 0, 4) === EBML) return matroska(head);
		if (ascii(head, 4, 4) === 'ftyp') return mp4(head, end);
	} catch {
		// A header cut short: nothing more is known.
	}
	return empty('unknown');
}

const empty = (format: VideoFormat['format']): VideoFormat => ({
	format,
	video: [],
	audio: [],
	subtitles: []
});

// --- Matroska ---

/** An EBML variable-length number at `at`: its value and length; `value` -1 is "unknown". */
function vint(
	b: Uint8Array,
	at: number,
	keepMarker: boolean
): { value: number; length: number } | undefined {
	const first = b[at];
	if (first === undefined || first === 0) return undefined;
	const length = Math.clz32(first) - 23;
	if (at + length > b.length) return undefined;
	let value = keepMarker ? first : first & (0xff >> length);
	let allOnes = value === 0xff >> length;
	for (let i = 1; i < length; i++) {
		value = value * 256 + b[at + i];
		allOnes &&= b[at + i] === 0xff;
	}
	return { value: !keepMarker && allOnes ? -1 : value, length };
}

interface Element {
	id: number;
	/** Where its content starts and ends; an unknown size runs to the end of what was read. */
	start: number;
	end: number;
}

/** The elements from `from` to `to`, in order, as far as the bytes go. */
function* elements(b: Uint8Array, from: number, to: number) {
	let at = from;
	while (at < to) {
		const id = vint(b, at, true);
		const size = id && vint(b, at + id.length, false);
		if (!id || !size) return;
		const start = at + id.length + size.length;
		const end = size.value < 0 ? to : Math.min(start + size.value, to);
		yield {
			id: id.value,
			start,
			end
		} satisfies Element;
		if (size.value < 0) return;
		at = start + size.value;
	}
}

const uint = (b: Uint8Array, e: Element) => {
	let n = 0;
	for (let i = e.start; i < e.end; i++) n = n * 256 + b[i];
	return n;
};

const float = (b: Uint8Array, e: Element) => {
	const v = new DataView(b.buffer, b.byteOffset + e.start, e.end - e.start);
	return e.end - e.start === 4 ? v.getFloat32(0) : v.getFloat64(0);
};

const text = (b: Uint8Array, e: Element) =>
	new TextDecoder().decode(b.subarray(e.start, e.end)).replace(/\0+$/, '');

const MKV = {
	docType: 0x4282,
	segment: 0x18538067,
	info: 0x1549a966,
	timecodeScale: 0x2ad7b1,
	duration: 0x4489,
	tracks: 0x1654ae6b,
	trackEntry: 0xae,
	trackType: 0x83,
	codecId: 0x86,
	language: 0x22b59c,
	languageBcp47: 0x22b59d,
	name: 0x536e,
	video: 0xe0,
	pixelWidth: 0xb0,
	pixelHeight: 0xba,
	audio: 0xe1,
	channels: 0x9f,
	cluster: 0x1f43b675
};

/** Matroska's CodecIDs by the names people know them by. */
const MKV_CODECS: [RegExp, string][] = [
	[/^V_MPEG4\/ISO\/AVC/, 'H.264'],
	[/^V_MPEGH\/ISO\/HEVC/, 'HEVC'],
	[/^V_AV1/, 'AV1'],
	[/^V_VP9/, 'VP9'],
	[/^V_VP8/, 'VP8'],
	[/^V_MPEG4\/ISO\/(ASP|SP|AP)/, 'MPEG-4 Part 2'],
	[/^V_MPEG2/, 'MPEG-2'],
	[/^V_THEORA/, 'Theora'],
	[/^A_AAC/, 'AAC'],
	[/^A_OPUS/, 'Opus'],
	[/^A_VORBIS/, 'Vorbis'],
	[/^A_FLAC/, 'FLAC'],
	[/^A_MPEG\/L3/, 'MP3'],
	[/^A_PCM/, 'PCM'],
	[/^A_EAC3/, 'E-AC-3'],
	[/^A_AC3/, 'AC-3'],
	[/^A_DTS/, 'DTS'],
	[/^A_TRUEHD/, 'TrueHD'],
	[/^S_TEXT\/UTF8/, 'SRT'],
	[/^S_TEXT\/(ASS|SSA)/, 'ASS'],
	[/^S_TEXT\/WEBVTT/, 'WebVTT'],
	[/^S_HDMV\/PGS/, 'PGS'],
	[/^S_VOBSUB/, 'VobSub']
];

const mkvCodec = (id: string) =>
	MKV_CODECS.find(([re]) => re.test(id))?.[1] ?? id;

function matroska(b: Uint8Array): VideoFormat {
	const top = [...elements(b, 0, b.length)];
	const docType = top[0]?.id === 0x1a45dfa3 ? docTypeOf(b, top[0]) : undefined;
	const out = empty(docType === 'webm' ? 'WebM' : 'Matroska');
	const segment = top.find((e) => e.id === MKV.segment);
	if (!segment) return out;
	let scale = 1_000_000;
	let duration: number | undefined;
	for (const e of elements(b, segment.start, segment.end)) {
		if (e.id === MKV.cluster) break;
		if (e.id === MKV.info)
			for (const i of elements(b, e.start, e.end)) {
				if (i.id === MKV.timecodeScale) scale = uint(b, i);
				if (i.id === MKV.duration) duration = float(b, i);
			}
		if (e.id === MKV.tracks)
			for (const t of elements(b, e.start, e.end))
				if (t.id === MKV.trackEntry) mkvTrack(b, t, out);
	}
	if (duration) out.duration = round((duration * scale) / 1e9);
	return out;
}

function docTypeOf(b: Uint8Array, header: Element) {
	for (const e of elements(b, header.start, header.end))
		if (e.id === MKV.docType) return text(b, e);
	return undefined;
}

/** A TrackEntry's TrackType: the list it goes in. */
const MKV_TRACK_TYPES: Record<number, 'video' | 'audio' | 'subtitles'> = {
	1: 'video',
	2: 'audio',
	17: 'subtitles'
};

function mkvTrack(b: Uint8Array, entry: Element, out: VideoFormat) {
	let type = 0;
	const track: Track = { codec: '' };
	let language: string | undefined;
	let bcp47: string | undefined;
	for (const e of elements(b, entry.start, entry.end)) {
		if (e.id === MKV.trackType) type = uint(b, e);
		else if (e.id === MKV.codecId) track.codec = mkvCodec(text(b, e));
		else if (e.id === MKV.language) language = text(b, e);
		else if (e.id === MKV.languageBcp47) bcp47 = text(b, e);
		else if (e.id === MKV.name) track.name = text(b, e) || undefined;
		else if (e.id === MKV.video)
			for (const v of elements(b, e.start, e.end)) {
				if (v.id === MKV.pixelWidth) out.width ??= uint(b, v);
				if (v.id === MKV.pixelHeight) out.height ??= uint(b, v);
			}
		else if (e.id === MKV.audio)
			for (const a of elements(b, e.start, e.end))
				if (a.id === MKV.channels) track.channels = uint(b, a);
	}
	// The spec's default language is English; `und` is none.
	const lang = bcp47 ?? language ?? 'eng';
	if (lang !== 'und') track.language = lang;
	const kind = MKV_TRACK_TYPES[type];
	if (kind) out[kind].push(withoutEmpty(track));
}

// --- MP4 and QuickTime ---

/** A file's bytes where they were read: its start, and its end for a large file. */
interface Read {
	head: Uint8Array;
	tail?: Uint8Array;
	size: number;
}

/** `length` bytes from `at` in the file, when they were read. */
function slice(r: Read, at: number, length: number): Uint8Array | undefined {
	if (at + length <= r.head.length) return r.head.subarray(at, at + length);
	const tailFrom = r.size - (r.tail?.length ?? 0);
	if (r.tail && at >= tailFrom && at + length <= r.size)
		return r.tail.subarray(at - tailFrom, at - tailFrom + length);
	return undefined;
}

interface Box {
	type: string;
	start: number;
	end: number;
}

/** The boxes from `from` to `to` of `b`. */
function* boxes(b: Uint8Array, from: number, to: number) {
	let at = from;
	while (at + 8 <= to) {
		let size = u32be(b, at);
		let header = 8;
		if (size === 1) {
			size = u32be(b, at + 8) * 2 ** 32 + u32be(b, at + 12);
			header = 16;
		} else if (size === 0) size = to - at;
		if (size < header) return;
		yield {
			type: ascii(b, at + 4, 4),
			start: at + header,
			end: Math.min(at + size, to)
		} satisfies Box;
		at += size;
	}
}

const child = (b: Uint8Array, box: Box, ...path: string[]): Box | undefined => {
	let at: Box | undefined = box;
	for (const type of path)
		at &&= [...boxes(b, at.start, at.end)].find((x) => x.type === type);
	return at;
};

/** Sample entries by the names people know them by. */
const MP4_CODECS: Record<string, string> = {
	avc1: 'H.264',
	avc3: 'H.264',
	hvc1: 'HEVC',
	hev1: 'HEVC',
	av01: 'AV1',
	vp09: 'VP9',
	vp08: 'VP8',
	mp4v: 'MPEG-4 Part 2',
	apcn: 'ProRes',
	apch: 'ProRes',
	apcs: 'ProRes',
	apco: 'ProRes',
	ap4h: 'ProRes',
	mp4a: 'AAC',
	Opus: 'Opus',
	fLaC: 'FLAC',
	alac: 'ALAC',
	'.mp3': 'MP3',
	'ac-3': 'AC-3',
	'ec-3': 'E-AC-3',
	dtsc: 'DTS',
	dtsh: 'DTS',
	dtsl: 'DTS',
	tx3g: 'Timed text',
	wvtt: 'WebVTT',
	stpp: 'TTML',
	c608: 'CEA-608'
};

function mp4(
	head: Uint8Array,
	end?: { tail: Uint8Array; size: number }
): VideoFormat {
	const r: Read = {
		head,
		tail: end?.tail,
		size: end?.size ?? head.length
	};
	const out = empty(ascii(head, 8, 4) === 'qt  ' ? 'QuickTime' : 'MP4');
	let at = 0;
	while (at + 16 <= r.size) {
		const h = slice(r, at, 16);
		if (!h) return out;
		let size = u32be(h, 0);
		if (size === 1) size = u32be(h, 8) * 2 ** 32 + u32be(h, 12);
		else if (size === 0) size = r.size - at;
		if (size < 8) return out;
		if (ascii(h, 4, 4) === 'moov') {
			const moov = slice(r, at, size);
			if (moov) readMoov(moov, out);
			return out;
		}
		at += size;
	}
	return out;
}

function readMoov(b: Uint8Array, out: VideoFormat) {
	const [moov] = [...boxes(b, 0, b.length)];
	const mvhd = child(b, moov, 'mvhd');
	if (mvhd) {
		const v1 = b[mvhd.start] === 1;
		const scale = u32be(b, mvhd.start + (v1 ? 20 : 12));
		const length = v1
			? u32be(b, mvhd.start + 24) * 2 ** 32 + u32be(b, mvhd.start + 28)
			: u32be(b, mvhd.start + 16);
		if (scale) out.duration = round(length / scale);
	}
	for (const trak of boxes(b, moov.start, moov.end))
		if (trak.type === 'trak') mp4Track(b, trak, out);
}

function mp4Track(b: Uint8Array, trak: Box, out: VideoFormat) {
	const hdlr = child(b, trak, 'mdia', 'hdlr');
	const stsd = child(b, trak, 'mdia', 'minf', 'stbl', 'stsd');
	if (!hdlr || !stsd) return;
	const handler = ascii(b, hdlr.start + 8, 4);
	const entry = stsd.start + 8;
	const type = ascii(b, entry + 4, 4);
	const track: Track = { codec: MP4_CODECS[type] ?? type.trim() };
	const mdhd = child(b, trak, 'mdia', 'mdhd');
	if (mdhd) {
		const packed = u16be(b, mdhd.start + (b[mdhd.start] === 1 ? 32 : 20));
		const lang = [10, 5, 0]
			.map((s) => String.fromCharCode(((packed >> s) & 31) + 0x60))
			.join('');
		if (/^[a-z]{3}$/.test(lang) && lang !== 'und') track.language = lang;
	}
	if (handler === 'vide') {
		const tkhd = child(b, trak, 'tkhd');
		if (tkhd && out.width === undefined) {
			const at = tkhd.start + (b[tkhd.start] === 1 ? 88 : 76);
			out.width = u32be(b, at) / 65536 || undefined;
			out.height = u32be(b, at + 4) / 65536 || undefined;
		}
		out.video.push(track);
	} else if (handler === 'soun') {
		track.channels = u16be(b, entry + 24) || undefined;
		out.audio.push(withoutEmpty(track));
	} else if (/^(sbtl|subt|text|clcp)$/.test(handler)) out.subtitles.push(track);
}

const round = (s: number) => Math.round(s * 1000) / 1000;

const withoutEmpty = (t: Track): Track =>
	Object.fromEntries(
		Object.entries(t).filter(([, v]) => v !== undefined)
	) as unknown as Track;
