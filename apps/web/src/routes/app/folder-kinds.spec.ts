import { describe, expect, it } from 'vitest';
import { inFolder } from '@arbitrary-ui/core/input/folder-path';
import { openedKind, type KindHost } from './folder-kinds';

/** Stands in for the opened folder `f`: files by path, listed the way a folder lists names. */
function hostWith(paths: string[]): KindHost {
	const names = async (dir: string) => {
		const under = paths
			.filter((p) => !dir || p.startsWith(`${dir}/`))
			.map((p) => (dir ? p.slice(dir.length + 1) : p).split('/')[0]);
		return under.length ? [...new Set(under)] : undefined;
	};
	const ws = {
		fileIn: async (_id: string, path: string) =>
			paths.includes(path)
				? { getFile: async () => new File([path], path) }
				: undefined,
		inFolder: (_id: string, path: string) => inFolder(path, names)
	};
	return { ws } as unknown as KindHost;
}

const read = async (blob: Blob | undefined) => blob && (await blob.text());

describe('a path the data names in an opened folder', () => {
	const kind = openedKind(
		hostWith(['img/a.png', 'docs/Cover.PNG', 'docs/notes/b.png']),
		'f'
	);

	it('reads beside the table, with or without ./', async () => {
		expect(await read(await kind.localFile!('docs', './Cover.PNG'))).toBe(
			'docs/Cover.PNG'
		);
	});

	it('climbs with .. and starts at the root with a leading /', async () => {
		expect(
			await read(await kind.localFile!('docs/notes', '../../img/a.png'))
		).toBe('img/a.png');
		expect(await read(await kind.localFile!('docs/notes', '/img/a.png'))).toBe(
			'img/a.png'
		);
	});

	it('finds a file written in another letter case', async () => {
		expect(await read(await kind.localFile!('docs', 'cover.png'))).toBe(
			'docs/Cover.PNG'
		);
	});

	it('gives nothing for a climb out of the folder, a URL or a missing file', async () => {
		expect(await kind.localFile!('docs', '../../x.png')).toBeUndefined();
		expect(
			await kind.localFile!('docs', 'https://a.test/x.png')
		).toBeUndefined();
		expect(await kind.localFile!('docs', 'gone.png')).toBeUndefined();
	});
});
