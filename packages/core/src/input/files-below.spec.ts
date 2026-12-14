import { describe, expect, it } from 'vitest';
import { filesBelow } from './files-below';

/** Lists a folder tree given as paths, as a host lists one: names in a folder, undefined for none. */
function tree(paths: string[]) {
	const asked: string[] = [];
	const names = (path: string) => {
		asked.push(path);
		const prefix = path ? `${path}/` : '';
		const inside = paths.filter((p) => p.startsWith(prefix));
		if (!inside.length) return Promise.resolve(undefined);
		return Promise.resolve([
			...new Set(inside.map((p) => p.slice(prefix.length).split('/')[0]))
		]);
	};
	return { names, asked };
}

describe('filesBelow', () => {
	it('lists the files the viewer reads, at and below the folder, nearest first', async () => {
		const { names } = tree([
			'docs/report.md',
			'docs/timings.csv',
			'docs/data/orders.json',
			'docs/data/raw/2026.csv',
			'docs/logo.svg-unknown',
			'docs/notes.txt',
			'other/far.csv'
		]);
		// Not notes.txt: the viewer reads no plain text by its name, so it can't show one in place.
		expect(await filesBelow('docs', names)).toEqual([
			'report.md',
			'timings.csv',
			'data/orders.json',
			'data/raw/2026.csv'
		]);
	});

	it('looks into no hidden folder nor node_modules, nor a name with an extension it doesn’t read', async () => {
		const { names, asked } = tree([
			'.git/config',
			'node_modules/x/a.json',
			'archive.zip-like/a.csv',
			'a.csv'
		]);
		expect(await filesBelow('', names)).toEqual(['a.csv']);
		expect(asked).toEqual(['']);
	});

	it('stops at a few hundred files', async () => {
		const { names } = tree(
			Array.from(
				{ length: 900 },
				(_, i) => `rows/${String(i).padStart(3, '0')}.csv`
			)
		);
		expect(await filesBelow('', names)).toHaveLength(500);
	});
});
