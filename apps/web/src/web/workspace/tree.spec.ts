import { describe, expect, it } from 'vitest';
import { fileTree, holds, searchFiles } from './tree';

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
	it('are found by words that leave out accents', () => {
		const named = [
			{ path: 'týmy/Žofie Nováková.json' },
			{ path: 'tymy/jan.json' }
		];
		expect(searchFiles(named, 'zofie TYMY').map((f) => f.path)).toEqual([
			'týmy/Žofie Nováková.json'
		]);
	});
});
