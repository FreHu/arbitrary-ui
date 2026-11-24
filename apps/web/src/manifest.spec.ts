import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install';
import { pickerTypes } from '@arbitrary-ui/core/infer/file-names';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import manifestText from '../static/manifest.webmanifest?raw';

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

	it('include every kind of data the app reads by itself', () => {
		const read = Object.values(pickerTypes()).flat();
		expect(read.filter((ext) => !claimed.includes(ext))).toEqual([]);
	});

	it('leave pictures and video to the system’s own viewers and players', () => {
		const types = manifest.file_handlers.flatMap((h) => Object.keys(h.accept));
		expect(types.filter((t) => /^(image|video)\//.test(t))).toEqual([]);
		expect(claimed).not.toContain('.webm');
	});
});
