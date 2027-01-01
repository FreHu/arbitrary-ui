// Reads what a sound file says about itself: its tags (title, artist, album, cover…) and its stream
// (sample rate, channels, bit depth, length), read from the bytes without a library. The formats
// are small and specified: ID3v2 (id3.org, v2.2 to v2.4) and ID3v1 in MP3s, metadata blocks in
// FLAC (xiph.org/flac/format.html) with Vorbis comments, Vorbis comments in Ogg Vorbis and Opus,
// iTunes atoms in MP4/M4A, and chunks in WAV (RIFF INFO).
import {
	base64ToBytes,
	bytesToBase64
} from '@arbitrary-ui/core/infer/formats/base64';
import {
	ascii,
	find,
	u16le,
	u32be,
	u32le
} from '@arbitrary-ui/core/infer/binary';
import { setOwn } from '@arbitrary-ui/core/infer/record';

export interface SoundTags {
	title?: string;
	artist?: string;
	album?: string;
	albumArtist?: string;
	composer?: string;
	year?: string;
	/** Holds the track as "8/9", with the album's count when known. */
	track?: string;
	genre?: string;
	comment?: string;
	/** Holds the front cover, else the first picture, as a data: URI. */
	cover?: string;
	sampleRate?: number;
	channels?: number;
	bitDepth?: number;
	/** Holds the length in seconds, where the stream says (FLAC, WAV); an MP3 doesn't without reading its frames. */
	duration?: number;
	/** Holds lyrics as LRC where the file times them (ID3 SYLT), else as written. */
	lyrics?: string;
	/** Holds every other tag as written: Vorbis comment names, ID3 frame IDs. */
	tags?: Record<string, string>;
}

type Field = Exclude<keyof SoundTags, 'tags' | 'cover'>;

/** Maps ID3v2.3/2.4 frame IDs, and v2.2's three-letter ones, to the fields every format shares. */
const ID3_FIELDS: Record<string, Field> = {
	TIT2: 'title',
	TT2: 'title',
	TPE1: 'artist',
	TP1: 'artist',
	TALB: 'album',
	TAL: 'album',
	TPE2: 'albumArtist',
	TP2: 'albumArtist',
	TCOM: 'composer',
	TCM: 'composer',
	TYER: 'year',
	TYE: 'year',
	TDRC: 'year',
	TRCK: 'track',
	TRK: 'track',
	TCON: 'genre',
	TCO: 'genre'
};

/** Maps Vorbis comment names (case doesn't matter) to the same fields. */
const VORBIS_FIELDS: Record<string, Field> = {
	TITLE: 'title',
	ARTIST: 'artist',
	ALBUM: 'album',
	ALBUMARTIST: 'albumArtist',
	'ALBUM ARTIST': 'albumArtist',
	COMPOSER: 'composer',
	DATE: 'year',
	YEAR: 'year',
	TRACKNUMBER: 'track',
	GENRE: 'genre',
	COMMENT: 'comment',
	// Picard and foobar2000 write LYRICS, Mp3tag UNSYNCEDLYRICS; either may hold LRC.
	LYRICS: 'lyrics',
	UNSYNCEDLYRICS: 'lyrics'
};

/** Maps RIFF INFO chunk IDs to fields. */
const INFO_FIELDS: Record<string, Field> = {
	INAM: 'title',
	IART: 'artist',
	IPRD: 'album',
	ICRD: 'year',
	ITRK: 'track',
	IGNR: 'genre',
	ICMT: 'comment'
};
/** Names the other INFO IDs a tool writes, by what they mean: `ISFT` is the encoder. */
const INFO_NAMES: Record<string, string> = {
	ISFT: 'software',
	ICOP: 'copyright',
	IENG: 'engineer',
	ITCH: 'technician',
	ISRC: 'source',
	IKEY: 'keywords',
	ILNG: 'language'
};

/** Reads ID3's 28-bit sizes: 7 bits a byte, the top bit always 0. */
export const syncsafe = (b: Uint8Array, at: number) =>
	(b[at] << 21) | (b[at + 1] << 14) | (b[at + 2] << 7) | b[at + 3];

