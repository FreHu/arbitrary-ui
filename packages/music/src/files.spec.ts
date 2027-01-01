import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { isDataFile, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { musicCore } from './core';
import { audioOf } from './infer/sounds';
import { formatValue } from '@arbitrary-ui/core/infer/values';

install(musicCore);
afterAll(() => uninstall('music'));

describe('sound and lyrics files', () => {
	it('a sound file opens like data, its options named after it', () => {
		expect(isDataFile('intro.mp3')).toBe(true);
		expect(isDataFile('take-2.WAV')).toBe(true);
		expect(sidecarNames('intro.mp3').aui).toBe('intro.aui.json');
	});
	describe('an MP3', () => {
		// An ID3v2.3 tag holding its title, then a second of 128 kbps mono MPEG-1 layer III at 44.1 kHz.
		const title = [...'Intro'].map((c) => c.charCodeAt(0));
		const frame = [0x54, 0x49, 0x54, 0x32, 0, 0, 0, 6, 0, 0, 0, ...title];
		const bytes = new Uint8Array(10 + frame.length + 16000);
		bytes.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frame.length]);
		bytes.set(frame, 10);
		bytes.set([0xff, 0xfb, 0x90, 0xc4], 10 + frame.length);
		const file = new File([bytes], 'intro.mp3');
		let read: Awaited<ReturnType<typeof readFile>>;
		beforeAll(async () => {
			read = await readFile(file);
		});

		it('reads as a document naming it, with its tags: the sound is read back from the file', () => {
			const doc = parseResponse(read.decoded.text).value as Record<
				string,
				string
			>;
			expect(doc).toMatchObject({ sound: 'intro.mp3', title: 'Intro' });
			expect(read.value).toEqual(doc);
			expect(audioOf(doc.sound)).toMatchObject({ local: true, format: 'MP3' });
			expect(read.file).toBe(file);
			expect(read.bytes).toHaveLength(0);
		});
		it("takes the length, rate and channels its tags don't give from its frames", () => {
			expect(read.value).toEqual({
				sound: 'intro.mp3',
				title: 'Intro',
				duration: 1,
				sampleRate: 44100,
				channels: 1
			});
		});
	});
	it("a song's duration beside its sound reads as seconds; without a sound, its unit stays unclear", () => {
		const opts = { locale: 'en-US', timeZone: 'UTC' };
		const song = { sound: 'tone.mp3', duration: 180 };
		expect(formatValue('duration', 180, song, opts).text).toBe('3 min');
		expect(
			formatValue('duration', 180, { task: 'build', duration: 180 }, opts)
		).toMatchObject({ text: '180', unclear: expect.any(String) });
	});
	it("a song's length of 3:45 beside its sound is minutes and seconds; a flight's 2:15 stays as written", () => {
		const opts = { locale: 'en-US', timeZone: 'UTC' };
		const song = { sound: 'tone.mp3', length: '3:45' };
		expect(formatValue('length', '3:45', song, opts)).toMatchObject({
			text: '3.8 min',
			title: '3:45'
		});
		expect(
			formatValue(
				'duration',
				'2:15',
				{ flight: 'OK 123', duration: '2:15' },
				opts
			)
		).toMatchObject({ text: '2:15', unclear: expect.any(String) });
	});
	it("a song's .lrc becomes its lyrics; alone, or with no song of its name, it stays itself", () => {
		const lrc = { name: 'Intro.lrc', text: '[00:01.00]One\n[00:02.00]Two' };
		const song = {
			name: 'Intro.mp3',
			text: '{ "sound": "Intro.mp3", "lyrics": "in the tags" }'
		};
		expect(parseJson(combineFiles([lrc, song]).text)).toEqual({
			sound: 'Intro.mp3',
			lyrics: lrc.text
		});
		expect(combineFiles([lrc]).text).toBe(lrc.text);
		const other = { ...song, name: 'Outro.mp3' };
		expect(
			Object.keys(parseJson(combineFiles([lrc, other]).text) as object)
		).toEqual(['Intro', 'Outro']);
	});
	it('songs become a playlist in the order their names give, each with its .lrc', () => {
		const song = (name: string) => ({
			name,
			text: `{ "sound": ${JSON.stringify(name)} }`
		});
		const c = combineFiles([
			song('10 Outro.flac'),
			song('2 Middle.mp3'),
			{ name: '2 Middle.lrc', text: '[00:01.00]One\n[00:02.00]Two' },
			song('1 Intro.mp3')
		]);
		expect(parseJson(c.text)).toEqual([
			{ sound: '1 Intro.mp3' },
			{ sound: '2 Middle.mp3', lyrics: '[00:01.00]One\n[00:02.00]Two' },
			{ sound: '10 Outro.flac' }
		]);
		expect(JSON.parse(c.auiText!)).toEqual({ $: { view: 'playlist' } });
	});
});

describe('the files a music block is drawn from', () => {
	it('are its songs, lyrics and visualizer, not its other lines', () => {
		expect(
			musicCore.fenceFiles.music(
				'04. Pyramid of Health.flac\n  live/song.lrc \nshader.frag\nnotes.csv\nPlay song.mp3.\n'
			)
		).toEqual(['04. Pyramid of Health.flac', 'live/song.lrc', 'shader.frag']);
	});
});
