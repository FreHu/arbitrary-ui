import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install';
import { pickerTypes } from '@arbitrary-ui/core/infer/file-names';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { acceptedFiles } from '@arbitrary-ui/core/plugins';
import manifestText from '../static/manifest.webmanifest?raw';

/** Matches the kinds of file the system's own viewers and players open better: a PDF shows in the browser's own viewer here too. */
const VISUAL = /^(image\/|video\/|application\/pdf$)/;
/** Lists sound extensions that mostly hold video, so they stay with the system's players. */
const MOSTLY_VIDEO = ['.webm', '.mpeg'];

type Manifest = {
	screenshots: {
		src: string;
		sizes: string;
		type: string;
		form_factor: string;
		label: string;
	}[];
	file_handlers: { action: string; accept: Record<string, string[]> }[];
};

const manifest = JSON.parse(manifestText) as Manifest;
const claimed = manifest.file_handlers.flatMap((h) =>
	Object.values(h.accept).flat()
);

describe('the kinds of file the installed app offers to open from the system', () => {
	it('are each one the app opens, at the page that takes the launch', () => {
		expect(claimed.filter((ext) => !isDataFile(`file${ext}`))).toEqual([]);
		expect(new Set(manifest.file_handlers.map((h) => h.action))).toEqual(
			new Set(['/app'])
		);
	});

	it('include every kind of file the app opens, but images, video and PDFs', () => {
		const opened = [
			...Object.entries(pickerTypes()),
			...Object.entries(acceptedFiles())
		]
			.filter(([mime]) => !VISUAL.test(mime))
			.flatMap(([, extensions]) => extensions)
			.filter((ext) => !MOSTLY_VIDEO.includes(ext));
		expect(opened.filter((ext) => !claimed.includes(ext))).toEqual([]);
	});

	it('name each plugin’s kind by the MIME type the file picker does', () => {
		const types = manifest.file_handlers.flatMap((h) =>
			Object.entries(h.accept)
		);
		const apart = Object.entries(acceptedFiles())
			// A handler lists single types, so a plugin's `audio/*` has no one to match.
			.filter(([mime]) => !mime.endsWith('/*'))
			.flatMap(([mime, extensions]) =>
				extensions.filter((ext) =>
					types.some(([t, claimed]) => t !== mime && claimed.includes(ext))
				)
			);
		expect(apart).toEqual([]);
	});

	it('leave images, video and PDFs to the system’s own viewers and players', () => {
		const types = manifest.file_handlers.flatMap((h) => Object.keys(h.accept));
		expect(types.filter((t) => VISUAL.test(t))).toEqual([]);
		for (const ext of MOSTLY_VIDEO) expect(claimed).not.toContain(ext);
	});
});

describe('the pictures the install dialog shows', () => {
	const { screenshots } = manifest;
	const held = Object.keys(import.meta.glob('../static/phone/*'));

	it('are files under phone/, which isn’t kept for offline use, each with its words', () => {
		for (const s of screenshots) {
			expect(s.src).toMatch(/^\/phone\//);
			expect(held).toContain(`../static${s.src}`);
			expect(s.type).toBe('image/jpeg');
			expect(s.label).toBeTruthy();
		}
	});

	// Chrome's rules: https://web.dev/articles/web-apps/richer-install-ui
	it('are upright, of one shape and of a size Chrome takes', () => {
		expect(screenshots.map((s) => s.form_factor)).toEqual(
			screenshots.map(() => 'narrow')
		);
		expect(new Set(screenshots.map((s) => s.sizes)).size).toBe(1);
		const [width, height] = screenshots[0].sizes.split('x').map(Number);
		expect(width).toBeGreaterThanOrEqual(320);
		expect(height).toBeGreaterThan(width);
		expect(height).toBeLessThanOrEqual(Math.min(3840, width * 2.3));
	});
});