/** Strips a byte-order mark at the start, nulls at the end, and space around. */
const cleaned = (s: string) =>
	(s.charCodeAt(0) === 0xfeff ? s.slice(1) : s).replace(/\0+$/, '').trim();

/** Decodes text in one of ID3's encodings: Latin-1, UTF-16 with a BOM, UTF-16BE, UTF-8. */
function id3Text(b: Uint8Array, encoding: number): string {
	const label = ['latin1', 'utf-16', 'utf-16be', 'utf-8'][encoding] ?? 'latin1';
	const text =
		label === 'utf-16' && b[0] === 0xfe && b[1] === 0xff
			? new TextDecoder('utf-16be').decode(b.subarray(2))
			: new TextDecoder(label === 'utf-16' ? 'utf-16le' : label).decode(b);
	// v2.4 separates several values with a null.
	return cleaned(text).split('\0').map(cleaned).filter(Boolean).join(' / ');
}

/** Finds where a terminated string ends in an ID3 frame: one null, or two for UTF-16. */
function textEnd(b: Uint8Array, from: number, encoding: number): number {
	const wide = encoding === 1 || encoding === 2;
	for (let i = from; i < b.length; i += wide ? 2 : 1)
		if (b[i] === 0 && (!wide || b[i + 1] === 0)) return i;
	return b.length;
}

const dataUri = (mime: string, bytes: Uint8Array) =>
	`data:${mime || 'image/jpeg'};base64,${bytesToBase64(bytes)}`;

/** Reads a frame's size: three bytes in v2.2, four in v2.3, four syncsafe ones in v2.4. */
function frameSize(b: Uint8Array, at: number, version: number): number {
	if (version === 2) return (b[at + 3] << 16) | (b[at + 4] << 8) | b[at + 5];
	return version === 4 ? syncsafe(b, at + 4) : u32be(b, at + 4);
}

/** Reads ID3v2, from its header at the file's start. */
function readId3v2(
	b: Uint8Array,
	out: SoundTags,
	rest: Record<string, string>
) {
	const version = b[3];
	const flags = b[5];
	let body = b.subarray(10, 10 + syncsafe(b, 6));
	// Unsynchronisation: every FF 00 stands for FF.
	if (flags & 0x80) {
		const plain: number[] = [];
		for (let i = 0; i < body.length; i++) {
			plain.push(body[i]);
			if (body[i] === 0xff && body[i + 1] === 0) i++;
		}
		body = Uint8Array.from(plain);
	}
	let at = 0;
	if (flags & 0x40) at = version === 4 ? syncsafe(body, 0) : u32be(body, 0) + 4;
	const short = version === 2;
	const head = short ? 6 : 10;
	let cover: { front: boolean; uri: string } | undefined;
	let synced: string | undefined;
	while (at + head <= body.length) {
		const id = ascii(body, at, short ? 3 : 4);
		if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
		const size = frameSize(body, at, version);
		const frame = body.subarray(at + head, at + head + size);
		at += head + size;
		if (!frame.length) continue;
		const encoding = frame[0];
		if (id === 'APIC' || id === 'PIC') {
			let p: number;
			let mime: string;
			if (short) {
				const format = ascii(frame, 1, 3).toLowerCase();
				mime = `image/${format === 'jpg' ? 'jpeg' : format}`;
				p = 4;
			} else {
				const end = textEnd(frame, 1, 0);
				mime = ascii(frame, 1, end - 1);
				p = end + 1;
			}
			const front = frame[p] === 3;
			p =
				textEnd(frame, p + 1, encoding)
				+ (encoding === 1 || encoding === 2 ? 2 : 1);
			if (!cover || (front && !cover.front))
				cover = { front, uri: dataUri(mime, frame.subarray(p)) };
		} else if (id === 'SYLT' || id === 'SLT') {
			synced ??= syltToLrc(frame);
		} else if (id === 'USLT' || id === 'ULT') {
			const descEnd = textEnd(frame, 4, encoding);
			const text = cleaned(
				decodeLyrics(
					frame.subarray(descEnd + (encoding === 1 || encoding === 2 ? 2 : 1)),
					encoding
				)
			);
			if (text && !out.lyrics) out.lyrics = text;
		} else if (id === 'COMM' || id === 'COM') {
			const descEnd = textEnd(frame, 4, encoding);
			const text = id3Text(
				frame.subarray(descEnd + (encoding === 1 || encoding === 2 ? 2 : 1)),
				encoding
			);
			if (text && !out.comment) out.comment = text;
		} else if (id.startsWith('T') && id !== 'TXXX' && id !== 'TXX') {
			const text = id3Text(frame.subarray(1), encoding);
			if (!text) continue;
			const field = ID3_FIELDS[id];
			if (field) {
				if (!out[field]) Object.assign(out, { [field]: text });
			} else setOwn(rest, id, text);
		}
	}
	if (cover) out.cover = cover.uri;
	if (synced) out.lyrics = synced;
}

