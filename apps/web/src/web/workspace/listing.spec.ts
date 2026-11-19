import { describe, expect, it } from 'vitest';
import type { FolderFile } from './folder.ts';
import { fileRows } from './listing.ts';

/** Files as a folder lists them; the rows read only their paths and names. */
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

	it('lists every file at any depth by path, with its type and folder', () => {
		expect(fileRows(files).map((r) => [r.path, r.type, r.folder])).toEqual([
			['b.json', 'json', ''],
			['exports/2026/March.CSV', 'csv', 'exports/2026'],
			['exports/a.yaml', 'yaml', 'exports'],
			['README', '', '']
		]);
	});

	it("a subfolder's files, their paths from it", () => {
		expect(fileRows(files, new Map(), 'exports').map((r) => r.path)).toEqual([
			'2026/March.CSV',
			'a.yaml'
		]);
		expect(fileRows(files, new Map(), 'export')).toEqual([]);
	});

	it('the size and date once read', () => {
		const details = new Map([
			['b.json', { size: 12, modified: '2026-11-19T10:00:00.000Z' }]
		]);
		expect(fileRows(files, details)[0]).toMatchObject({
			size: 12,
			modified: '2026-11-19T10:00:00.000Z'
		});
	});
});
