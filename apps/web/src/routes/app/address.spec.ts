import { describe, expect, it } from 'vitest';
import { inFolder } from '@arbitrary-ui/core/input/folder-path';
import {
	addressQuery,
	findLinked,
	placeOf,
	readAddress,
	type FolderView
} from './address';

describe('readAddress', () => {
	it('reads an example, the layout and what each pane shows', () => {
		expect(
			readAddress('?example=orders&layout=side&panes=outline,preview')
		).toEqual({
			example: 'orders',
			inFolder: undefined,
			panes: ['outline', 'preview'],
			stacked: false
		});
	});

	it('reads a file in a folder by the folder’s name and the path inside it', () => {
		expect(readAddress('?folder=handbook&file=docs/setup.md').inFolder).toEqual(
			{ folder: 'handbook', file: 'docs/setup.md' }
		);
		expect(
			readAddress('?folder=handbook&file=docs%2Fsetup.md').inFolder
		).toEqual({ folder: 'handbook', file: 'docs/setup.md' });
	});

	it('takes the example where both are named, and no file without its folder', () => {
		expect(
			readAddress('?example=orders&folder=handbook&file=a.json').inFolder
		).toBeUndefined();
		expect(readAddress('?file=a.json').inFolder).toBeUndefined();
	});

	it('reads one pane, and leaves stacking to the reader then', () => {
		expect(readAddress('?layout=one&panes=preview')).toMatchObject({
			panes: ['preview', 'none'],
			stacked: undefined
		});
		expect(readAddress('?layout=one&panes=outline,editor').panes).toEqual([
			'outline',
			'none'
		]);
		expect(readAddress('?panes=structure').panes).toEqual([
			'structure',
			'none'
		]);
	});

	it('leaves out what it cannot read, for the reader’s own layout to show', () => {
		expect(readAddress('?layout=diagonal&panes=map,none')).toMatchObject({
			panes: undefined,
			stacked: undefined
		});
		expect(readAddress('').panes).toBeUndefined();
	});
});

describe('addressQuery', () => {
	const layout = {
		panes: ['preview', 'editor'] as ['preview', 'editor'],
		stacked: true
	};

	it('names the value jumped to as options write a path, and reads it back', () => {
		const query = addressQuery('', {
			...layout,
			example: 'orders',
			at: ['orders', 1, 'a.b']
		});
		expect(query).toBe(
			'?example=orders&layout=stacked&panes=preview,editor&at=$.orders[1][%22a.b%22]'
		);
		expect(readAddress(query).at).toEqual(['orders', 1, 'a.b']);
		// The same place as without it: a jump is a step of its own, made apart.
		expect(placeOf(query)).toBe(placeOf('?example=orders'));
	});

	it('names the example and the layout, slashes and commas as typed', () => {
		expect(addressQuery('', { ...layout, example: 'orders' })).toBe(
			'?example=orders&layout=stacked&panes=preview,editor'
		);
		expect(
			addressQuery('', {
				...layout,
				stacked: false,
				inFolder: { folder: 'My notes', file: 'docs/set up.md' }
			})
		).toBe(
			'?folder=My%20notes&file=docs/set%20up.md&layout=side&panes=preview,editor'
		);
	});

	it('names Files’ folder beside the open file where they share it, and beside an example', () => {
		const place = { folder: 'notes', dir: '', mode: 'details' };
		const q = addressQuery('', {
			...layout,
			place,
			inFolder: { folder: 'notes', file: 'a/b.json' }
		});
		expect(q).toBe(
			'?folder=notes&dir&file=a/b.json&mode=details&layout=stacked&panes=preview,editor'
		);
		expect(readAddress(q)).toMatchObject({
			inFolder: { folder: 'notes', file: 'a/b.json' },
			place: { folder: 'notes', dir: '' }
		});
		// Another folder's file: the file alone, as a link to it always read.
		const other = addressQuery('', {
			...layout,
			place,
			inFolder: { folder: 'work', file: 'c.json' }
		});
		expect(other).not.toContain('dir');
		expect(readAddress(other).place).toBeUndefined();
		expect(
			readAddress(addressQuery('', { ...layout, place, example: 'orders' }))
		).toMatchObject({ example: 'orders', place: { folder: 'notes' } });
	});

	it('names the settings page as a place of its own, read back as one', () => {
		const q = addressQuery('', { ...layout, settings: true });
		expect(q).toBe('?settings&layout=stacked&panes=preview,editor');
		expect(readAddress(q).settings).toBe(true);
		expect(readAddress('?layout=stacked').settings).toBeUndefined();
		// Leaving it is a step Back undoes.
		expect(placeOf(q)).not.toBe(placeOf('?layout=stacked'));
	});

	it('names one pane by what it shows', () => {
		expect(
			addressQuery('', { panes: ['none', 'outline'], stacked: true })
		).toBe('?layout=one&panes=outline');
	});

	it('names only the layout for text with no address of its own, and keeps other parameters', () => {
		expect(
			addressQuery('?from=extension&example=orders&panes=editor', layout)
		).toBe('?from=extension&layout=stacked&panes=preview,editor');
	});

	it('reads back as it wrote', () => {
		const shown = {
			panes: ['structure', 'preview'] as ['structure', 'preview'],
			stacked: false,
			inFolder: { folder: 'data', file: 'a/b, c.json' }
		};
		expect(readAddress(addressQuery('', shown))).toEqual({
			example: undefined,
			place: undefined,
			...shown
		});
	});

	it('names a folder shown in the preview, the examples too, and reads them back', () => {
		const folder = {
			...layout,
			place: {
				folder: 'demo',
				dir: 'research/2026',
				mode: 'tree'
			}
		};
		expect(addressQuery('', folder)).toBe(
			'?folder=demo&dir=research/2026&mode=tree&layout=stacked&panes=preview,editor'
		);
		expect(readAddress(addressQuery('', folder)).place).toEqual(folder.place);
		const examples = {
			...layout,
			place: {
				examples: true as const,
				dir: 'Charts',
				mode: 'large'
			}
		};
		expect(addressQuery('', examples)).toBe(
			'?examples&dir=Charts&mode=large&layout=stacked&panes=preview,editor'
		);
		expect(readAddress(addressQuery('', examples)).place).toEqual(
			examples.place
		);
		// A folder's own root has no `dir`.
		expect(readAddress('?folder=demo').place).toEqual({
			folder: 'demo',
			dir: '',
			mode: undefined
		});
	});

	it('a file in a folder is not the folder itself', () => {
		expect(readAddress('?folder=demo&file=a.json').place).toBeUndefined();
	});
});

