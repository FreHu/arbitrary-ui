import { describe, expect, it } from 'vitest';
import { isVideo } from './video-format';
import { undecodedPicture, videoDocument } from './video';
import { matroska, mp4 } from './video-testing';

/** Cuts a file down to its ends as a host reads a large one: `head` bytes of its start, `tail` of its end. */
const ends = (b: Uint8Array, head: number, tail: number) =>
	[
		b.subarray(0, head),
		{ tail: b.subarray(b.length - tail), size: b.length }
	] as const;

const episode = () =>
	matroska({
		duration: 3669.525,
		tracks: [
			{
				type: 'video',
				codec: 'V_MPEGH/ISO/HEVC',
				width: 1920,
				height: 960
			},
			{
				type: 'audio',
				codec: 'A_AAC',
				channels: 6
			},
			{
				type: 'subtitle',
				codec: 'S_TEXT/UTF8',
				language: 'eng'
			},
			{
				type: 'subtitle',
				codec: 'S_TEXT/UTF8',
				language: 'cze',
				name: 'SDH'
			}
		]
	});

describe('a Matroska file', () => {
	it('says its length, size, codecs and subtitle tracks', () => {
		expect(videoDocument('S02E05.mkv', episode())).toEqual({
			video: 'S02E05.mkv',
			format: 'Matroska',
			fileSize: episode().length,
			duration: 3669.525,
			width: 1920,
			height: 960,
			videoCodec: 'HEVC',
			audioCodec: 'AAC',
			channels: 6,
			subtitles: [
				{ language: 'eng', codec: 'SRT' },
				{
					language: 'cze',
					name: 'SDH',
					codec: 'SRT'
				}
			]
		});
	});

	it('lists every sound track when there are several, English where none is named', () => {
		const doc = videoDocument(
			'film.mkv',
			matroska({
				tracks: [
					{
						type: 'video',
						codec: 'V_MPEG4/ISO/AVC',
						width: 1280,
						height: 720
					},
					{
						type: 'audio',
						codec: 'A_AC3',
						channels: 6
					},
					{
						type: 'audio',
						codec: 'A_OPUS',
						channels: 2,
						language: 'und',
						name: 'Commentary'
					}
				]
			})
		);
		expect(doc.audioTracks).toEqual([
			{
				language: 'eng',
				codec: 'AC-3',
				channels: 6
			},
			{
				name: 'Commentary',
				codec: 'Opus',
				channels: 2
			}
		]);
		expect(undecodedPicture(doc)).toBeUndefined();
	});

	it('is read when its Segment has no size, as a recording writes it', () => {
		const doc = videoDocument(
			'call.webm',
			matroska({
				docType: 'webm',
				unknownSize: true,
				tracks: [
					{
						type: 'video',
						codec: 'V_VP9',
						width: 640,
						height: 480
					}
				]
			})
		);
		expect(doc).toMatchObject({
			format: 'WebM',
			videoCodec: 'VP9',
			width: 640
		});
	});

	it('stands as far as it was read when cut short', () => {
		const whole = episode();
		const doc = videoDocument('cut.mkv', whole.subarray(0, whole.length - 200));
		expect(doc).toMatchObject({ format: 'Matroska', videoCodec: 'HEVC' });
	});

	it('is a video with a picture track, a song without one', () => {
		expect(isVideo(episode())).toBe(true);
		expect(
			isVideo(
				matroska({
					docType: 'webm',
					tracks: [{ type: 'audio', codec: 'A_OPUS' }]
				})
			)
		).toBe(false);
	});
});

describe('an MP4 file', () => {
	const tracks = [
		{
			handler: 'vide',
			entry: 'avc1',
			width: 1920,
			height: 1080
		},
		{
			handler: 'soun',
			entry: 'mp4a',
			channels: 2,
			language: 'eng'
		},
		{
			handler: 'sbtl',
			entry: 'tx3g',
			language: 'ces'
		}
	] as const;

	it('says its length, size and codecs from its moov box', () => {
		const file = mp4({ duration: 95, tracks: [...tracks] });
		expect(videoDocument('clip.mp4', file)).toEqual({
			video: 'clip.mp4',
			format: 'MP4',
			fileSize: file.length,
			duration: 95,
			width: 1920,
			height: 1080,
			videoCodec: 'H.264',
			audioCodec: 'AAC',
			channels: 2,
			subtitles: [{ language: 'ces', codec: 'Timed text' }]
		});
	});

	it('finds its moov box at the end of a long file, past what was read of its start', () => {
		const file = mp4({
			duration: 95,
			tracks: [...tracks],
			moovAtEnd: true,
			mdat: 50_000
		});
		const doc = videoDocument('long.mov', ...ends(file, 1000, 2000));
		expect(doc).toMatchObject({
			videoCodec: 'H.264',
			duration: 95,
			fileSize: file.length
		});
	});

	it('is QuickTime by its brand; ProRes pictures and an audio-only brand are told apart', () => {
		const prores = mp4({
			brand: 'qt  ',
			tracks: [
				{
					handler: 'vide',
					entry: 'apcn',
					width: 3840,
					height: 2160
				}
			]
		});
		const doc = videoDocument('take.mov', prores);
		expect(doc).toMatchObject({ format: 'QuickTime', videoCodec: 'ProRes' });
		expect(undecodedPicture(doc)).toBe('ProRes');
		expect(isVideo(prores)).toBe(true);
		expect(isVideo(mp4({ brand: 'M4A ', tracks: [] }))).toBe(false);
	});
});

describe('a file that is neither', () => {
	it('opens as unknown, with its size', () => {
		expect(
			videoDocument('notes.mkv', new TextEncoder().encode('hello'))
		).toEqual({
			video: 'notes.mkv',
			format: 'unknown',
			fileSize: 5
		});
		expect(isVideo(new TextEncoder().encode('{"a": 1}'))).toBe(false);
	});
});
