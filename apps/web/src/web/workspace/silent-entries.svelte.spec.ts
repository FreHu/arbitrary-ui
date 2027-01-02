// A remembered file whose stored handle the browser never answers for, as Chrome does with a file from a folder it
// guards: every call on the handle read back from storage stays pending, the one the system launched answers.
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { whyClosed } from '../../routes/app/folder-kinds';
import { freshFolder, writeFile } from './opfs-testing';
import { deleteEntry, listEntries, putEntry } from './store';
import { Workspace } from './workspace.svelte';

const GUARDED = 'CLAUDE.md';
let root: FileSystemDirectoryHandle;

beforeEach(async () => {
	root = await freshFolder('silent-spec');
	for (const e of await listEntries()) await deleteEntry(e.id);
});

/** Has every handle named GUARDED stay silent, but those of `answering`, until the function returned is called. */
function guard(...answering: FileSystemHandle[]) {
	const wakes = Promise.withResolvers<void>();
	const silent = (h: FileSystemHandle) =>
		h.name === GUARDED && !answering.includes(h);
	const { queryPermission, isSameEntry } = FileSystemHandle.prototype;
	vi.spyOn(FileSystemHandle.prototype, 'queryPermission').mockImplementation(
		async function (this: FileSystemHandle, d) {
			if (silent(this)) await wakes.promise;
			return queryPermission.call(this, d);
		}
	);
	vi.spyOn(FileSystemHandle.prototype, 'isSameEntry').mockImplementation(
		async function (this: FileSystemHandle, other) {
			if (silent(this)) await wakes.promise;
			return isSameEntry.call(this, other);
		}
	);
	onTestFinished(() => {
		wakes.resolve();
		vi.restoreAllMocks();
	});
	return wakes.resolve;
}

const remember = (id: string, handle: FileSystemFileHandle, openedAt: number) =>
	putEntry({ id, kind: 'file', name: handle.name, handle, openedAt });

const names = (ws: Workspace) => ws.opened.map((o) => o.entry.name);

it('doesn’t hold up the visit or another file, says why, and comes back once it answers', async () => {
	await remember('g', await writeFile(root, GUARDED, '# Rules'), 2);
	await remember('o', await writeFile(root, 'orders.json', '[1]'), 1);
	const wake = guard();
	const ws = new Workspace();
	await ws.init();
	expect(ws.loading).toBe(false);
	expect(names(ws)).toEqual([GUARDED, 'orders.json']);
	expect(ws.opened[0].silent).toBe(true);
	expect(whyClosed(ws.opened[0])).toContain("isn't responding");
	const [people] = await ws.addFiles([
		await writeFile(root, 'people.json', '[2]')
	]);
	expect((await ws.load(people))?.text).toBe('[2]');
	// A disk that took long: still listed, and it opens.
	expect(await listEntries()).toHaveLength(3);
	wake();
	await expect.poll(() => ws.openedOf('g')?.access).toBe('granted');
	expect((await ws.load({ id: 'g' }))?.text).toBe('# Rules');
});

it('opened again on each visit, it opens and is listed once', async () => {
	const visits = [0, 1, 2];
	await writeFile(root, GUARDED, '# Rules');
	const launched: FileSystemFileHandle[] = [];
	while (launched.length < visits.length)
		launched.push(await root.getFileHandle(GUARDED));
	guard(...launched);
	for (const n of visits) {
		const ws = new Workspace();
		await ws.init();
		const [at] = await ws.addFiles([launched[n]]);
		expect((await ws.load(at))?.text).toBe('# Rules');
		// Launched twice on one visit, too.
		expect(await ws.addFiles([launched[n]])).toEqual([at]);
		expect(names(ws)).toEqual([GUARDED]);
		await expect
			.poll(async () => (await listEntries())[0].lost, { timeout: 5000 })
			.toBe(true);
	}
	expect(await listEntries()).toHaveLength(1);
}, 30_000);

it('a file of the same name that may still answer stays listed beside the one opened', async () => {
	await remember('slow', await writeFile(root, GUARDED, '# Slow'), 1);
	const other = await writeFile(
		await root.getDirectoryHandle('other', { create: true }),
		GUARDED,
		'# Other'
	);
	guard(other);
	const ws = new Workspace();
	await ws.init();
	await ws.addFiles([other]);
	expect(names(ws)).toEqual([GUARDED, GUARDED]);
	expect((await listEntries()).map((e) => e.id)).toContain('slow');
});
