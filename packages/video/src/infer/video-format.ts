// Reads what a video file's headers say: its container, length, size in pixels and the codecs of its
// tracks. Matroska and WebM by their EBML elements (matroska.org's spec), MP4 and QuickTime by
// their boxes (ISO/IEC 14496-12). Only the file's ends are read: a Matroska file's tracks sit at
// its start, an MP4's `moov` box at its start or its end.
import { ascii, u16be, u32be } from '@arbitrary-ui/core/infer/binary';
import {
	child,
	boxes,
	handlerOf,
	languageOf,
	moovOf,
	SUBTITLE_HANDLERS,
	type Box
} from './boxes';
import { elements, float, MKV, text, uint, type Element } from './ebml';

export interface Track {
	codec: string;
	/** Holds the language, ISO 639-2 (`eng`) or BCP 47 (`en-GB`), as written in the file. */
	language?: string;
	/** Holds the track's own title: `Director's commentary`, `SDH`. */
	name?: string;
	channels?: number;
	/** Holds Matroska's TrackNumber, which its blocks name. */
	number?: number;
	/** Holds Matroska's FlagForced: shown whatever the reader picked (signs, a foreign line). */
	forced?: boolean;
}

export interface VideoFormat {
	format: 'Matroska' | 'WebM' | 'MP4' | 'QuickTime' | 'unknown';
	/** Holds the seconds. */
	duration?: number;
	width?: number;
	height?: number;
	video: Track[];
	audio: Track[];
	subtitles: Track[];
}

const EBML = '\x1a\x45\xdf\xa3';

/**
 * Decides whether a file's first bytes are a video: Matroska with a picture track (or no track read yet),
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
 * Reads what the headers say, from a file's start and (for a file larger than both) its end: `tail`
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

/** Maps Matroska's CodecIDs to the names people know them by. */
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

/** Reads a Matroska file's headers, and where its Segment's content starts (positions count from it). */
export function matroskaHeaders(b: Uint8Array): {
	format: VideoFormat;
	segment?: Element;
	/** Holds the ticks per second of its timestamps. */
	scale: number;
	/** Holds where the SeekHead says each top-level element is, by ID, from the Segment's start. */
	seeks: Map<number, number>;
} {
	const top = [...elements(b, 0, b.length)];
	const docType = top[0]?.id === MKV.header ? docTypeOf(b, top[0]) : undefined;
	const out = empty(docType === 'webm' ? 'WebM' : 'Matroska');
	const segment = top.find((e) => e.id === MKV.segment);
	let scale = 1_000_000;
	const seeks = new Map<number, number>();
	if (!segment)
		return {
			format: out,
			scale,
			seeks
		};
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
		if (e.id === MKV.seekHead)
			for (const s of elements(b, e.start, e.end)) {
				const [id, at] = seekOf(b, s);
				if (id && at >= 0) seeks.set(id, at);
			}
	}
	if (duration) out.duration = round((duration * scale) / 1e9);
	return {
		format: out,
		segment,
		scale: scale / 1e9,
		seeks
	};
}

/** Reads a Seek entry: the ID of the element it points to, and its position from the Segment's start. */
function seekOf(b: Uint8Array, seek: Element): [number, number] {
	let id = 0;
	let at = -1;
	for (const f of elements(b, seek.start, seek.end)) {
		if (f.id === MKV.seekId) id = uint(b, f);
		if (f.id === MKV.seekPosition) at = uint(b, f);
	}
	return [id, at];
}

const matroska = (b: Uint8Array) => matroskaHeaders(b).format;

function docTypeOf(b: Uint8Array, header: Element) {
	for (const e of elements(b, header.start, header.end))
		if (e.id === MKV.docType) return text(b, e);
	return undefined;
}

/** Maps a TrackEntry's TrackType to the list it goes in. */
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
		else if (e.id === MKV.trackNumber) track.number = uint(b, e);
		else if (e.id === MKV.flagForced)
			track.forced = uint(b, e) === 1 || undefined;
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

/** Maps sample entries to the names people know them by. */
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
	const out = empty(ascii(head, 8, 4) === 'qt  ' ? 'QuickTime' : 'MP4');
	const moov = moovOf({
		head,
		tail: end?.tail,
		size: end?.size ?? head.length
	});
	if (moov) readMoov(moov, out);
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

/** Finds a track's first sample entry's type (`avc1`, `mp4a`, `tx3g`) and where it starts. */
export function sampleEntryOf(b: Uint8Array, trak: Box) {
	const stsd = child(b, trak, 'mdia', 'minf', 'stbl', 'stsd');
	if (!stsd) return undefined;
	const at = stsd.start + 8;
	return { type: ascii(b, at + 4, 4), at };
}

function mp4Track(b: Uint8Array, trak: Box, out: VideoFormat) {
	const handler = handlerOf(b, trak);
	const entry = sampleEntryOf(b, trak);
	if (!handler || !entry) return;
	const track: Track = {
		codec: MP4_CODECS[entry.type] ?? entry.type.trim(),
		language: languageOf(b, trak)
	};
	if (handler === 'vide') {
		const tkhd = child(b, trak, 'tkhd');
		if (tkhd && out.width === undefined) {
			const at = tkhd.start + (b[tkhd.start] === 1 ? 88 : 76);
			out.width = u32be(b, at) / 65536 || undefined;
			out.height = u32be(b, at + 4) / 65536 || undefined;
		}
		out.video.push(withoutEmpty(track));
	} else if (handler === 'soun') {
		track.channels = u16be(b, entry.at + 24) || undefined;
		out.audio.push(withoutEmpty(track));
	} else if (SUBTITLE_HANDLERS.test(handler))
		out.subtitles.push(withoutEmpty(track));
}

const round = (s: number) => Math.round(s * 1000) / 1000;

const withoutEmpty = (t: Track): Track =>
	Object.fromEntries(
		Object.entries(t).filter(([, v]) => v !== undefined)
	) as unknown as Track;
