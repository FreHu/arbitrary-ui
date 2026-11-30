import { describe, expect, it } from 'vitest';
import { fenceLines, namedLyrics, songTitle } from './fence-lines';

describe('fenceLines', () => {
	it('sorts lines into songs in the folder, web songs, lyrics, a shader and skipped', () => {
		const url = 'https://a.example.invalid/x.mp3';
		const r = fenceLines(
			[
				' songs/a.wav ',
				'',
				url,
				'songs/a.lrc',
				'glow.frag',
				'second.glsl',
				'notes.txt',
				'C:\\Music\\a.mp3',
				'http://a.example.invalid/plain.mp3',
				'https://a.example.invalid/about.html'
			].join('\n')
		);
		expect(r.paths).toEqual(['songs/a.wav', url]);
		expect(r.web).toEqual([url]);
		expect(r.lrcs).toEqual(['songs/a.lrc']);
		expect(r.shaderPath).toBe('glow.frag');
		expect(r.skipped).toEqual([
			'notes.txt',
			'C:\\Music\\a.mp3',
			'http://a.example.invalid/plain.mp3',
			'https://a.example.invalid/about.html'
		]);
	});

	it('lists each site of the web songs once, with its port', () => {
		const r = fenceLines(
			[
				'https://a.example.invalid/1.mp3',
				'https://a.example.invalid/2.flac',
				'https://b.example.invalid:8080/3.ogg'
			].join('\n')
		);
		expect(r.hosts).toEqual(['a.example.invalid', 'b.example.invalid:8080']);
	});

	it('names nothing for an empty block', () => {
		expect(fenceLines('')).toMatchObject({
			paths: [],
			skipped: [],
			hosts: [],
			shaderPath: undefined
		});
	});
});

describe('namedLyrics', () => {
	const of = (...lines: string[]) => fenceLines(lines.join('\n'));

	it('pairs a song with the lyrics of the same name', () => {
		const f = of('a/one.mp3', 'b/two.mp3', 'a/one.lrc');
		expect(namedLyrics(f, 'a/one.mp3')).toBe('a/one.lrc');
		expect(namedLyrics(f, 'b/two.mp3')).toBeUndefined();
	});

	it('pairs the only lyrics with the only song, whatever their names', () => {
		expect(namedLyrics(of('a.mp3', 'lyrics/b.lrc'), 'a.mp3')).toBe(
			'lyrics/b.lrc'
		);
	});

	it('leaves several lyrics beside one song unpaired unless a name matches', () => {
		expect(
			namedLyrics(of('a.mp3', 'x.lrc', 'y.lrc'), 'a.mp3')
		).toBeUndefined();
	});
});

describe('songTitle', () => {
	it('prefers the tags, else names the song by its file without extension', () => {
		expect(songTitle('Morning', 'songs/01 Morning.wav')).toBe('Morning');
		expect(songTitle(undefined, 'songs/02 Afternoon.wav')).toBe('02 Afternoon');
		expect(songTitle(undefined, undefined)).toBeUndefined();
	});
});
