import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { install } from '@arbitrary-ui/core/plugins';
import { decks } from '#web/workspace/test-plugin.ts';
import { followLink } from './follow-link';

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
