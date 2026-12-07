// The host compares every file its preview opens: the files it reads by itself and the plugins' alike.
import '@arbitrary-ui/shipped/install-core';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { describe, expect, it } from 'vitest';

describe('files the host compares', () => {
	it('count markdown and the plugins’ files beside the data formats', () => {
		for (const name of ['orders.json', 'notes.md', 'song.mp3', 'photo.png'])
			expect(isDataFile(name), name).toBe(true);
	});

	it('leave out an aui file and what the preview can’t open', () => {
		for (const name of ['orders.aui.json', 'orders.css', 'archive.zip'])
			expect(isDataFile(name), name).toBe(false);
	});
});
