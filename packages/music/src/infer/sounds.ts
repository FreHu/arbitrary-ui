import { t as translate } from '../i18n/index';
import {
	base64Bytes,
	base64DataUri,
	base64Head
} from '@arbitrary-ui/core/infer/formats/base64';
import {
	HTTP_URL,
	hasScheme,
	isFiniteNumber,
	keyInEveryRow
} from '@arbitrary-ui/core/infer/guards';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import {
	asFile,
	mediaPath,
	saysFile,
	statedType
} from '@arbitrary-ui/core/infer/values/media';
import { own } from '@arbitrary-ui/core/infer/record';

export interface Sound {
	/** Holds something an <audio> can play: a link, a data URI, or one built for bare base64. */
	src: string;
	/** Names the format: "MP3", "WAV", "OGG"…; undefined for a link without an extension. */
	format?: string;
	/** Holds the decoded size, for audio in the data itself. */
	bytes?: number;
	/** Marks sound in the data (a data URI or base64), so its samples can always be read. */
	inline: boolean;
	/** Holds a path to a file beside the data (`src`), read from its folder when the host can. */
	local?: true;
}

const DATA_AUDIO = base64DataUri('audio');
/**
 * Lists sound extensions, WebM too: a download of a video's sound (Opus in WebM) plays in <audio>, its picture unused.
 * `.mpeg` and `.mpga` are what browsers and converter sites save `audio/mpeg` as (`song.mp3.mpeg`).
 */
export const SOUND_EXTENSIONS = [
	'.mp3',
	'.mpga',
	'.mpeg',
	'.wav',
	'.ogg',
	'.oga',
	'.opus',
	'.flac',
	'.aac',
	'.m4a',
	'.weba',
	'.webm'
];
const AUDIO_EXT = new RegExp(
	`\\.(${SOUND_EXTENSIONS.map((e) => e.slice(1)).join('|')})(?:\\?.*)?$`,
	'i'
);
/** Holds the words in a key that make its link sound: `audio`, `voiceUrl`, `recording`… */
const AUDIO_KEY = new Set([
	'audio',
	'sound',
	'voice',
	'recording',
	'podcast',
	'enclosure'
]);
/** Holds the words that make a link sound only beside a track's fields: a track's `previewUrl`. */
const PREVIEW_KEY = new Set(['preview', 'sample', 'clip']);
/** Lists sibling fields that name what a link points at. */
const MIME_KEYS = ['type', 'mimeType', 'mime_type', 'contentType', 'mime'];

const FORMAT: Record<string, string> = {
	mpeg: 'MP3',
	mp3: 'MP3',
	wav: 'WAV',
	wave: 'WAV',
	'x-wav': 'WAV',
	ogg: 'OGG',
	oga: 'OGG',
	opus: 'OPUS',
	flac: 'FLAC',
	aac: 'AAC',
	mp4: 'M4A',
	m4a: 'M4A',
	webm: 'WEBM',
	weba: 'WEBM'
};

/** Reads what a file's opening bytes say it is: an ID3 tag or an MP3 frame, RIFF WAVE, OggS, fLaC. */
function sniff(s: string): [mime: string, format: string] | undefined {
	const h = base64Head(s, 12);
	if (!h) return undefined;
	if (h.startsWith('ID3')) return ['audio/mpeg', 'MP3'];
	if (h.charCodeAt(0) === 0xff && (h.charCodeAt(1) & 0xe0) === 0xe0)
		return ['audio/mpeg', 'MP3'];
	if (h.startsWith('RIFF') && h.slice(8, 12) === 'WAVE')
		return ['audio/wav', 'WAV'];
	if (h.startsWith('OggS')) return ['audio/ogg', 'OGG'];
	if (h.startsWith('fLaC')) return ['audio/flac', 'FLAC'];
}

/** Marks a music track or episode: Spotify's `{ preview_url, artists, duration_ms }`, Deezer's `{ preview, artist }`. */
const TRACK_KEY = new Set(['artist', 'artists', 'album', 'track', 'episode']);
function isTrack(parent: unknown): boolean {
	if (typeof parent !== 'object' || parent === null) return false;
	return Object.keys(parent).some((k) =>
		keyWords(k).some((w) => TRACK_KEY.has(w))
	);
}

