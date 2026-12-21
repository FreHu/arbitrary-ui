import { describe, expect, it } from 'vitest';
import type { FolderFile } from './folder.ts';
import { checkFormula } from '@arbitrary-ui/core/infer/formula/check';
import { tableShape } from '@arbitrary-ui/core/infer/formula/shapes';
import type { Row } from '@arbitrary-ui/core/infer/shape';
import {
	FOLDER_MODES,
	fileRows,
	fileTableOptions,
	levelRows
} from './listing.ts';

/** Builds files as listed in a folder; the rows read only their paths and names. */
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
			['README', undefined, '']
		]);
	});

	it("a subfolder's files, their paths from it", () => {
		expect(
			fileRows({ files }, new Map(), 'exports').map((r) => r.path)
		).toEqual(['2026/March.CSV', 'a.yaml']);
		expect(fileRows({ files }, new Map(), 'export')).toEqual([]);
	});

	it('every file below, and a folder holding nothing as a row of its own, before the files beside it', () => {
		const rows = fileRows(
			{ files, dirs: ['empty', 'exports', 'exports/2026', 'exports/old'] },
			new Map(),
			''
		);
		expect(rows.map((r) => [r.key, r.path, r.type, r.folder])).toEqual([
			['empty', 'empty/', 'folder', ''],
			[
				'exports/2026/March.CSV',
				'exports/2026/March.CSV',
				'csv',
				'exports/2026'
			],
			['exports/old', 'exports/old/', 'folder', 'exports'],
			['exports/a.yaml', 'exports/a.yaml', 'yaml', 'exports'],
			['b.json', 'b.json', 'json', ''],
			['README', 'README', undefined, '']
		]);
		expect(
			fileRows({ files, dirs: ['exports/old'] }, new Map(), 'exports').map(
				(r) => [r.key, r.path]
			)
		).toEqual([
			['exports/2026/March.CSV', '2026/March.CSV'],
			['exports/old', 'old/'],
			['exports/a.yaml', 'a.yaml']
		]);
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
			['README', undefined]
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

describe("the listing's own options", () => {
	it('mark no formula as reading a missing field, in a folder with no file the app can’t show', () => {
		// The Examples listing holds no binary file, so no row has `binary`.
		const rows = fileRows({ files: listed('a.json', 'notes.md') });
		const shape = tableShape(
			rows.map((cells) => ({ cells }) as unknown as Row),
			[...new Set(rows.flatMap((r) => Object.keys(r)))]
		);
		for (const mode of FOLDER_MODES)
			for (const [key, options] of Object.entries(fileTableOptions(mode))) {
				const formulas = [
					options?.link,
					...Object.values(options?.compute ?? {})
				].filter((f): f is string => typeof f === 'string');
				for (const f of formulas)
					expect(checkFormula(f, shape), `${mode} ${key}: ${f}`).toEqual([]);
			}
	});
});
