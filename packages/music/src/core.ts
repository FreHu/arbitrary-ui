import { messages, t } from './i18n/index';
import type { Plugin } from '@arbitrary-ui/core/plugins';
import {
	audioOf,
	lyricsFile,
	shaderFile,
	songFile,
	notesOf,
	peaksOf,
	soundColumn,
	SOUND_EXTENSIONS,
	type Notes,
	type Peaks,
	type Sound
} from './infer/sounds';
import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
import { durationText } from '@arbitrary-ui/core/infer/values/durations';
import type { Formatted, FormatOptions } from '@arbitrary-ui/core/infer/values';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import { parseClock } from '@arbitrary-ui/core/infer/values/durations';
import { parseLrc, type Lyrics } from './infer/lrc';
import { HTTP_URL } from '@arbitrary-ui/core/infer/guards';
import { soundDocument } from './infer/sound-tags';
import { isSound, soundFormat } from './infer/sound-format';
import { soundColumns } from './infer/sound-columns';

/** Describes `kind: 'audio'`: the sound to play; `text` is its caption. */
export type AudioFormatted = Formatted & { kind: 'audio'; data: Sound };
/** Describes `kind: 'lyrics'`: synchronized lyrics, from LRC; `text` is their caption. */
export type LyricsFormatted = Formatted & { kind: 'lyrics'; data: Lyrics };

/**
 * When a host (Orca) cannot name the opened file and passes synthetic `file.<ext>`, uses the
 * song's `artist` / `title` tags for the player caption instead of `file.<ext>`.
 */
function syntheticTagCaption(src: string, parent: unknown): string | undefined {
	if (
		!/^file\.[a-z0-9]+$/i.test(src)
		|| typeof parent !== 'object'
		|| parent === null
	)
		return undefined;
	const p = parent as Record<string, unknown>;
	const title = typeof p.title === 'string' ? p.title.trim() : '';
	const artist = typeof p.artist === 'string' ? p.artist.trim() : '';
	return [artist, title].filter(Boolean).join(' — ') || undefined;
}

function audioFormatted(
	a: Sound | undefined,
	o: FormatOptions,
	parent?: unknown
): AudioFormatted | undefined {
	if (!a) return undefined;
	const size =
		a.bytes === undefined ? undefined : formatBytes(a.bytes, o.locale);
	return {
		kind: 'audio',
		// Names a file beside the data by its path: which clip it is says more than "MP3".
		text: a.local
			? (syntheticTagCaption(a.src, parent) ?? a.src)
			: [a.format, size].filter(Boolean).join(' · ') || t('music.value.audio'),
		title: a.inline ? undefined : a.src,
		href: a.src,
		data: a
	};
}

