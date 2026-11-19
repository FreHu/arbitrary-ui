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

withPlugin(video);

/**
 * A short WebM the browser records itself (VP8 or VP9): Playwright's Chromium decodes those, not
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
			.toBe(
				"The browser can't play this video: its picture is MPEG-2, which it doesn't decode"
			);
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
		await expect
			.poll(note)
			.toBe("Couldn't read this video from the opened folder");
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
