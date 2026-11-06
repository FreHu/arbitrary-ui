import { describe, expect, it } from 'vitest';
import { fileTree, holds, searchFiles, songFiles } from './tree';

const files = [
	'orders.json',
	'exports/2026/march.json',
	'exports/customers.json',
	'config/app.yaml',
	'exports/2026/april.json'
].map((path) => ({ path }));

describe('a folder’s files', () => {
	it('nest by subfolder: subfolders first, each by name', () => {
		const root = fileTree(files);
		expect(root.dirs.map((d) => d.path)).toEqual(['config', 'exports']);
		expect(root.files.map((f) => f.path)).toEqual(['orders.json']);
		const exports = root.dirs[1];
		expect(exports.dirs.map((d) => [d.name, d.path])).toEqual([
			['2026', 'exports/2026']
		]);
		expect(exports.dirs[0].files.map((f) => f.path)).toEqual([
			'exports/2026/april.json',
			'exports/2026/march.json'
		]);
	});
	it('a subfolder holds what sits under it, at any depth', () => {
		expect(holds('exports', 'exports/2026/march.json')).toBe(true);
		expect(holds('exports', 'exports-old/a.json')).toBe(false);
		expect(holds('', 'orders.json')).toBe(true);
		expect(holds('exports', undefined)).toBe(false);
	});
	it('are found by every word of a search, in the whole path', () => {
		expect(searchFiles(files, 'EXP 2026 mar').map((f) => f.path)).toEqual([
			'exports/2026/march.json'
		]);
		expect(searchFiles(files, '  ')).toHaveLength(5);
	});
	it('make a playlist of the songs right in a folder, with their lyrics, from two songs on', () => {
		const music = [
			'album/01 Intro.mp3',
			'album/01 Intro.lrc',
			'album/02 Song.flac',
			'album/cover.jpg',
			'album/bonus/03 Extra.mp3',
			'single/Only.mp3',
			'loose.wav',
			'other.mp3'
		].map((path) => ({ path }));
		const paths = (dir: string) => songFiles(music, dir).map((f) => f.path);
		expect(paths('album')).toEqual([
			'album/01 Intro.mp3',
			'album/02 Song.flac',
			'album/01 Intro.lrc'
		]);
		expect(paths('single')).toEqual([]);
		expect(paths('')).toEqual(['loose.wav', 'other.mp3']);
	});
});