/** Decodes lyrics' text in an ID3 encoding, keeping its lines: `\r\n` and `\r` as `\n`. */
const decodeLyrics = (b: Uint8Array, encoding: number) => {
	const text =
		encoding === 1 && b[0] === 0xfe
			? new TextDecoder('utf-16be').decode(b.subarray(2))
			: new TextDecoder(
					['latin1', 'utf-16le', 'utf-16be', 'utf-8'][encoding] ?? 'latin1'
				).decode(b);
	return (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replace(
		/\r\n?/g,
		'\n'
	);
};

const lrcStamp = (ms: number) => {
	const cs = Math.round(ms / 10);
	return `${String(Math.floor(cs / 6000)).padStart(2, '0')}:${((cs % 6000) / 100).toFixed(2).padStart(5, '0')}`;
};

/**
 * Turns a SYLT frame into LRC: encoding, language, time format (2 = milliseconds; 1, MPEG frames, can't
 * be timed without decoding), content type, descriptor, then a text and a 32-bit time per entry.
 * An entry starting with a line break starts a line, the rest of its line timed word by word;
 * without breaks, each entry is a line.
 */
function syltToLrc(frame: Uint8Array): string | undefined {
	const encoding = frame[0];
	if (frame[4] !== 2) return undefined;
	const nul = encoding === 1 || encoding === 2 ? 2 : 1;
	let p = textEnd(frame, 6, encoding) + nul;
	const entries: { ms: number; text: string }[] = [];
	while (p < frame.length) {
		const end = textEnd(frame, p, encoding);
		if (end + nul + 4 > frame.length) break;
		const text = decodeLyrics(frame.subarray(p, end), encoding);
		entries.push({
			ms: u32be(frame, end + nul),
			text: (text.startsWith('\n') ? '\n' : '') + cleaned(text)
		});
		p = end + nul + 4;
	}
	if (!entries.length) return undefined;
	const syllables = entries.some((e) => e.text.startsWith('\n'));
	const lines: { ms: number; text: string }[][] = [];
	for (const e of entries)
		if (!syllables || e.text.startsWith('\n') || !lines.length)
			lines.push([{ ms: e.ms, text: e.text.trim() }]);
		else lines[lines.length - 1].push(e);
	return lines
		.map((l) =>
			l.length === 1
				? `[${lrcStamp(l[0].ms)}]${l[0].text}`
				: `[${lrcStamp(l[0].ms)}]${l.map((w) => `<${lrcStamp(w.ms)}>${w.text}`).join(' ')}`
		)
		.join('\n');
}

/** Reads ID3v1: the last 128 bytes, fixed-width Latin-1, for what ID3v2 didn't say. */
function readId3v1(b: Uint8Array, out: SoundTags) {
	const t = b.subarray(b.length - 128);
	if (ascii(t, 0, 3) !== 'TAG') return;
	const field = (from: number, to: number) =>
		cleaned(new TextDecoder('latin1').decode(t.subarray(from, to)));
	out.title ||= field(3, 33) || undefined;
	out.artist ||= field(33, 63) || undefined;
	out.album ||= field(63, 93) || undefined;
	out.year ||= field(93, 97) || undefined;
	// v1.1: a zero byte, then the track number.
	if (t[125] === 0 && t[126]) out.track ||= String(t[126]);
}

/** Reads FLAC's metadata blocks, after its `fLaC` marker. */
function readFlac(b: Uint8Array, out: SoundTags, rest: Record<string, string>) {
	let at = 4;
	let total: number | undefined;
	let tracks: string | undefined;
	while (at + 4 <= b.length) {
		const last = b[at] & 0x80;
		const type = b[at] & 0x7f;
		const length = (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3];
		const block = b.subarray(at + 4, at + 4 + length);
		at += 4 + length;
		if (type === 0 && block.length >= 18) {
			out.sampleRate = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4);
			out.channels = ((block[12] >> 1) & 7) + 1;
			out.bitDepth = (((block[12] & 1) << 4) | (block[13] >> 4)) + 1;
			total = (block[13] & 0x0f) * 2 ** 32 + u32be(block, 14);
		} else if (type === 4) tracks = readVorbisComment(block, out, rest);
		else if (type === 6) out.cover ??= flacPicture(block);
		if (last) break;
	}
	withTrackCount(out, tracks);
	if (total && out.sampleRate) out.duration = total / out.sampleRate;
}

