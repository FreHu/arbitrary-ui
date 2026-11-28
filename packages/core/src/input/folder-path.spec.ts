import { describe, expect, it } from 'vitest';
import {
	folderOf,
	folderPath,
	inFolder,
	isInFolder,
	joinPath,
	linkInFolder,
	splitPath,
	linkTarget,
	readInFolder,
	urlPath
} from './folder-path';

describe('folderPath', () => {
	it('reads beside the file and below it', () => {
		expect(folderPath('', 'assets/logo.png')).toBe('assets/logo.png');
		expect(folderPath('docs', 'img/flow.png')).toBe('docs/img/flow.png');
		expect(folderPath('docs', './img/flow.png')).toBe('docs/img/flow.png');
	});

	it('climbs with .. while it stays inside the folder', () => {
		expect(folderPath('docs', '../assets/logo.png')).toBe('assets/logo.png');
		expect(folderPath('a/b', '../../x.png')).toBe('x.png');
		expect(folderPath('docs', 'img/../../assets/a.png')).toBe('assets/a.png');
	});

	it('refuses a path above the folder', () => {
		expect(folderPath('', '../logo.png')).toBeUndefined();
		expect(folderPath('docs', '../../logo.png')).toBeUndefined();
		expect(folderPath('docs', '/../logo.png')).toBeUndefined();
	});

	it('reads a leading / from the folder root', () => {
		expect(folderPath('docs', '/assets/logo.png')).toBe('assets/logo.png');
		expect(folderPath('', '/img/zone-c.png')).toBe('img/zone-c.png');
	});

	it('refuses addresses and paths that are no file in the folder', () => {
		for (const p of [
			'https://example.com/a.png',
			'//example.com/a.png',
			'data:image/png;base64,AA',
			'file:///C:/a.png',
			'C:/a.png',
			'img\\a.png',
			'',
			'/',
			'..'
		])
			expect(folderPath('docs', p), p).toBeUndefined();
	});
});

describe('folderOf', () => {
	it('is the folder of a path from the root', () => {
		expect(folderOf('docs/links.md')).toBe('docs');
		expect(folderOf('README.md')).toBe('');
	});
});

describe('joinPath, splitPath and isInFolder', () => {
	it('join and split a path at its last folder', () => {
		expect(joinPath('docs', 'links.md')).toBe('docs/links.md');
		expect(joinPath('', 'README.md')).toBe('README.md');
		expect(splitPath('a/b/c.json')).toEqual(['a/b', 'c.json']);
		expect(splitPath('c.json')).toEqual(['', 'c.json']);
	});

	it('tells a file below a folder from one beside it', () => {
		expect(isInFolder('docs', 'docs/a/b.md')).toBe(true);
		expect(isInFolder('', 'b.md')).toBe(true);
		expect(isInFolder('docs', 'docs-old/b.md')).toBe(false);
		expect(isInFolder('docs', undefined)).toBe(false);
	});
});

describe('urlPath', () => {
	it('decodes escapes and drops the query and fragment', () => {
		expect(urlPath('../assets/my%20image.png')).toBe('../assets/my image.png');
		expect(urlPath('a.png?v=2#top')).toBe('a.png');
		expect(urlPath('/assets/logo.png')).toBe('/assets/logo.png');
	});

	it("is undefined for what isn't a path", () => {
		for (const h of [
			'https://x.org/a.png',
			'//x.org/a',
			'mailto:a@b',
			'#top',
			'%E0%A4%A'
		])
			expect(urlPath(h), h).toBeUndefined();
	});
});

describe('linkTarget', () => {
	it('is the path from the root, with the heading the fragment names', () => {
		expect(linkTarget('docs', 'setup.md')).toEqual({ path: 'docs/setup.md' });
		expect(linkTarget('docs', './setup.md#install')).toEqual({
			path: 'docs/setup.md',
			fragment: 'install'
		});
		expect(linkTarget('docs', '../README.md#usage')).toEqual({
			path: 'README.md',
			fragment: 'usage'
		});
		expect(linkTarget('docs', '/docs/setup.md?plain=1')).toEqual({
			path: 'docs/setup.md'
		});
		expect(linkTarget('docs', '../assets/my%20image.png')).toEqual({
			path: 'assets/my image.png'
		});
		expect(linkTarget('', 'notes.md#caf%C3%A9')).toEqual({
			path: 'notes.md',
			fragment: 'café'
		});
		expect(linkTarget('docs', '../examples/')).toEqual({ path: 'examples' });
	});

	it('is the root for a link to the opened folder itself', () => {
		expect(linkTarget('', './')).toEqual({ path: '' });
		expect(linkTarget('docs', '../')).toEqual({ path: '' });
		expect(linkTarget('docs', '/')).toEqual({ path: '' });
	});

	it('says when a path climbs out of the opened folder', () => {
		expect(linkTarget('', '../README.md')).toEqual({ outside: true });
		expect(linkTarget('docs', '../../x.md#a')).toEqual({ outside: true });
		expect(linkTarget('docs', '/../x.md')).toEqual({ outside: true });
	});

	it("is undefined for a path the folder can't have", () => {
		// Addresses and bad escapes: urlPath's spec above.
		expect(linkTarget('docs', 'docs\\setup.md')).toBeUndefined();
	});
});

