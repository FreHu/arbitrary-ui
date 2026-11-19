import { describe, expect, it } from 'vitest';
import { cueText, subtitleTracks } from './subtitles';
import { counting, matroskaWithLines, mp4WithLines } from './video-testing';

const text = (s: string) => new TextEncoder().encode(s);

describe('a subtitle line as cue text', () => {
	it('keeps SRT’s italics, bold and underline, drops its fonts and positions', () => {
		expect(
			cueText(
				'SRT',
				text(
					'{\\an8}<i>Where</i> <font color="#ff0">is</font> <B>it</B>?\r\nNo.'
				)
			)
		).toBe('<i>Where</i> is <b>it</b>?\nNo.');
	});

	it('escapes what WebVTT would read as markup', () => {
		expect(cueText('SRT', text('Tom & Jerry <3'))).toBe(
			'Tom &amp; Jerry &lt;3'
		);
	});

	it('takes an ASS event’s text, its line breaks and italics', () => {
		expect(
			cueText(
				'ASS',
				text('0,0,Default,,0,0,0,,{\\i1}Hello{\\i0},\\Nworld{\\pos(10,20)}')
			)
		).toBe('<i>Hello</i>,\nworld');
	});
});

const night = [
	{
		type: 'subtitle',
		codec: 'S_TEXT/UTF8',
		number: 2,
		language: 'en',
		name: 'English (forced)',
		forced: true
	},
	{
		type: 'subtitle',
		codec: 'S_TEXT/UTF8',
		number: 3,
		language: 'cs'
	},
	{
		type: 'subtitle',
		codec: 'S_TEXT/ASS',
		number: 4,
		language: 'de'
	},
	{
		type: 'subtitle',
		codec: 'S_HDMV/PGS',
		number: 5,
		language: 'fr'
	}
] as const;

const lines = [
	{
		track: 3,
		ms: 1000,
		text: 'Dobrý večer.',
		duration: 1500
	},
	{
		track: 2,
		ms: 2000,
		text: 'Buenas noches.',
		duration: 1000,
		group: true
	},
	{
		track: 3,
		ms: 4000,
		text: '<i>Kde je?</i>',
		group: true,
		duration: 2000
	},
	{
		track: 4,
		ms: 5000,
		text: '0,0,Default,,0,0,0,,Guten\\NAbend'
	},
	{
		track: 3,
		ms: 9000,
		text: 'Konec.'
	}
];

async function tracksOf(file: Uint8Array) {
	const { read, counted } = counting(file);
	return { tracks: await subtitleTracks(read, file.length), counted };
}

describe('a Matroska file’s subtitles', () => {
	it('are its text tracks, a forced one marked; picture subtitles aren’t among them', async () => {
		const { tracks } = await tracksOf(
			matroskaWithLines({ tracks: [...night], lines })
		);
		expect(
			tracks.map(({ language, name, forced }) => ({
				language,
				name,
				forced
			}))
		).toEqual([
			{
				language: 'en',
				name: 'English (forced)',
				forced: true
			},
			{
				language: 'cs',
				name: undefined,
				forced: false
			},
			{
				language: 'de',
				name: undefined,
				forced: false
			}
		]);
	});

	it('are read where its index points, not the pictures between them', async () => {
		const file = matroskaWithLines({ tracks: [...night], lines });
		const { tracks, counted } = await tracksOf(file);
		counted.bytes = 0;
		expect(await tracks[1].cues()).toEqual([
			{
				start: 1,
				end: 2.5,
				text: 'Dobrý večer.'
			},
			{
				start: 4,
				end: 6,
				text: '<i>Kde je?</i>'
			},
			// No duration: until the next line or 10 s.
			{
				start: 9,
				end: 19,
				text: 'Konec.'
			}
		]);
		expect(counted.bytes).toBeLessThan(file.length / 10);
		expect(await tracks[2].cues()).toEqual([
			{
				start: 5,
				end: 15,
				text: 'Guten\nAbend'
			}
		]);
	});

	it('are found in their clusters when the index names only those', async () => {
		const { tracks } = await tracksOf(
			matroskaWithLines({
				tracks: [...night],
				lines,
				index: 'cluster'
			})
		);
		expect(
			(await tracks[0].cues()).map((c) => [c.start, c.end, c.text])
		).toEqual([[2, 3, 'Buenas noches.']]);
	});

	it('are found by reading the whole file once when its index leaves them out', async () => {
		const file = matroskaWithLines({
			tracks: [...night],
			lines,
			index: 'none'
		});
		const { tracks, counted } = await tracksOf(file);
		const shares: number[] = [];
		const cs = await tracks[1].cues((s) => shares.push(s));
		expect(cs.map((c) => c.text)).toEqual([
			'Dobrý večer.',
			'<i>Kde je?</i>',
			'Konec.'
		]);
		// Without its index's durations, a simple block's line lasts until the next.
		expect(cs[0]).toEqual({
			start: 1,
			end: 4,
			text: 'Dobrý večer.'
		});
		expect(shares.at(-1)).toBe(1);
		const read = counted.bytes;
		// Another track from the same read.
		expect((await tracks[0].cues()).map((c) => c.text)).toEqual([
			'Buenas noches.'
		]);
		expect(counted.bytes).toBe(read);
	});
});

describe('an MP4 file’s timed text', () => {
	const mp4Lines = [
		{
			start: 1500,
			end: 3000,
			text: 'Who are you?'
		},
		{
			start: 4000,
			end: 5250,
			text: 'Fish & chips'
		}
	];

	it('is read sample by sample, gaps left out', async () => {
		const { tracks } = await tracksOf(mp4WithLines({ lines: mp4Lines }));
		expect(tracks).toHaveLength(1);
		expect(tracks[0]).toMatchObject({ language: 'eng', forced: false });
		expect(await tracks[0].cues()).toEqual([
			{
				start: 1.5,
				end: 3,
				text: 'Who are you?'
			},
			{
				start: 4,
				end: 5.25,
				text: 'Fish &amp; chips'
			}
		]);
	});

	it('is found when its moov box follows the samples', async () => {
		const { tracks } = await tracksOf(
			mp4WithLines({ lines: mp4Lines, moovAtEnd: true })
		);
		expect((await tracks[0].cues()).map((c) => c.text)).toEqual([
			'Who are you?',
			'Fish &amp; chips'
		]);
	});
});