/** Joins "8" and a count of 9 as "8/9". */
function withTrackCount(out: SoundTags, tracks: string | undefined) {
	if (out.track && tracks && !out.track.includes('/'))
		out.track = `${out.track}/${tracks}`;
}

/** Turns a FLAC picture block (type, MIME, description, size, colors, then the image) into a data: URI. */
function flacPicture(block: Uint8Array): string {
	let p = 4;
	const mimeLength = u32be(block, p);
	const mime = ascii(block, p + 4, mimeLength);
	p += 4 + mimeLength;
	p += 4 + u32be(block, p) + 16;
	const size = u32be(block, p);
	return dataUri(mime, block.subarray(p + 4, p + 4 + size));
}

/**
 * Reads Vorbis comments (xiph.org/vorbis/doc/v-comment.html), as FLAC, Ogg Vorbis and Opus carry them:
 * a vendor string, then `NAME=value` entries. Returns the album's track count, when written.
 */
function readVorbisComment(
	block: Uint8Array,
	out: SoundTags,
	rest: Record<string, string>
): string | undefined {
	let tracks: string | undefined;
	let p = 4 + u32le(block, 0);
	const count = u32le(block, p);
	p += 4;
	for (let i = 0; i < count && p + 4 <= block.length; i++) {
		const n = u32le(block, p);
		const entry = new TextDecoder().decode(block.subarray(p + 4, p + 4 + n));
		p += 4 + n;
		const eq = entry.indexOf('=');
		if (eq < 1) continue;
		const name = entry.slice(0, eq);
		const value = entry.slice(eq + 1).trim();
		if (!value) continue;
		const key = name.toUpperCase();
		const field = VORBIS_FIELDS[key];
		if (key === 'TRACKTOTAL' || key === 'TOTALTRACKS') tracks = value;
		// Ogg's cover: a FLAC picture block in base64.
		else if (key === 'METADATA_BLOCK_PICTURE') {
			try {
				out.cover ??= flacPicture(base64ToBytes(value));
			} catch {
				// Not base64: no cover.
			}
		} else if (field && !out[field]) Object.assign(out, { [field]: value });
		else if (!field) setOwn(rest, name.toLowerCase(), value);
	}
	return tracks;
}

/**
 * Reads Ogg (rfc3533): pages of lacing segments that join into packets. The comment header is the
 * second packet, `\x03vorbis` or `OpusTags` then Vorbis comments; it spans pages when it holds a
 * cover.
 */
