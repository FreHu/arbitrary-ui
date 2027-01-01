import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { install } from '@arbitrary-ui/core/plugins';
import { decks } from '#web/workspace/test-plugin.ts';
import { followExampleLink, followLink, linkPlaces } from './follow-link';

/**
 * Fakes a folder `h` holding `paths` (a folder named by its trailing `/`), `docs/index.md` open in it,
 * writable or not.
 */
function folder(paths: string[], writable = true) {
	const kind = (p: string) => {
		if (paths.includes(`${p}/`)) return 'folder';
		return paths.includes(p) ? 'file' : undefined;
	};
	const create = vi.fn((_id: string, dir: string, name: string) =>
		Promise.resolve(`${dir}/${name}`)
	);
	const ws = {
		current: { id: 'h', path: 'docs/index.md' },
		openedOf: (id?: string) => (id === 'h' ? { files: [] } : undefined),
		inFolder: (_id: string, p: string) =>
			Promise.resolve(kind(p) ? { path: p } : undefined),
		kindAt: (_id: string, p: string) =>
			Promise.resolve({ kind: kind(p), writable }),
		create
	} as unknown as Workspace;
	const opened: [string, string, string | undefined][] = [];
	const open = (id: string, path: string, fragment?: string) => {
		opened.push([id, path, fragment]);
		return Promise.resolve();
	};
	return { ws, open, opened, create };
}

describe('followLink', () => {
	it('opens a file beside the open one, at the heading it names', async () => {
		const f = folder(['docs/setup.md']);
		expect(await followLink(f.ws, 'setup.md#install', f.open)).toEqual({
			opened: true
		});
		expect(f.opened).toEqual([['h', 'docs/setup.md', 'install']]);
	});

	it('opens a file from the folder Files shows, not the open document’s', async () => {
		const f = folder(['reports/q1.csv', 'docs/q1.csv']);
		expect(
			await followLink(f.ws, 'q1.csv', f.open, { id: 'h', dir: 'reports' })
		).toEqual({ opened: true });
		expect(f.opened).toEqual([['h', 'reports/q1.csv', undefined]]);
		expect(
			await followLink(f.ws, 'q1.csv', f.open, { id: 'elsewhere', dir: '' })
		).toEqual({ noFolder: true });
	});

	it("says why it can't: a folder, a file the app doesn't show, a path out of the folder", async () => {
		const f = folder(['docs/img/', 'docs/manual.pdf']);
		expect(await followLink(f.ws, 'img', f.open)).toEqual({ folder: true });
		expect(await followLink(f.ws, 'manual.pdf', f.open)).toEqual({
			notShown: true
		});
		expect(await followLink(f.ws, '../../x.md', f.open)).toEqual({
			outside: true
		});
		expect(f.opened).toEqual([]);
	});

	it('offers to make a missing data file where it may write, and opens it made', async () => {
		const f = folder([]);
		const r = await followLink(f.ws, 'new.md', f.open);
		if (!('create' in r) || !r.create) throw new Error('no offer');
		expect(await r.create()).toEqual({ made: true });
		expect(f.create).toHaveBeenCalledWith('h', 'docs', 'new.md', 'file');
		expect(f.opened).toEqual([['h', 'docs/new.md', undefined]]);
	});

	it('says why making it failed: the folder refused writing; one made meanwhile just opens', async () => {
		const f = folder([]);
		const make = async () => {
			const r = await followLink(f.ws, 'new.md', f.open);
			if (!('create' in r) || !r.create) throw new Error('no offer');
			return r.create();
		};
		f.create.mockResolvedValueOnce(undefined as unknown as string);
		expect(await make()).toEqual({ refused: true });
		f.create.mockResolvedValueOnce('taken');
		expect(await make()).toEqual({ made: true });
		expect(f.opened).toEqual([['h', 'docs/new.md', undefined]]);
	});

	it("offers nothing to make where it can't write, or the app wouldn't show it", async () => {
		expect(await followLink(folder([], false).ws, 'new.md', vi.fn())).toEqual({
			missing: true,
			create: undefined
		});
		expect(await followLink(folder([]).ws, 'notes.pdf', vi.fn())).toEqual({
			missing: true,
			create: undefined
		});
	});

	it('offers no empty file of a kind read from its bytes, which would open as broken', async () => {
		install(decks);
		expect(await followLink(folder([]).ws, 'new.deck', vi.fn())).toEqual({
			missing: true,
			create: undefined
		});
		const f = folder(['docs/old.deck']);
		expect(await followLink(f.ws, 'old.deck', f.open)).toEqual({
			opened: true
		});
	});

	it('has nothing beside a document not opened from a folder', async () => {
		const ws = {
			current: { id: 'file' },
			openedOf: () => ({ entry: { kind: 'file' } })
		} as unknown as Workspace;
		expect(await followLink(ws, 'setup.md', vi.fn())).toEqual({
			noFolder: true
		});
	});
});

describe('followExampleLink', () => {
	const beside = {
		'report/orders.csv': () => Promise.resolve(new Blob(['id,total\n1,5\n'])),
		'report/orders.aui.json': () =>
			Promise.resolve(new Blob(['{ "total": { "label": "Total" } }']))
	};

	it('opens a file an example ships beside it, with its aui file, as if picked together', async () => {
		const open = vi.fn<(files: File[]) => Promise<void>>(() =>
			Promise.resolve()
		);
		expect(
			await followExampleLink(beside, './report/orders.csv#top', open)
		).toEqual({ opened: true });
		const [files] = open.mock.calls[0];
		expect(files.map((f) => f.name)).toEqual(['orders.csv', 'orders.aui.json']);
		expect(await files[0].text()).toBe('id,total\n1,5\n');
	});

	it('leaves any other link to be followed as usual', async () => {
		const open = vi.fn(() => Promise.resolve());
		for (const href of ['other.csv', 'https://example.com/a.csv', '#heading'])
			expect(await followExampleLink(beside, href, open)).toBeUndefined();
		expect(
			await followExampleLink(undefined, 'report/orders.csv', open)
		).toBeUndefined();
		expect(open).not.toHaveBeenCalled();
	});
});

describe('linkPlaces', () => {
	it('tells what links lead to from the open document’s folder, listing each folder once', async () => {
		const f = folder(['docs/setup.md', 'docs/img/']);
		const listed: string[] = [];
		f.ws.namesIn = () => (dir: string) => {
			listed.push(dir);
			return Promise.resolve(
				{ '': ['docs'], docs: ['index.md', 'setup.md', 'img'] }[dir]
			);
		};
		expect(
			await linkPlaces(f.ws, undefined, [
				'Setup.md#x',
				'gone.md',
				'img/',
				'../../up.md'
			])
		).toEqual([
			{ kind: 'file', path: 'docs/setup.md', fragment: 'x' },
			{ kind: 'missing', path: 'docs/gone.md' },
			{ kind: 'folder', path: 'docs/img' },
			{ kind: 'outside' }
		]);
		expect(listed).toEqual(['', 'docs']);
	});

	it('tells of the files shipped beside an example, and nothing for a document opened by itself', async () => {
		const alone = { current: undefined } as unknown as Workspace;
		expect(await linkPlaces(alone, undefined, ['a.md'])).toBeUndefined();
		expect(
			await linkPlaces(alone, { 'r/a.csv': true }, ['./r/a.csv', 'b.csv'])
		).toEqual([
			{ kind: 'file', path: 'r/a.csv' },
			{ kind: 'missing', path: 'b.csv' }
		]);
	});
});
