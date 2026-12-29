import { afterAll, describe, expect, it } from 'vitest';
import { install, togetherIn, uninstall } from '@arbitrary-ui/core/plugins';
import { viewsOf } from '@arbitrary-ui/core/infer/views';
import { musicCore } from '../core';
import { audioOf, midiOf, notesOf, peaksOf, webSongTitle } from './sounds';
import { imageOf } from '@arbitrary-ui/core/infer/formats/encoded';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { formatValue } from '@arbitrary-ui/core/infer/values';

/** Builds the base64 of a file that opens with `head`, padded out past the length checks. */
const file = (head: string) =>
	btoa(head + '\0'.repeat(400 - head.length)).replace(/=+$/, '');

install(musicCore);
afterAll(() => uninstall('music'));

describe('note names', () => {
	it.each([
		['midi', 72, 'C5'],
		['midi', 61, 'C♯4']
	])('%s: %s reads as %s', (key, value, text) => {
		expect(formatValue(key, value).text).toBe(text);
	});
	it('a pitch beside note timing reads as a note', () => {
		expect(formatValue('pitch', 60, { time: 0, duration: 1 }).text).toBe('C4');
		expect(formatValue('key', 60, { name: 'x' }).text).toBe('60');
	});
	it('are a plugin: without it, a number', () => {
		uninstall('music');
		try {
			expect(formatValue('midi', 72).text).toBe('72');
		} finally {
			install(musicCore);
		}
	});
});

describe('music views', () => {
	const peaks = { peaks: Array.from({ length: 32 }, (_, i) => i % 5) };
	const viewOf = (value: unknown, key?: string, view?: string) => {
		const [first] = viewsOf(value, {
			key,
			parent: undefined,
			fieldOptions: { view }
		});
		return first.kind === 'plugin' ? first.view.name : undefined;
	};
	it('draw peaks, and a playlist where the options ask for one', () => {
		expect(viewOf(peaks.peaks, 'peaks')).toBe('peaks');
		expect(viewOf(peaks.peaks, 'peaks', 'table')).toBeUndefined();
		const tracks = [{ file: 'a.mp3' }, { file: 'b.mp3' }];
		expect(viewOf(tracks, undefined, 'playlist')).toBe('playlist');
		expect(parseAui('{ "$": { "view": "playlist" } }').errors).toEqual([]);
	});
	it('are a plugin: without it, no view draws them and no option names one', () => {
		uninstall('music');
		try {
			expect(viewOf(peaks.peaks, 'peaks')).toBeUndefined();
			expect(parseAui('{ "$": { "view": "playlist" } }').errors).toHaveLength(
				1
			);
		} finally {
			install(musicCore);
		}
	});
});

describe('a folder of songs', () => {
	it('make a playlist of the songs right in a folder, with their lyrics, from two songs on', () => {
		const music = [
			'album/01 Intro.mp3',
			'album/01 Intro.lrc',
			'album/02 Song.flac',
			'album/cover.jpg',
			'album/bonus/03 Extra.mp3',
			'single/Only.mp3',
			'loose.wav',
			'other.mp3'
		].map((path) => ({ path }));
		const paths = (dir: string) =>
			togetherIn(music, dir).flatMap((g) => g.files.map((f) => f.path));
		expect(paths('album')).toEqual([
			'album/01 Intro.mp3',
			'album/02 Song.flac',
			'album/01 Intro.lrc'
		]);
		expect(paths('single')).toEqual([]);
		expect(paths('')).toEqual(['loose.wav', 'other.mp3']);
	});
});

