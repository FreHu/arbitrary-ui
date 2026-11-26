import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import {
	showWithFiles,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import { video } from '../viewer';
import { videoDocument } from '../infer/video';
import { matroskaWithLines } from '../infer/video-testing';
import { t } from '../i18n/index';

withPlugin(video);

/**
 * Records a short WebM with the browser itself (VP8 or VP9): Playwright's Chromium decodes those, not
 * H.264, HEVC or AAC.
 */
async function recorded(ms = 600): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = 320;
	canvas.height = 180;
	const g = canvas.getContext('2d')!;
	const stream = canvas.captureStream(30);
	const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
	const chunks: Blob[] = [];
	recorder.ondataavailable = (e) => chunks.push(e.data);
	const done = new Promise((r) => (recorder.onstop = r));
	recorder.start();
	const until = performance.now() + ms;
	while (performance.now() < until) {
		g.fillStyle = `hsl(${performance.now() % 360} 60% 50%)`;
		g.fillRect(0, 0, 320, 180);
		await new Promise(requestAnimationFrame);
	}
	recorder.stop();
	await done;
	return new Blob(chunks, { type: 'video/webm' });
}

const show = showWithFiles;

const player = () => document.querySelector('video');
const note = () =>
	document.querySelector('.au-video .note')?.textContent?.trim();

describe('an opened video file', () => {
	it('plays from the file, across the pane above its details', async () => {
		const blob = await recorded();
		const doc = videoDocument(
			'clip.webm',
			new Uint8Array(await blob.arrayBuffer())
		);
		expect(doc).toMatchObject({
			format: 'WebM',
			width: 320,
			height: 180
		});
		await show(doc, { 'clip.webm': blob });
		await expect.poll(() => player()?.readyState ?? 0).toBeGreaterThan(0);
		expect(player()!.videoWidth).toBe(320);
		const details = document.querySelector('.au-field[data-key="format"]')!;
		expect(player()!.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			details.getBoundingClientRect().top
		);
		expect(player()!.getBoundingClientRect().width).toBeGreaterThan(320);
		expect(note()).toBeUndefined();
	});

	it('says why when the browser can’t decode its picture', async () => {
		await show(
			{
				video: 'old.mkv',
				format: 'Matroska',
				videoCodec: 'MPEG-2'
			},
			{ 'old.mkv': new Blob([new Uint8Array(4096)]) }
		);
		await expect
			.poll(note)
			.toBe(t('video.player.cantPlayPicture', { codec: 'MPEG-2' }));
	});

	// Some browsers decode Dolby sound through Windows, which only playing it tells.
	it('says nothing of Dolby sound before it plays', async () => {
		const blob = await recorded(200);
		await show(
			{
				video: 'film.mkv',
				videoCodec: 'VP8',
				audioCodec: 'AC-3'
			},
			{ 'film.mkv': blob }
		);
		await expect.poll(() => player()?.readyState ?? 0).toBeGreaterThan(0);
		expect(note()).toBeUndefined();
	});

	it('says so when the folder doesn’t have it', async () => {
		await show({ video: 'gone.mp4' }, {});
		await expect.poll(note).toBe(t('video.player.unreadable'));
	});
});

describe('a video named in a table', () => {
	it('stays its path in the cell, read from no file', async () => {
		let reads = 0;
		await page.viewport(1200, 900);
		await render(Preview, {
			value: [
				{ episode: 1, file: 'S01E01.mkv' },
				{ episode: 2, file: 'S01E02.mkv' }
			],
			localFile: () => {
				reads++;
				return Promise.resolve(undefined);
			}
		});
		await expect.element(page.getByText('S01E02.mkv')).toBeVisible();
		expect(player()).toBeNull();
		expect(reads).toBe(0);
	});
});

describe('the subtitles inside a video file', () => {
	const file = () =>
		new Blob([
			// Copied into a buffer of its own, which a Blob takes.
			new Uint8Array(
				matroskaWithLines({
					tracks: [
						{
							type: 'subtitle',
							codec: 'S_TEXT/UTF8',
							number: 2,
							language: 'en',
							name: 'Signs',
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
							codec: 'S_TEXT/UTF8',
							number: 4,
							language: 'cze'
						},
						{
							type: 'subtitle',
							codec: 'S_TEXT/UTF8',
							number: 5,
							language: 'und'
						}
					],
					lines: [
						{
							track: 2,
							ms: 500,
							text: 'HOTEL',
							duration: 1000
						},
						{
							track: 3,
							ms: 1000,
							text: 'Dobrý večer.',
							duration: 1500
						},
						{
							track: 4,
							ms: 2000,
							text: '<i>Kde je?</i>',
							duration: 1000
						}
					]
				})
			)
		]);
	const tracks = () => [...(player()?.textTracks ?? [])];

	it('are the player’s subtitle tracks by name or language, a forced one shown and read at once', async () => {
		await show({ video: 'episode.mkv' }, { 'episode.mkv': file() });
		await expect.poll(() => tracks().length).toBe(4);
		expect(tracks().map((x) => [x.label, x.language, x.mode])).toEqual([
			['Signs', 'en', 'showing'],
			// Two named Czech: numbered.
			[
				t('video.player.subtitleTrackNumbered', { name: 'Czech', n: 1 }),
				'cs',
				'disabled'
			],
			[
				t('video.player.subtitleTrackNumbered', { name: 'Czech', n: 2 }),
				'cze',
				'disabled'
			],
			[t('video.player.subtitleTrack', { n: 4 }), '', 'disabled']
		]);
		await expect.poll(() => tracks()[0].cues?.length).toBe(1);
		expect(tracks()[0].cues![0]).toMatchObject({
			startTime: 0.5,
			endTime: 1.5,
			text: 'HOTEL'
		});
	});

	it('read a track from the file when the reader picks it', async () => {
		await show({ video: 'episode.mkv' }, { 'episode.mkv': file() });
		await expect.poll(() => tracks().length).toBe(4);
		expect(tracks()[2].cues?.length ?? 0).toBe(0);
		tracks()[2].mode = 'showing';
		await expect.poll(() => tracks()[2].cues?.length).toBe(1);
		expect(tracks()[2].cues![0]).toMatchObject({
			startTime: 2,
			endTime: 3,
			text: '<i>Kde je?</i>'
		});
	});
});