function siblingMime(parent: unknown): string | undefined {
	if (typeof parent !== 'object' || parent === null) return undefined;
	const p = parent as Record<string, unknown>;
	for (const k of MIME_KEYS) if (typeof p[k] === 'string') return p[k];
}

/** Finds the file a line names by its path in the opened folder; a URL isn't one. */
function folderPath(line: string): string | undefined {
	const p = line.trim();
	if (!p || hasScheme(p) || p.startsWith('//') || p.includes('\\'))
		return undefined;
	return p;
}

/** Reads a music block's line naming a visualizer in the opened folder: a fragment shader, `rings.frag`. */
export const shaderFile = (line: string): string | undefined => {
	const p = folderPath(line);
	return p && /\.(frag|glsl)$/i.test(p) ? p : undefined;
};

/** Reads a music block's line naming synchronized lyrics in the opened folder: `song.lrc`. */
export const lyricsFile = (line: string): string | undefined => {
	const p = folderPath(line);
	return p && /\.lrc$/i.test(p) ? p : undefined;
};

/**
 * Reads a sound file named by a path in the opened folder, as written in a music block: `song.mp3`,
 * `../music/song.flac`, `/music/song.mp3` from the folder's root. A link isn't: see {@link webSong}.
 */
export function songFile(line: string): Sound | undefined {
	const p = folderPath(line);
	const ext = p && AUDIO_EXT.exec(p)?.[1].toLowerCase();
	if (!ext) return undefined;
	return {
		src: p,
		format: FORMAT[ext],
		inline: false,
		local: true
	};
}

/**
 * Reads a music block's line linking to a sound file on the web: `https://example.com/song.mp3`.
 * Only `https:`, which every host's policy lets media load from; it plays once the reader agrees.
 */
export function webSong(line: string): Sound | undefined {
	const p = line.trim();
	if (!/^https:\/\/\S+$/i.test(p)) return undefined;
	const ext = AUDIO_EXT.exec(p.split('#')[0])?.[1].toLowerCase();
	return ext ? { src: p, format: FORMAT[ext], inline: false } : undefined;
}

/** Names a song on the web by its file, without its extension: `Night Drive` for `…/Night%20Drive.mp3`. */
export function webSongTitle(url: string): string {
	const name = new URL(url).pathname.split('/').at(-1) ?? '';
	let decoded = name;
	try {
		decoded = decodeURIComponent(name);
	} catch {
		// A stray `%` keeps the name as written.
	}
	return decoded.replace(/\.\w+$/, '') || new URL(url).hostname;
}

/**
 * Finds sound in a string: a `data:audio/…` URI, bare base64 that opens like an audio file
 * (Google TTS `audioContent`, ElevenLabs `audio_base64`), or a link that is audio by its
 * extension, its key (`previewUrl` of a track, `audio`) or a sibling `audio/*` type.
 */
