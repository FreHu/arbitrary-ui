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

	it('leave images, video and PDFs to the system’s own viewers and players', () => {
		const types = manifest.file_handlers.flatMap((h) => Object.keys(h.accept));
		expect(types.filter((t) => VISUAL.test(t))).toEqual([]);
		for (const ext of MOSTLY_VIDEO) expect(claimed).not.toContain(ext);
	});
});
