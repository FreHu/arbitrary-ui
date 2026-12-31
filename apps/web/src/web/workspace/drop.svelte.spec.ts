// Fakes a drop no test can make from the system, handing over the handles the
// browser's private file system gives, which are the kind a real drop hands over in Chromium.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDrop, takeDrop, type Dropped } from './drop';
import type { Current } from './workspace.svelte.ts';
import { entryOf, handbook } from './drop-testing';
import { readText } from './folder';
import { freshFolder, writeFile as file } from './opfs-testing';
import { deleteEntry, listEntries } from './store';
import { Workspace } from './workspace.svelte';

const DIR = 'drop-spec';
let root: FileSystemDirectoryHandle;

/** Builds a drop of `handles`, as Chromium's items hand them over. */
const dropOf = (...handles: FileSystemHandle[]): Dropped => ({
	items: handles.map(
		(h) =>
			({
				kind: 'file',
				getAsFileSystemHandle: async () => h
			}) as unknown as DataTransferItem
	),
	files: []
});

/** Forgets what a spec remembered: what lies in its folder, and the folder. */
async function forgetOurs() {
	for (const e of await listEntries())
		if ((await root.resolve(e.handle)) !== null) await deleteEntry(e.id);
}

beforeEach(async () => {
	root = await freshFolder(DIR);
});
afterEach(forgetOurs);

describe('a drop in a browser that keeps what is dropped', () => {
	it('opens a folder as Open folder does: listed, remembered, its first file open, saving back', async () => {
		await file(root, 'b.json', '[2]');
		const docs = await root.getDirectoryHandle('docs', { create: true });
		await file(docs, 'a.json', '[1]');
		const ws = new Workspace();
		await ws.init();
		const opens = await openDrop(ws, takeDrop(dropOf(root), true));
		const folder = ws.opened.find((o) => o.entry.name === DIR);
		// Its own files; a subfolder's once it's shown.
		expect(folder?.files?.map((f) => f.path)).toEqual(['b.json']);
		expect(folder?.dirs).toEqual(['docs']);
		expect(opens).toEqual({ open: { id: folder!.entry.id, path: 'b.json' } });
		expect((await listEntries()).map((e) => e.name)).toContain(DIR);

		expect(
			(await ws.load({ id: folder!.entry.id, path: 'b.json' }))?.text
		).toBe('[2]');
		await ws.saveData('[3]');
		expect(await readText(await root.getFileHandle('b.json'))).toBe('[3]');
		// A folder writes its options beside the file without asking.
		expect(await ws.saveSidecar('aui', '{}')).toBe('saved');
	});

	it('opens a dropped file with its handle, so it saves back', async () => {
		const h = await file(root, 'orders.json', '[1]');
		const ws = new Workspace();
		await ws.init();
		const opens = await openDrop(ws, takeDrop(dropOf(h), true));
		expect(opens).toMatchObject({ open: { id: expect.any(String) } });
		const at = (opens as { open: { id: string } }).open;
		expect((await ws.load(at))?.text).toBe('[1]');
		await ws.saveData('[2]');
		expect(await readText(h)).toBe('[2]');
	});

	it('lists a folder and compares the files dropped with it', async () => {
		const sub = await root.getDirectoryHandle('sub', { create: true });
		await file(sub, 'c.json', '{}');
		const a = await file(root, 'a.json', '[1]');
		const b = await file(root, 'b.json', '[2]');
		const ws = new Workspace();
		await ws.init();
		const opens = await openDrop(ws, takeDrop(dropOf(sub, a, b), true));
		expect(opens).toMatchObject({ compare: [{}, {}] });
		expect(ws.opened.map((o) => o.entry.name)).toEqual(
			expect.arrayContaining(['sub', 'a.json', 'b.json'])
		);
	});

	it('keeps files dropped with their aui files and rules file, which go by them', async () => {
		const files = [
			await file(root, 'a.json', '[1]'),
			await file(root, 'b.json', '[2]'),
			await file(root, 'a.aui.json', '{"x":{}}'),
			await file(root, 'rules.aui.json', '{"y":{}}')
		];
		const ws = new Workspace();
		await ws.init();
		const held: File[] = [];
		for (const h of files) held.push(await h.getFile());
		const drop = takeDrop({ ...dropOf(...files), files: held }, true);
		const opens = await openDrop(ws, drop);
		const { compare } = opens as { compare: Current[] };
		expect(compare).toHaveLength(2);
		expect(ws.rulesFor(compare)?.name).toBe('rules.aui.json');
		expect(ws.openedOf(compare[0].id)?.entry.aui?.name).toBe('a.aui.json');
	});

	it('reads files once, as before, when one of them is no data file', async () => {
		const a = await file(root, 'a.json', '[1]');
		const notes = await file(root, 'notes.txt', 'x');
		const files = [await a.getFile(), await notes.getFile()];
		const ws = new Workspace();
		await ws.init();
		const opens = await openDrop(
			ws,
			takeDrop({ ...dropOf(a, notes), files }, true)
		);
		expect(opens).toEqual({ once: files, folders: [] });
	});
});

describe('a drop in a browser that only reads what is dropped', () => {
	it('opens them once, not remembered', async () => {
		const ws = new Workspace();
		await ws.init();
		const before = await listEntries();
		const opens = await openDrop(ws, {
			kind: 'entries',
			entries: [handbook, entryOf('loose.csv', 'a\n1')],
			files: []
		});
		expect(opens).toMatchObject({ folders: ['handbook'] });
		expect((opens as { once: File[] }).once.map((f) => f.name)).toContain(
			'loose.csv'
		);
		expect(await listEntries()).toEqual(before);
	});
});