const NOTE_NAMES = [
	'C',
	'C♯',
	'D',
	'D♯',
	'E',
	'F',
	'F♯',
	'G',
	'G♯',
	'A',
	'A♯',
	'B'
];
/** Returns a MIDI note number's name, in scientific pitch: 60 → "C4". */
export const midiName = (n: number) =>
	`${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

const PITCH_LAST = new Set(['pitch', 'note', 'key']);

/**
 * Returns a MIDI note number's name, 60 → "C4": always under a `midi` key, and under `pitch`, `note`
 * or `key` in an object that also has a duration, like a note in a song.
 */
function noteName(
	n: number,
	last: string,
	parent: unknown
): string | undefined {
	if (!Number.isInteger(n) || n < 0 || n > 127) return undefined;
	if (last !== 'midi') {
		if (!PITCH_LAST.has(last) || typeof parent !== 'object' || parent === null)
			return undefined;
		if (!Object.keys(parent).some((k) => /^(duration|dur|d|length)$/i.test(k)))
			return undefined;
	}
	return midiName(n);
}

/** Decides whether an object holds a sound: a song's document, a playlist's row. */
function besideSound(parent: unknown): boolean {
	if (typeof parent !== 'object' || parent === null) return false;
	return Object.entries(parent).some(
		([k, v]) => typeof v === 'string' && !!audioOf(v, keyWords(k), parent)
	);
}

export const musicCore = {
	name: 'music',
	messages,
	// The songs a block lists, its lyrics and its visualizer: any other line is no file of it.
	fenceFiles: {
		music: (code) =>
			code
				.split('\n')
				.map((line) => line.trim())
				.filter((l) => songFile(l) ?? lyricsFile(l) ?? shaderFile(l))
	},
	values: [
		{
			kind: 'audio',
			label: () => t('music.formatAudio'),
			string: (s, c) =>
				audioFormatted(audioOf(s, c.words, c.parent), c.o, c.parent),
			// Plays any link when the options ask for sound, as well as what's recognized anyway.
			fromOptions: (value, c) =>
				typeof value === 'string'
					? audioFormatted(
							audioOf(value, ['audio'], c.parent)
								?? (HTTP_URL.test(value)
									? { src: value, inline: false }
									: undefined),
							c.o,
							c.parent
						)
					: undefined,
			description:
				'A player for a data:audio URI, base64 sound or http(s) link; a link asks before it plays unless the reader turned on web media'
		},
		{
			kind: 'lyrics',
			// Detects LRC in lrclib's `syncedLyrics`, a `lyrics` field, a song's LYRICS tag.
			string: (s, c): LyricsFormatted | undefined => {
				const lyrics = s.includes('\n') ? parseLrc(s) : undefined;
				if (!lyrics) return undefined;
				const count = lyrics.lines.filter((l) => l.text).length;
				return {
					kind: 'lyrics',
					text: t('music.value.lyrics', {
						count,
						n: formatCount(count, c.o.locale)
					}),
					data: lyrics
				};
			},
			opensBelow: true
		},
		{
			kind: 'songLength',
			// Reads a song's `duration` beside its sound: the documents this plugin writes give it in
			// seconds, as tag formats and players do. Elsewhere a bare duration's unit is unknown.
			number: (n, c) =>
				c.words.at(-1) === 'duration' && besideSound(c.parent)
					? durationText(n * 1000, c.o)
					: undefined,
			// "3:45" beside a song is minutes and seconds; elsewhere it may be hours and minutes.
			string: (s, c) => {
				const last = c.words.at(-1);
				const clock =
					(last === 'duration' || last === 'length') && besideSound(c.parent)
						? parseClock(s, 'm:ss')
						: undefined;
				return clock && { ...durationText(clock.ms, c.o), title: s };
			}
		},
		{
			kind: 'note',
			number: (n, c) => {
				const note = noteName(n, c.words.at(-1) ?? '', c.parent);
				return note
					? {
							kind: 'plain',
							text: note,
							title: t('music.value.midiNote', { number: String(n) })
						}
					: undefined;
			}
		}
	],
	files: [
		{
			extensions: SOUND_EXTENSIONS,
			sniff: isSound,
			mime: 'audio/*',
			document: (name, bytes) => soundDocument(name, bytes, soundFormat),
			columns: {
				columns: [
					{ key: 'artist', label: () => t('music.column.artist') },
					{ key: 'album', label: () => t('music.column.album') },
					{
						key: 'length',
						label: () => t('music.column.length'),
						fieldOptions: { format: 'duration', sourceUnit: 's' }
					}
				],
				read: soundColumns
			},
			// Takes the song's lyrics over any in its tags.
			companion: {
				extension: '.lrc',
				join: (doc, lyrics) => ({ ...doc, lyrics })
			},
			// Makes songs opened together a playlist, in the order their names give (`01 Intro`, `02 …`).
			together: {
				rootOptions: { view: 'playlist' },
				label: (name) => t('music.folder.playFolder', { name }),
				title: () => t('music.folder.playFolderTitle'),
				name: () => t('music.folder.mode'),
				icon: 'playlist'
			}
		},
		// Shows lyrics as such by their own detection (see `lyrics`). Only by name: `[12:34:56]
		// started` opens many a log line, and reads as LRC.
		{ extensions: ['.lrc'], mime: 'text/plain' }
	],
	views: [
		// Draws the notes and makes them playable, the data itself below.
		{
			name: 'notes',
			detect: (v): Notes | undefined => notesOf(v),
			placement: 'above'
		},
		// Peaks are numbers nobody reads one by one: the outline they draw.
		{
			name: 'peaks',
			detect: (v, c): Peaks | undefined => peaksOf(v, c.key),
			placement: 'instead'
		},
		{
			name: 'playlist',
			/** Finds the key each row's sound is under. */
			fromOptions: (v): string | undefined => soundColumn(v),
			description: 'Plays rows that each hold a sound one after another',
			placement: 'instead'
		}
	]
} satisfies Plugin;