describe('audioOf', () => {
	it('data URIs and base64 that opens like an audio file', () => {
		expect(audioOf('data:audio/mpeg;base64,SUQzBAAAAA')).toMatchObject({
			format: 'MP3',
			inline: true
		});
		const wav = file('RIFF\x24\x08\0\0WAVEfmt ');
		expect(audioOf(wav)).toMatchObject({
			format: 'WAV',
			src: `data:audio/wav;base64,${wav}`
		});
		expect(audioOf(file('OggS'))?.format).toBe('OGG');
		expect(audioOf(file('ID3\x04'))?.format).toBe('MP3');
		expect(audioOf(file('hello world'))).toBeUndefined();
	});
	it('a WAV is not a WebP, though both are RIFF', () => {
		expect(imageOf(file('RIFF\x24\x08\0\0WAVEfmt '))).toBeUndefined();
		expect(imageOf(file('RIFF\x24\x08\0\0WEBPVP8 '))?.format).toBe('WEBP');
	});
	it('links by extension, key, track context or sibling type', () => {
		const words = (k: string) => keyWords(k);
		expect(audioOf('https://x.test/a.mp3?sig=1')?.format).toBe('MP3');
		expect(audioOf('https://x.test/clip/9', words('audioUrl'))).toBeDefined();
		expect(
			audioOf('https://p.scdn.co/mp3-preview/ab', words('preview_url'), {
				name: 'Song',
				artists: []
			})
		).toBeDefined();
		expect(
			audioOf('https://x.test/preview/9', words('preview'), { title: 'Page' })
		).toBeUndefined();
		expect(
			audioOf('https://x.test/f/9', words('url'), { type: 'audio/ogg' })
		).toBeDefined();
		expect(audioOf('https://x.test/page')).toBeUndefined();
	});
	it('a path to a file beside the data, as a dataset lists its clips; never one leaving the folder', () => {
		expect(audioOf('clips/common_voice_cs_123.mp3')).toEqual({
			src: 'clips/common_voice_cs_123.mp3',
			format: 'MP3',
			inline: false,
			local: true
		});
		expect(audioOf('./take 2.wav', ['path'])?.src).toBe('take 2.wav');
		for (const away of ['../a.mp3', '/srv/a.mp3', 'C:\\a.mp3', 'file:///a.mp3'])
			expect(audioOf(away)).toBeUndefined();
		expect(audioOf('notes.txt')).toBeUndefined();
	});
	it('text that ends in a file name, an extension alone or a dotted name is no sound', () => {
		for (const text of [
			'join a file of the same name: song.lrc to song.mp3',
			'.mp3',
			'.mp3, .wav, .weba',
			'claude.opus'
		])
			expect(audioOf(text), text).toBeUndefined();
		expect(audioOf('clips/a.opus')).toBeDefined();
		expect(audioOf('a.opus', ['sound'])).toBeDefined();
	});
	it('an image path beside the data reads as a local image', () => {
		expect(formatValue('logo', 'img/logo.png')).toMatchObject({
			kind: 'image',
			local: 'img/logo.png'
		});
		expect(formatValue('logo', '../logo.png').kind).not.toBe('image');
	});
	it('a pattern of names, as a manifest lists the files it opens, is no file to play or show', () => {
		for (const pattern of ['*.mp3', 'clips/*.wav', '**/*.ogg'])
			expect(audioOf(pattern), pattern).toBeUndefined();
		expect(formatValue('filenamePattern', '*.jpg').kind).not.toBe('image');
	});
	it('formats as audio, with format and size', () => {
		const f = formatValue('audioContent', file('ID3\x04'));
		expect(f.kind).toBe('audio');
		expect(f.text).toBe('MP3 · 400 B');
	});
});

describe('peaksOf', () => {
	it('BBC audiowaveform, channels merged', () => {
		const p = peaksOf({
			version: 2,
			channels: 2,
			sample_rate: 44100,
			samples_per_pixel: 441,
			bits: 8,
			length: 2,
			data: [-64, 64, -128, 32, -10, 10, -20, 127]
		});
		expect(p?.min).toEqual([-1, -20 / 128]);
		expect(p?.max).toEqual([0.5, 127 / 128]);
		expect(p?.duration).toBeCloseTo(0.02);
	});
	it('a peaks list under a peaks key only', () => {
		const levels = Array.from({ length: 20 }, (_, i) => i);
		expect(peaksOf(levels, 'peaks')?.max.at(-1)).toBe(1);
		expect(peaksOf(levels, 'scores')).toBeUndefined();
	});
});

describe('notesOf', () => {
	const scale = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
	it('note names and MIDI numbers', () => {
		expect(midiOf('C4')).toBe(60);
		expect(midiOf('f#3')).toBe(54);
		expect(midiOf('Eb5')).toBe(75);
		expect(midiOf(200)).toBeUndefined();
	});
	it('a list of events', () => {
		const n = notesOf(
			scale.map((note, i) => ({
				time: i / 2,
				duration: 0.5,
				note
			}))
		);
		expect(n?.notes.map((x) => x.midi)).toEqual([
			60, 62, 64, 65, 67, 69, 71, 72
		]);
		expect(n?.tracks).toEqual(['']);
	});
	it('Tone.js MIDI JSON, a track per instrument', () => {
		const notes = (base: number) =>
			Array.from({ length: 4 }, (_, i) => ({
				midi: base + i,
				time: i,
				duration: 1,
				velocity: 0.8
			}));
		const n = notesOf({
			header: { bpm: 120 },
			tracks: [
				{ name: 'Bass', notes: notes(36) },
				{ name: '', notes: notes(60) },
				{ name: 'Empty', notes: [] }
			]
		});
		expect(n?.tracks).toEqual(['Bass', 'Track 2']);
		expect(n?.notes).toHaveLength(8);
	});
	it('too few, or not notes at all', () => {
		expect(
			notesOf(
				scale.slice(0, 3).map((note, i) => ({
					time: i,
					d: 1,
					note
				}))
			)
		).toBeUndefined();
		expect(
			notesOf(
				Array.from({ length: 10 }, (_, i) => ({
					time: i,
					duration: 1,
					value: 'high'
				}))
			)
		).toBeUndefined();
	});
});

describe('webSongTitle', () => {
	it('names a song by its file, decoded and without its extension', () => {
		expect(
			webSongTitle('https://m.example.invalid/songs/Night%20Drive.mp3')
		).toBe('Night Drive');
		expect(webSongTitle('https://m.example.invalid/a.b.flac?x=1')).toBe('a.b');
	});

	it('keeps a name with a stray percent sign as written', () => {
		expect(webSongTitle('https://m.example.invalid/100%.mp3')).toBe('100%');
	});

	it('names a song with no file name by its host', () => {
		expect(webSongTitle('https://m.example.invalid/')).toBe(
			'm.example.invalid'
		);
	});
});