function readOgg(b: Uint8Array, out: SoundTags, rest: Record<string, string>) {
	const packets: Uint8Array[] = [];
	let packet: number[] = [];
	for (let at = 0; packets.length < 2 && ascii(b, at, 4) === 'OggS';) {
		const segments = b[at + 26];
		let p = at + 27 + segments;
		for (let s = 0; s < segments && packets.length < 2; s++) {
			const n = b[at + 27 + s];
			// Spread in slices: a cover runs to megabytes, past what one push takes as arguments.
			for (let i = p; i < p + n; i += 0x8000)
				packet.push(...b.subarray(i, Math.min(p + n, i + 0x8000)));
			p += n;
			if (n < 255) {
				packets.push(Uint8Array.from(packet));
				packet = [];
			}
		}
		at = p;
	}
	const head = packets[1];
	if (!head) return;
	const marker = ['\x03vorbis', 'OpusTags'].find(
		(m) => ascii(head, 0, m.length) === m
	);
	if (marker)
		withTrackCount(
			out,
			readVorbisComment(head.subarray(marker.length), out, rest)
		);
}

/** Maps iTunes-style MP4 tags: atoms under `ilst` named as these, each holding a `data` atom. */
const MP4_FIELDS: Record<string, Field> = {
	'\xa9nam': 'title',
	'\xa9ART': 'artist',
	'\xa9alb': 'album',
	aART: 'albumArtist',
	'\xa9wrt': 'composer',
	'\xa9day': 'year',
	'\xa9gen': 'genre',
	'\xa9cmt': 'comment',
	'\xa9lyr': 'lyrics'
};

/**
 * Reads MP4 and M4A: `moov/udta/meta/ilst`, found by its name (the moov may sit at the end). A `data`
 * atom is its size, `data`, a type (1: UTF-8, 13: JPEG, 14: PNG, 0: binary), a locale, the value.
 * `trkn` is binary: two pad bytes, the track, the count. `----` is a free-form tag named by its
 * `name` atom.
 */
function readMp4(b: Uint8Array, out: SoundTags, rest: Record<string, string>) {
	// `meta`'s handler (`hdlr`) comes between: four letters inside the audio data aren't a tag.
	let ilst = find(b, 'ilst');
	while (ilst >= 0 && find(b, 'meta', ilst - 64, ilst) < 0)
		ilst = find(b, 'ilst', ilst + 4);
	if (ilst < 4) return;
	const end = Math.min(b.length, ilst - 4 + u32be(b, ilst - 4));
	for (let at = ilst + 4; at + 8 <= end;) {
		const size = u32be(b, at);
		if (size < 8) break;
		const name = ascii(b, at + 4, 4);
		const atom = b.subarray(at + 8, at + size);
		at += size;
		let tag = name;
		let data: Uint8Array | undefined;
		for (let p = 0; p + 8 <= atom.length;) {
			const n = u32be(atom, p);
			if (n < 8) break;
			const kind = ascii(atom, p + 4, 4);
			if (kind === 'name')
				tag = new TextDecoder().decode(atom.subarray(p + 12, p + n));
			else if (kind === 'data') data ??= atom.subarray(p + 8, p + n);
			p += n;
		}
		if (!data || data.length < 8) continue;
		const type = u32be(data, 0) & 0xffffff;
		const value = data.subarray(8);
		if (name === 'covr') {
			out.cover ??= dataUri(type === 14 ? 'image/png' : 'image/jpeg', value);
			continue;
		}
		if (name === 'trkn' || name === 'disk') {
			if (value.length < 6) continue;
			const n = (value[2] << 8) | value[3];
			const of = (value[4] << 8) | value[5];
			const text = of ? `${n}/${of}` : String(n);
			if (name === 'trkn') out.track ??= text;
			else rest.disc = text;
			continue;
		}
		if (type !== 1) continue;
		const text = new TextDecoder().decode(value).replace(/\r\n?/g, '\n').trim();
		if (!text) continue;
		const field = MP4_FIELDS[name];
		if (field) {
			if (!out[field]) Object.assign(out, { [field]: text });
		} else setOwn(rest, tag, text);
	}
}