export function audioOf(
	s: string,
	/** Holds the key's words (see keyWords). */
	words: readonly string[] = [],
	parent?: unknown
): Sound | undefined {
	const m = DATA_AUDIO.exec(s);
	if (m)
		return {
			src: s,
			format: own(FORMAT, m[1].toLowerCase()) ?? m[1].toUpperCase(),
			bytes: base64Bytes(s.slice(m[0].length)),
			inline: true
		};
	// A `video` key's link or file is a video's, though a WebM name fits sound too.
	if (words.includes('video') && !words.some((w) => AUDIO_KEY.has(w)))
		return undefined;
	if (HTTP_URL.test(s)) {
		const ext = AUDIO_EXT.exec(s)?.[1].toLowerCase();
		const mime = siblingMime(parent);
		const audible =
			ext
			|| words.some((w) => AUDIO_KEY.has(w))
			|| (words.some((w) => PREVIEW_KEY.has(w)) && isTrack(parent))
			|| mime?.toLowerCase().startsWith('audio/');
		return audible
			? {
					src: s,
					format: ext && FORMAT[ext],
					inline: false
				}
			: undefined;
	}
	// A dataset's clips beside it (Common Voice's `path`: `common_voice_cs_123.mp3`).
	const local = mediaPath(s, words, parent);
	const ext = local && AUDIO_EXT.exec(local)?.[1].toLowerCase();
	// A word on its own more often than a sound: `claude.opus` is a model.
	if (ext === 'opus' && !local?.includes('/') && !saysFile(words, parent))
		return undefined;
	// A stated type wins over the name: a holiday.mp3 its document says is a JPEG isn't sound.
	const stated = asFile(s) ? statedType(parent) : undefined;
	if (local && (stated ? stated.startsWith('audio/') : ext))
		return {
			src: local,
			format: ext ? FORMAT[ext] : stated?.split('/')[1].toUpperCase(),
			inline: false,
			local: true
		};
	if (s.length < 256) return undefined;
	const found = sniff(s);
	if (found)
		return {
			src: `data:${found[0]};base64,${s}`,
			format: found[1],
			bytes: base64Bytes(s),
			inline: true
		};
}

/** Finds the key every row holds its sound under, for rows to play one after another; else undefined. */
export function soundColumn(rows: unknown): string | undefined {
	return keyInEveryRow(
		rows,
		(r, k) => typeof r[k] === 'string' && !!audioOf(r[k], keyWords(k), r)
	);
}

/** Holds a waveform overview: per column, the lowest and highest sample, scaled to -1…1. */
export interface Peaks {
	min: number[];
	max: number[];
	/** Holds the seconds, when the data says. */
	duration?: number;
}

const PEAKS_KEY = new Set(['peaks', 'waveform']);

/**
 * Finds a waveform in the data: BBC audiowaveform JSON (`{ sample_rate, samples_per_pixel, bits,
 * data: [min, max, …] }`, channels interleaved), or a `peaks` / `waveform` list of levels.
 */
export function peaksOf(value: unknown, key?: string): Peaks | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	if (Array.isArray(value)) {
		if (!key || !keyWords(key).some((w) => PEAKS_KEY.has(w))) return undefined;
		if (value.length < 16 || !value.every(isFiniteNumber)) return undefined;
		let top = 0;
		for (const v of value) top = Math.max(top, Math.abs(v));
		const scale = top || 1;
		return {
			min: value.map((v) => -Math.abs(v) / scale),
			max: value.map((v) => Math.abs(v) / scale)
		};
	}
	const o = value as Record<string, unknown>;
	const data = o.data;
	if (
		!isFiniteNumber(o.sample_rate)
		|| !isFiniteNumber(o.samples_per_pixel)
		|| !Array.isArray(data)
		|| data.length < 4
		|| !data.every(isFiniteNumber)
	)
		return undefined;
	const channels =
		isFiniteNumber(o.channels) && o.channels > 0 ? o.channels : 1;
	const full = o.bits === 16 ? 32768 : 128;
	const min: number[] = [];
	const max: number[] = [];
	// Every column's pairs for all channels, merged into one outline.
	for (let i = 0; i + channels * 2 <= data.length; i += channels * 2) {
		let lo = 0;
		let hi = 0;
		for (let c = 0; c < channels; c++) {
			lo = Math.min(lo, data[i + c * 2] / full);
			hi = Math.max(hi, data[i + c * 2 + 1] / full);
		}
		min.push(lo);
		max.push(hi);
	}
	return {
		min,
		max,
		duration: (min.length * o.samples_per_pixel) / o.sample_rate
	};
}

export interface Note {
	/** Holds the seconds from the start. */
	time: number;
	duration: number;
	/** Holds the MIDI note number: 60 is middle C. */
	midi: number;
	velocity?: number;
	track: string;
}

export interface Notes {
	notes: Note[];
	/** Lists the tracks in order of first appearance. */
	tracks: string[];
}