describe('placeOf', () => {
	it('is where the reader is, whatever the layout', () => {
		expect(placeOf('?folder=demo&dir=a&layout=side&panes=preview')).toBe(
			placeOf('?folder=demo&dir=a&layout=stacked')
		);
		expect(placeOf('?folder=demo&dir=a')).not.toBe(placeOf('?folder=demo'));
		expect(placeOf('?layout=side&from=extension')).toBe('');
	});

	it('is the same place in Details, Tree or as icons; a playlist is somewhere else', () => {
		expect(placeOf('?folder=demo&mode=details')).toBe(
			placeOf('?folder=demo&mode=large')
		);
		expect(placeOf('?folder=demo&mode=playlist')).not.toBe(
			placeOf('?folder=demo&mode=details')
		);
	});
});

describe('findLinked', () => {
	/** Describes a remembered folder with the files on its disk. */
	type OnDisk = FolderView & { files?: { path: string }[] };
	const folder = (id: string, over: Partial<OnDisk> = {}): OnDisk => ({
		entry: {
			id,
			kind: 'folder',
			name: 'handbook'
		},
		access: 'granted',
		files: [{ path: 'docs/Setup.md' }],
		...over
	});
	const link = { folder: 'handbook', file: 'docs/setup.md' };
	/** Looks in a folder's files as core's inFolder looks on a disk. */
	const linked = (views: OnDisk[], l = link) =>
		findLinked(views, l, (id, path) => {
			const files = views.find((v) => v.entry.id === id)?.files ?? [];
			return inFolder(path, async (dir) => {
				const prefix = dir ? `${dir}/` : '';
				const names = new Set(
					files
						.filter((f) => f.path.startsWith(prefix))
						.map((f) => f.path.slice(prefix.length).split('/')[0])
				);
				return names.size || !dir ? [...names] : undefined;
			});
		});

	it('opens the file, its letter case aside', async () => {
		expect(await linked([folder('a')])).toEqual({
			open: { id: 'a', path: 'docs/Setup.md' }
		});
	});

	it('asks for the folder again where the browser no longer lets the page read it', async () => {
		expect(await linked([folder('a', { access: 'prompt' })])).toEqual({
			reconnect: 'a'
		});
	});

	it('looks through folders of the same name for the one holding the file', async () => {
		expect(
			await linked([
				folder('a', { files: [{ path: 'other.json' }] }),
				folder('b')
			])
		).toEqual({ open: { id: 'b', path: 'docs/Setup.md' } });
	});

	it('says when the folder hasn’t the file, or isn’t remembered', async () => {
		expect(
			await linked([folder('a', { files: [{ path: 'x.json' }] })])
		).toEqual({ missing: true });
		expect(await linked([folder('a')], { ...link, folder: 'other' })).toEqual({
			unknown: true
		});
		expect(
			await linked([
				{
					...folder('a'),
					entry: {
						id: 'a',
						kind: 'file',
						name: 'handbook'
					}
				}
			])
		).toEqual({ unknown: true });
	});
});