/** Reads WAV's chunks: `fmt ` for the stream, `LIST`/`INFO` for tags, `data` for the length. */
function readWav(b: Uint8Array, out: SoundTags, rest: Record<string, string>) {
	let at = 12;
	let bytesPerSecond = 0;
	while (at + 8 <= b.length) {
		const id = ascii(b, at, 4);
		const size = u32le(b, at + 4);
		const chunk = b.subarray(at + 8, at + 8 + size);
		if (id === 'fmt ' && chunk.length >= 16) {
			out.channels = u16le(chunk, 2);
			out.sampleRate = u32le(chunk, 4);
			bytesPerSecond = u32le(chunk, 8);
			out.bitDepth = u16le(chunk, 14);
		} else if (id === 'LIST' && ascii(chunk, 0, 4) === 'INFO') {
			for (let p = 4; p + 8 <= chunk.length;) {
				const sub = ascii(chunk, p, 4);
				const n = u32le(chunk, p + 4);
				const text = cleaned(
					new TextDecoder().decode(chunk.subarray(p + 8, p + 8 + n))
				);
				p += 8 + n + (n & 1);
				if (!text) continue;
				const field = INFO_FIELDS[sub];
				if (field) Object.assign(out, { [field]: text });
				else setOwn(rest, INFO_NAMES[sub] ?? sub, text);
			}
		} else if (id === 'data' && bytesPerSecond)
			out.duration = size / bytesPerSecond;
		at += 8 + size + (size & 1);
	}
}

/** Sets the order a sound document lists its fields in: what it is, then how it's encoded. */
const ORDER: Exclude<Field, 'lyrics'>[] = [
	'title',
	'artist',
	'album',
	'albumArtist',
	'year',
	'track',
	'genre',
	'composer',
	'comment',
	'duration',
	'sampleRate',
	'bitDepth',
	'channels'
];

/**
 * Turns an opened sound file into a document: the sound itself by its name, a path the host reads it
 * back by (so the bytes never pass through the text), then what the file says about itself.
 * `stream` reads what the tags leave out from the stream itself (an MP3's or a WebM's length).
 */
export function soundDocument(
	name: string,
	bytes: Uint8Array,
	stream?: (
		bytes: Uint8Array
	) => Pick<SoundTags, 'duration' | 'sampleRate' | 'channels'>
): Record<string, unknown> {
	const { cover, tags, lyrics, ...fields } = soundTags(bytes);
	if (stream && (!fields.duration || !fields.sampleRate || !fields.channels)) {
		const s = stream(bytes);
		fields.duration ??= s.duration && Math.round(s.duration * 1000) / 1000;
		fields.sampleRate ??= s.sampleRate;
		fields.channels ??= s.channels;
	}
	const doc: Record<string, unknown> = { sound: name };
	for (const f of ORDER) if (fields[f] !== undefined) doc[f] = fields[f];
	if (cover) doc.cover = cover;
	if (tags) doc.tags = tags;
	if (lyrics) doc.lyrics = lyrics;
	return doc;
}

/** Reads what a sound file's bytes say about it; returns empty for a format these readers don't know. */
export function soundTags(bytes: Uint8Array): SoundTags {
	const out: SoundTags = {};
	const rest: Record<string, string> = {};
	try {
		if (ascii(bytes, 0, 3) === 'ID3') readId3v2(bytes, out, rest);
		else if (ascii(bytes, 0, 4) === 'fLaC') readFlac(bytes, out, rest);
		else if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE')
			readWav(bytes, out, rest);
		else if (ascii(bytes, 0, 4) === 'OggS') readOgg(bytes, out, rest);
		else if (ascii(bytes, 4, 4) === 'ftyp') readMp4(bytes, out, rest);
		if (bytes.length > 128 && !out.title) readId3v1(bytes, out);
	} catch {
		// A tag cut short: what was read so far stands.
	}
	if (Object.keys(rest).length) out.tags = rest;
	return out;
}