describe('inFolder', () => {
	/** Builds a folder's listings, from the paths of the files in it. */
	const listing =
		(...files: string[]) =>
		(dir: string) => {
			const below = files
				.filter((f) => !dir || f.startsWith(`${dir}/`))
				.map((f) => (dir ? f.slice(dir.length + 1) : f).split('/')[0]);
			return Promise.resolve(below.length ? [...new Set(below)] : undefined);
		};

	it('takes the path in its own letter case first', async () => {
		const names = listing('docs/README.md', 'docs/readme.md');
		expect(await inFolder('docs/readme.md', names)).toEqual({
			path: 'docs/readme.md'
		});
	});

	it('takes the only one in another letter case, as written in the listing', async () => {
		const names = listing('Docs/setup.md', 'LICENSE');
		expect(await inFolder('docs/SETUP.md', names)).toEqual({
			path: 'Docs/setup.md'
		});
		expect(await inFolder('license', names)).toEqual({ path: 'LICENSE' });
		expect(await inFolder('DOCS', names)).toEqual({ path: 'Docs' });
	});

	it('names each one when several differ only in letter case', async () => {
		const names = listing('README.md', 'readme.md', 'a/x.md', 'A/X.md');
		expect(await inFolder('Readme.md', names)).toEqual({
			several: ['README.md', 'readme.md']
		});
		expect(await inFolder('a/X.md', names)).toEqual({
			several: ['A/X.md', 'a/x.md']
		});
	});

	it('finds nothing where nothing matches, nor below a file', async () => {
		const names = listing('docs/setup.md');
		expect(await inFolder('docs/nowhere.md', names)).toBeUndefined();
		expect(await inFolder('docs/setup.md/x', names)).toBeUndefined();
	});

	describe('linkInFolder', () => {
		const names = listing('Docs/Setup.md', 'README.md', 'readme.md');
		const find = (p: string) => inFolder(p, names);

		it('takes the path as written in the listing, with the heading', async () => {
			expect(await linkInFolder('', 'docs/setup.md#install', find)).toEqual({
				path: 'Docs/Setup.md',
				fragment: 'install'
			});
			expect(await linkInFolder('Docs', 'new.md', find)).toEqual({
				path: 'Docs/new.md'
			});
		});

		it('says when it leads out, to several, to the root or nowhere', async () => {
			expect(await linkInFolder('', '../x.md', find)).toEqual({
				outside: true
			});
			expect(await linkInFolder('', 'Readme.md', find)).toEqual({
				several: ['README.md', 'readme.md']
			});
			expect(await linkInFolder('Docs', '..', find)).toEqual({ path: '' });
			expect(await linkInFolder('', 'https://x.org', find)).toBeUndefined();
		});
	});

	describe('readInFolder', () => {
		const files = ['docs/img/Flow.png', 'README.md', 'readme.md'];
		const names = listing(...files);
		const read = (p: string) =>
			Promise.resolve(files.includes(p) ? `bytes of ${p}` : undefined);

		it('reads the path from the data file, else the one in another letter case', async () => {
			expect(await readInFolder('docs', 'img/Flow.png', read, names)).toBe(
				'bytes of docs/img/Flow.png'
			);
			expect(await readInFolder('docs', 'IMG/flow.PNG', read, names)).toBe(
				'bytes of docs/img/Flow.png'
			);
		});

		it('reads nothing outside the folder, missing, or among several', async () => {
			expect(await readInFolder('docs', '../../x.png', read, names)).toBe(
				undefined
			);
			expect(await readInFolder('', 'nowhere.md', read, names)).toBe(undefined);
			expect(await readInFolder('', 'Readme.md', read, names)).toBe(undefined);
		});
	});
});
