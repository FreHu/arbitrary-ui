// The host compares every file its preview opens: the files it reads by itself and the plugins' alike.
import './install-core';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { describe, expect, it } from 'vitest';
import { pickedToCompare } from './compared-files';

describe('files the host compares', () => {
	it('count markdown and the plugins’ files beside the data formats', () => {
		for (const name of ['orders.json', 'notes.md', 'song.mp3', 'photo.png'])
			expect(isDataFile(name), name).toBe(true);
	});

	it('take every file picked that the preview opens, and name those it can’t', () => {
		const picked = [
			'token.txt',
			'query.sql',
			'orders.json',
			'orders.css',
			'orders.schema.json',
			'orders.aui.json',
			'archive.zip'
		];
		const { compared, leftOut } = pickedToCompare(picked);
		expect(picked.filter((_, i) => compared[i])).toEqual([
			'token.txt',
			'query.sql',
			'orders.json',
			'orders.aui.json'
		]);
		expect(leftOut).toEqual(['archive.zip']);
	});

	it('leave out an aui file and what the preview can’t open', () => {
		for (const name of ['orders.aui.json', 'orders.css', 'archive.zip'])
			expect(isDataFile(name), name).toBe(false);
	});
});
