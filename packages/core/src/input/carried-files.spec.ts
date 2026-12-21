import { describe, expect, it } from 'vitest';
import {
	carriedFiles,
	filesNamedIn,
	relativePath,
	stringsIn
} from './carried-files';

const named = (text: string, files: string[], dir = '') => [
	...filesNamedIn(text, dir, files)
];

describe('filesNamedIn', () => {
	it('finds a name with spaces on its own line, as a music block lists it', () => {
		const files = ['04. Pyramid of Health.flac', 'cover.jpg', 'shader.frag'];
		expect(
			named('```music\n04. Pyramid of Health.flac\nshader.frag\n```', files)
		).toEqual(['04. Pyramid of Health.flac', 'shader.frag']);
	});

	it('finds a link, an embed, an image, `./` and a percent-escaped name', () => {
		const files = ['a.csv', 'img/b.png', 'my song.mp3', 'c.json'];
		const text =
			'[A](a.csv "embed")\n![b](./img/b.png)\n[s](my%20song.mp3) and "c.json".';
		expect(named(text, files).sort()).toEqual(
			['a.csv', 'c.json', 'img/b.png', 'my song.mp3'].sort()
		);
	});

	it('skips a name inside a longer one', () => {
		const files = ['a.md', 'sub/a.md', 'x.csv'];
		expect(named('see data.md, sub/a.md and x.csv.bak', files)).toEqual([
			'sub/a.md'
		]);
	});

	it('reads names from a file in a subfolder, `..` and `/` included', () => {
		const files = ['top.csv', 'docs/pic.png', 'docs/notes.md'];
		expect(named('![](pic.png) [t](../top.csv)', files, 'docs').sort()).toEqual(
			['docs/pic.png', 'top.csv']
		);
		expect(named('[t](/top.csv)', files, 'docs')).toEqual(['top.csv']);
	});

	it('finds a name ending a sentence', () => {
		expect(named('Plays song.wav.', ['song.wav'])).toEqual(['song.wav']);
	});
});

describe('relativePath', () => {
	it('climbs out of the folder with ..', () => {
		expect(relativePath('', 'a/b.csv')).toBe('a/b.csv');
		expect(relativePath('a', 'a/b.csv')).toBe('b.csv');
		expect(relativePath('a/x', 'b.csv')).toBe('../../b.csv');
		expect(relativePath('a/x', 'a/y/b.csv')).toBe('../y/b.csv');
	});
});

describe('stringsIn', () => {
	it('collects keys and strings at any depth', () => {
		expect(stringsIn({ a: ['x', { b: 'y' }], n: 1 })).toEqual([
			'a',
			'x',
			'b',
			'y',
			'n'
		]);
	});
});

describe('carriedFiles', () => {
	const enc = new TextEncoder();
	const folder: Record<string, Uint8Array> = {
		'report.md': enc.encode(
			'[T](timings.csv "embed")\n[N](sub/notes.md "embed")'
		),
		'timings.csv': enc.encode('a,b\n1,2'),
		'timings.aui.json': enc.encode('{}'),
		'timings.schema.json': enc.encode('{}'),
		'timings.css': enc.encode('.au-th {}'),
		'sub/notes.md': enc.encode('![](pic.png)'),
		'sub/pic.png': new Uint8Array([137, 80, 78, 71, 0, 0]),
		'unrelated.csv': enc.encode('x')
	};
	const read = (p: string) => Promise.resolve(folder[p]);

	it('carries what the document names, the aui file, schema and CSS beside each, and what they name', async () => {
		const carried = await carriedFiles(
			['[T](timings.csv "embed")\n[N](sub/notes.md "embed")'],
			Object.keys(folder),
			read
		);
		expect([...carried.keys()].sort()).toEqual(
			[
				'sub/notes.md',
				'sub/pic.png',
				'timings.aui.json',
				'timings.schema.json',
				'timings.css',
				'timings.csv'
			].sort()
		);
		expect(carried.get('sub/pic.png')?.text).toBe(false);
		expect(carried.get('timings.csv')?.text).toBe(true);
	});

	it('leaves out a file it can’t read', async () => {
		const carried = await carriedFiles(['gone.csv'], ['gone.csv'], () =>
			Promise.resolve(undefined)
		);
		expect(carried.size).toBe(0);
	});
});