const TIME_KEYS = ['time', 't', 'start', 'startTime', 'start_time', 'onset'];
const DURATION_KEYS = ['duration', 'd', 'dur', 'length'];
const PITCH_KEYS = ['midi', 'pitch', 'note', 'value', 'key'];
const TRACK_KEYS = ['track', 'channel', 'instrument', 'voice', 'part'];
/** Reads a note's track as named in its field: `piano`, channel `2`; anything else is unnamed. */
const trackName = (v: unknown) =>
	typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
		? String(v)
		: '';
const NOTE_NAME = /^([a-g])([#b♯♭]?)(-?\d)$/i;
const ACCIDENTAL: Record<string, number> = {
	'#': 1,
	'♯': 1,
	b: -1,
	'♭': -1
};
const SEMITONE: Record<string, number> = {
	c: 0,
	d: 2,
	e: 4,
	f: 5,
	g: 7,
	a: 9,
	b: 11
};
/** Below this, a list with a time and a number is more likely something else. */
const MIN_NOTES = 8;

/** Turns a pitch into a MIDI number: `60`, or a name like `C4`, `f#3`, `Eb5`. */
export function midiOf(v: unknown): number | undefined {
	if (isFiniteNumber(v)) return v >= 0 && v <= 127 ? v : undefined;
	if (typeof v !== 'string') return undefined;
	const m = NOTE_NAME.exec(v.trim());
	if (!m) return undefined;
	const shift = ACCIDENTAL[m[2].toLowerCase()] ?? 0;
	return 12 * (Number(m[3]) + 1) + SEMITONE[m[1].toLowerCase()] + shift;
}

const pick = (o: Record<string, unknown>, keys: string[]) =>
	keys.find((k) => k in o);

function eventsOf(
	list: unknown[],
	track: string | undefined
): Note[] | undefined {
	const first = list.find((v) => typeof v === 'object' && v !== null) as
		| Record<string, unknown>
		| undefined;
	if (!first) return undefined;
	const t = pick(first, TIME_KEYS);
	const d = pick(first, DURATION_KEYS);
	const p = pick(first, PITCH_KEYS);
	if (!t || !d || !p) return undefined;
	const tr = pick(first, TRACK_KEYS);
	const notes: Note[] = [];
	for (const v of list) {
		if (typeof v !== 'object' || v === null) return undefined;
		const e = v as Record<string, unknown>;
		const midi = midiOf(e[p]);
		if (!isFiniteNumber(e[t]) || !isFiniteNumber(e[d]) || midi === undefined)
			return undefined;
		notes.push({
			time: e[t],
			duration: e[d],
			midi,
			velocity: isFiniteNumber(e.velocity) ? e.velocity : undefined,
			track: track ?? (tr ? trackName(e[tr]) : '')
		});
	}
	return notes;
}

/**
 * Finds notes to draw as a piano roll: a list of `{ time, duration, midi | pitch | note }` events
 * (`C4` names are fine), or Tone.js MIDI JSON, `{ tracks: [{ name, notes: [...] }] }`.
 */
export function notesOf(value: unknown): Notes | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	// Every render asks; a long song is walked once.
	if (seen.has(value)) return seen.get(value);
	const found = findNotes(value);
	seen.set(value, found);
	return found;
}
const seen = new WeakMap<object, Notes | undefined>();

function findNotes(value: object): Notes | undefined {
	let notes: Note[] | undefined;
	if (Array.isArray(value)) notes = eventsOf(value, undefined);
	else {
		const tracks = (value as Record<string, unknown>).tracks;
		if (!Array.isArray(tracks)) return undefined;
		notes = [];
		for (const [i, tr] of tracks.entries()) {
			if (typeof tr !== 'object' || tr === null) return undefined;
			const t = tr as Record<string, unknown>;
			if (!Array.isArray(t.notes)) return undefined;
			if (!t.notes.length) continue;
			const name =
				typeof t.name === 'string' && t.name
					? t.name
					: translate('music.track', { n: i + 1 });
			const found = eventsOf(t.notes, name);
			if (!found) return undefined;
			notes.push(...found);
		}
	}
	if (!notes || notes.length < MIN_NOTES) return undefined;
	const tracks = [...new Set(notes.map((n) => n.track))];
	return { notes, tracks };
}
