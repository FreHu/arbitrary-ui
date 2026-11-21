import { describe, expect, it } from 'vitest';
import type { FolderFile } from './folder.ts';
import { fileRows, levelRows } from './listing.ts';

/** Builds files as a folder lists them; the rows read only their paths and names. */
const listed = (...paths: string[]) =>
	paths.map(
		(path) => ({ path, name: path.split('/').pop()! }) as unknown as FolderFile
	);

describe("a folder's files as rows", () => {
	const files = listed(
		'b.json',
		'exports/2026/March.CSV',
		'exports/a.yaml',
		'README'
	);

	it('lists every file at any depth by path, subfolders first, with its type and folder', () => {
		expect(fileRows({ files }).map((r) => [r.path, r.type, r.folder])).toEqual([
			['exports/2026/March.CSV', 'csv', 'exports/2026'],
			['exports/a.yaml', 'yaml', 'exports'],
			['b.json', 'json', ''],
			['README', '', '']
		]);
	});

	it("a subfolder's files, their paths from it", () => {
		expect(
			fileRows({ files }, new Map(), 'exports').map((r) => r.path)
		).toEqual(['2026/March.CSV', 'a.yaml']);
		expect(fileRows({ files }, new Map(), 'export')).toEqual([]);
	});

	it("one level: a folder's subfolders first, those whose files aren't listed too, then its files", () => {
		const rows = levelRows({
			files,
			dirs: ['empty', 'exports', 'exports/old']
		});
		expect(rows.map((r) => [r.path, r.type])).toEqual([
			['empty', 'folder'],
			['exports', 'folder'],
			['b.json', 'json'],
			['README', '']
		]);
		expect(
			levelRows({ files, dirs: ['exports/old'] }, new Map(), 'exports').map(
				(r) => r.path
			)
		).toEqual(['2026', 'old', 'a.yaml']);
	});

	it('the tree leaves out what it skipped, a folder with all in it', () => {
		expect(
			fileRows({ files, skipped: ['exports/2026', 'README'] }).map(
				(r) => r.path
			)
		).toEqual(['exports/a.yaml', 'b.json']);
	});

	it("keys each row by its path from the opened folder's root, whatever folder shows", () => {
		expect(
			levelRows({ files, dirs: ['exports/old'] }, new Map(), 'exports').map(
				(r) => r.key
			)
		).toEqual(['exports/2026', 'exports/old', 'exports/a.yaml']);
		expect(fileRows({ files }, new Map(), 'exports').map((r) => r.key)).toEqual(
			['exports/2026/March.CSV', 'exports/a.yaml']
		);
	});

	it('the size and date once read', () => {
		const details = new Map([
			['b.json', { size: 12, modified: '2026-11-19T10:00:00.000Z' }]
		]);
		expect(
			fileRows({ files }, details).find((r) => r.path === 'b.json')
		).toMatchObject({
			size: 12,
			modified: '2026-11-19T10:00:00.000Z'
		});
	});
});
