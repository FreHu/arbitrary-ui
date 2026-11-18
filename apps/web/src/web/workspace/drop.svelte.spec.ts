// A drop no test can make from the system: the items are faked, handing over the handles the
// browser's private file system gives, which are the kind a real drop hands over in Chromium.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDrop, readEntries, takeDrop, type Dropped } from './drop';
import { readText } from './folder';
import { deleteEntry, listEntries } from './store';
import { Workspace } from './workspace.svelte';

const DIR = 'drop-spec';
let root: FileSystemDirectoryHandle;

async function file(
	dir: FileSystemDirectoryHandle,
	name: string,
	text: string
) {
	const h = await dir.getFileHandle(name, { create: true });
	const w = await h.createWritable();
	await w.write(text);
	await w.close();
	return h;
}

/** A drop of `handles`, as Chromium's items hand them over. */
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
	const opfs = await navigator.storage.getDirectory();
	await opfs.removeEntry(DIR, { recursive: true }).catch(() => {});
	root = await opfs.getDirectoryHandle(DIR, { create: true });
});
afterEach(forgetOurs);

describe('a drop in a browser that keeps what is dropped', () => {
	it('takes the items as handles', () => {
		expect(takeDrop(dropOf(root), true).kind).toBe('handles');
	});

	it('opens a folder as Open folder does: listed, remembered, its first file open, saving back', async () => {
		await file(root, 'b.json', '[2]');
		const docs = await root.getDirectoryHandle('docs', { create: true });
		await file(docs, 'a.json', '[1]');
		const ws = new Workspace();
		await ws.init();
		const opens = await openDrop(ws, takeDrop(dropOf(root), true));
		const folder = ws.opened.find((o) => o.entry.name === DIR);
		expect(folder?.files?.map((f) => f.path)).toEqual([
			'b.json',
			'docs/a.json'
		]);
		expect(opens).toEqual({ open: { id: folder!.entry.id, path: 'b.json' } });
		expect((await listEntries()).map((e) => e.name)).toContain(DIR);

		expect(
			(await ws.load({ id: folder!.entry.id, path: 'b.json' }))?.text
		).toBe('[2]');
		await ws.saveData('[3]');
		expect(await readText(await root.getFileHandle('b.json'))).toBe('[3]');
		// A folder writes its hints beside the file without asking.
		expect(await ws.saveSidecar('hints', '{}')).toBe('saved');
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

/** A file or folder as the older entries API hands one over, over plain files. */
type Tree = { [name: string]: string | Tree };
function entryOf(name: string, node: string | Tree): FileSystemEntry {
	if (typeof node === 'string')
		return {
			name,
			isFile: true,
			isDirectory: false,
			file: (ok: (f: File) => void) => ok(new File([node], name))
		} as unknown as FileSystemEntry;
	const children = Object.entries(node).map(([n, c]) => entryOf(n, c));
	return {
		name,
		isFile: false,
		isDirectory: true,
		createReader: () => {
			// In batches, as Chromium hands over a hundred at a time, then an empty one.
			const batches = [children.slice(0, 1), children.slice(1), []];
			return {
				readEntries: (ok: (e: FileSystemEntry[]) => void) =>
					ok(batches.shift()!)
			};
		}
	} as unknown as FileSystemEntry;
}

describe('a drop in a browser that only reads what is dropped', () => {
	const handbook = entryOf('handbook', {
		'setup.md': '# Setup',
		'orders.json': '[]',
		'orders.hints.json': '{}',
		'photo.raw': 'x',
		docs: { 'deep.yaml': 'a: 1' },
		node_modules: { 'package.json': '{}' }
	});

	it('takes a folder as entries, files alone as files', () => {
		const items = (e: FileSystemEntry) =>
			[
				{ kind: 'file', webkitGetAsEntry: () => e }
			] as unknown as DataTransferItem[];
		expect(takeDrop({ items: items(handbook), files: [] }, false).kind).toBe(
			'entries'
		);
		expect(
			takeDrop({ items: items(entryOf('a.json', '[]')), files: [] }, false).kind
		).toBe('files');
	});

	it("reads a folder's data files and what opens with them, by their path in it", async () => {
		const { once, folders } = await readEntries([handbook]);
		expect(folders).toEqual(['handbook']);
		expect(once.map((f) => f.name)).toEqual([
			'docs/deep.yaml',
			'orders.hints.json',
			'orders.json',
			'setup.md'
		]);
		expect(await once[0].text()).toBe('a: 1');
	});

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
