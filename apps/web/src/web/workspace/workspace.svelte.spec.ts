// The browser's private file system (OPFS) hands out the same handles as a folder a reader
// picks, so folder logic runs here against it, without a picker.
import { beforeEach, describe, expect, it } from 'vitest';
import { listDataFiles, readSidecars, readText, writeSidecar } from './folder';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { deleteEntry, findEntry, listEntries, putEntry } from './store';
import { Workspace } from './workspace.svelte';
import { install } from '@arbitrary-ui/core/plugins';
import { decks } from './test-plugin';

// A plugin's files: read from their bytes, a companion beside them.
install(decks);

let root: FileSystemDirectoryHandle;

async function file(
	dir: FileSystemDirectoryHandle,
	name: string,
	text: string | Uint8Array<ArrayBuffer>
) {
	const h = await dir.getFileHandle(name, { create: true });
	const w = await h.createWritable();
	await w.write(text);
	await w.close();
	return h;
}

beforeEach(async () => {
	const opfs = await navigator.storage.getDirectory();
	await opfs.removeEntry('ws', { recursive: true }).catch(() => {});
	root = await opfs.getDirectoryHandle('ws', { create: true });
	for (const e of await listEntries()) await deleteEntry(e.id);
});

describe('a folder', () => {
	it('lists its data files, not their hints, CSS, or what lies in node_modules', async () => {
		await file(root, 'orders.json', '[]');
		await file(root, 'orders.hints.json', '{}');
		await file(root, 'orders.css', '');
		const sub = await root.getDirectoryHandle('exports', { create: true });
		await file(sub, 'customers.json', '[]');
		const deps = await root.getDirectoryHandle('node_modules', {
			create: true
		});
		await file(deps, 'package.json', '{}');
		const files = await listDataFiles(root);
		expect(files.map((f) => f.path)).toEqual([
			'exports/customers.json',
			'orders.json'
		]);
		expect(await files[0].dir.isSameEntry(sub)).toBe(true);
	});
	it('stops at a file limit, for a folder opened by mistake', async () => {
		for (let i = 0; i < 5; i++) await file(root, `f${i}.json`, '[]');
		expect(await listDataFiles(root, { maxFiles: 3 })).toHaveLength(3);
	});
	it('reads and writes hints and CSS beside a data file, and reads its labels by language', async () => {
		await file(root, 'orders.json', '[]');
		await file(root, 'orders.hints.json', '{"a":{}}');
		await file(root, 'orders.cs.labels.json', '{"a":"A"}');
		await file(root, 'other.de.labels.json', '{}');
		expect(await readSidecars(root, 'orders.json')).toEqual({
			hints: '{"a":{}}',
			css: undefined,
			schemaFiles: {},
			labels: { cs: '{"a":"A"}' }
		});
		const { css } = sidecarNames('orders.json');
		await writeSidecar(root, css, '.au-td { color: red }');
		expect(await readText(await root.getFileHandle('orders.css'))).toBe(
			'.au-td { color: red }'
		);
	});
	it('reads the files its schema’s $refs reach, from the schema’s folder, not out of the data’s', async () => {
		const schemas = await root.getDirectoryHandle('schemas', { create: true });
		await file(
			schemas,
			'orders.json',
			'{ "properties": { "a": { "$ref": "money.json" }, "b": { "$ref": "../../up.json" } } }'
		);
		await file(schemas, 'money.json', '{ "title": "Total" }');
		const read = await readSidecars(
			root,
			'orders.json',
			'{ "$schema": "schemas/orders.json" }'
		);
		expect(read.schemaFiles).toEqual({ 'money.json': '{ "title": "Total" }' });
	});
	it('clearing hints that were never saved leaves no empty file', async () => {
		await writeSidecar(root, 'orders.hints.json', '  ');
		await expect(root.getFileHandle('orders.hints.json')).rejects.toThrow();
	});
});

describe('remembered entries', () => {
	it('keep their handles across reads, most recent first, found again by handle', async () => {
		const a = await file(root, 'a.json', '[]');
		const b = await file(root, 'b.json', '[]');
		await putEntry({
			id: '1',
			kind: 'file',
			name: 'a.json',
			handle: a,
			openedAt: 1
		});
		await putEntry({
			id: '2',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 2
		});
		const listed = await listEntries();
		expect(listed.map((e) => e.id)).toEqual(['2', '1']);
		expect(await readText(listed[1].handle as FileSystemFileHandle)).toBe('[]');
		expect((await findEntry(a))?.id).toBe('1');
		expect(await findEntry(b)).toBeUndefined();
	});
});

describe('the workspace', () => {
	it("reads a file by its path relative to the open file, within its folder: a dataset's clips", async () => {
		const voice = await root.getDirectoryHandle('voice', { create: true });
		await file(voice, 'validated.tsv', 'path\tsentence\nclips/a.mp3\tAhoj\n');
		const clips = await voice.getDirectoryHandle('clips', { create: true });
		await file(clips, 'a.mp3', 'ID3');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'f', path: 'voice/validated.tsv' });
		expect(await (await ws.fileBeside('clips/a.mp3'))?.text()).toBe('ID3');
		expect(await ws.fileBeside('clips/none.mp3')).toBeUndefined();
	});
	it("opens a plugin's file as its document, with the companion beside it joined", async () => {
		await file(root, 'intro.deck', 'DECK');
		await file(root, 'intro.notes', 'Speak slowly');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		const loaded = await ws.load({ id: 'f', path: 'intro.deck' });
		expect(JSON.parse(loaded!.text)).toEqual({
			deck: 'intro.deck',
			bytes: 4,
			notes: 'Speak slowly'
		});
	});
	it('lists a remembered folder and opens a file in it with its hints and CSS', async () => {
		await file(root, 'orders.json', '[1]');
		await file(root, 'orders.hints.json', '{"id":{}}');
		await file(root, 'orders.css', 'td{}');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		expect(ws.opened[0]).toMatchObject({ access: 'granted' });
		expect(ws.opened[0].files?.map((f) => f.path)).toEqual(['orders.json']);
		expect(await ws.load({ id: 'f', path: 'orders.json' })).toEqual({
			text: '[1]',
			file: expect.objectContaining({
				name: 'orders.json',
				decoded: {
					text: '[1]',
					encoding: 'utf-8',
					by: 'utf-8'
				}
			}),
			hints: '{"id":{}}',
			css: 'td{}',
			schemaFiles: {},
			labels: {},
			folderLabels: [],
			folderLabelNames: []
		});
		expect(ws.current).toEqual({ id: 'f', path: 'orders.json' });
	});
	it('reads a folder’s .theme.css files as themes, named and read afresh', async () => {
		await file(root, 'orders.json', '[]');
		const sub = await root.getDirectoryHandle('looks', { create: true });
		await file(sub, 'ocean.theme.css', '/* Ocean: deep blues. */ & {}');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		expect(ws.themes).toMatchObject([
			{ id: 'folder:f:looks/ocean.theme.css', name: 'Ocean' }
		]);
		await file(
			sub,
			'ocean.theme.css',
			'/* Ocean: deeper. */ & { color: navy }'
		);
		await ws.refreshThemes();
		expect(ws.themes[0].css).toContain('navy');
	});
	it('opens a single file it may only read, and asks to write it on the first save', async () => {
		// As Chrome hands out a file from its open picker: readable, writing still to be asked.
		const proto = FileSystemHandle.prototype;
		const query = proto.queryPermission;
		const request = proto.requestPermission;
		let answer: PermissionState = 'denied';
		const asked: string[] = [];
		proto.queryPermission = async (d) =>
			d?.mode === 'readwrite' ? 'prompt' : 'granted';
		proto.requestPermission = async (d) => (
			asked.push(d?.mode ?? 'read'),
			answer
		);
		try {
			const data = await file(root, 'a.json', '{}');
			await putEntry({
				id: 'a',
				kind: 'file',
				name: 'a.json',
				handle: data,
				openedAt: 1
			});
			const ws = new Workspace();
			await ws.init();
			expect(ws.opened[0].access).toBe('granted');
			await ws.load({ id: 'a' });
			// Refused: nothing written, the edits stay the reader's.
			expect(await ws.saveData('{"b":1}')).toBe('refused');
			expect(await readText(data)).toBe('{}');
			answer = 'granted';
			expect(await ws.saveData('{"b":1}')).not.toBe('refused');
			expect(await readText(data)).toBe('{"b":1}');
			expect(asked).toEqual(['readwrite', 'readwrite']);
		} finally {
			proto.queryPermission = query;
			proto.requestPermission = request;
		}
	});
	it('opens a single file with the hints picked along with it', async () => {
		const data = await file(root, 'a.json', '{}');
		const hints = await file(root, 'a.hints.json', '{"x":{}}');
		await putEntry({
			id: 'a',
			kind: 'file',
			name: 'a.json',
			handle: data,
			hints,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		expect(await ws.load({ id: 'a' })).toEqual({
			text: '{}',
			file: expect.objectContaining({
				decoded: {
					text: '{}',
					encoding: 'utf-8',
					by: 'utf-8'
				}
			}),
			hints: '{"x":{}}',
			css: undefined,
			labels: {}
		});
	});
	it('saves data in the encoding it was read as, and as UTF-8 what that encoding can’t hold', async () => {
		const table = new TextDecoder('windows-1250').decode(
			Uint8Array.from({ length: 256 }, (_, i) => i)
		);
		const cp1250 = (s: string) =>
			Uint8Array.from([...s], (c) => table.indexOf(c));
		const data = await file(root, 'a.csv', cp1250('jméno\nŽofie\n'));
		await putEntry({
			id: 'a',
			kind: 'file',
			name: 'a.csv',
			handle: data,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'a' });
		ws.readAs('windows-1250');
		const bytes = async () =>
			new Uint8Array(await (await data.getFile()).arrayBuffer());

		expect(await ws.saveData('jméno\nŽofie\nŠárka\n')).toMatchObject({
			missing: undefined
		});
		expect(await bytes()).toEqual(cp1250('jméno\nŽofie\nŠárka\n'));

		expect(await ws.saveData('jméno\nŽofie\nŠárka\n日本\n')).toMatchObject({
			file: { decoded: { encoding: 'utf-8' } },
			missing: { encoding: 'windows-1250', char: '日' }
		});
		expect(new TextDecoder().decode(await bytes())).toBe(
			'jméno\nŽofie\nŠárka\n日本\n'
		);
	});
	it('reads a file’s own labels in every language, and the folders’ labels.json up to the opened folder, nearest first', async () => {
		const opfs = await navigator.storage.getDirectory();
		// Above the opened folder: never read.
		await file(opfs, 'labels.json', '{"id":{"en":"Outside"}}');
		await file(root, 'labels.json', '{"id":{"en":"Id"}}');
		const year = await root.getDirectoryHandle('2026', { create: true });
		const q3 = await year.getDirectoryHandle('q3', { create: true });
		await file(q3, 'orders.json', '[]');
		await file(q3, 'orders.labels.json', '{"$[].id":{"cs":"Číslo"}}');
		await file(q3, 'labels.json', '{"id":{"cs":"Kód"}}');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		expect(ws.opened[0].files?.map((f) => f.path)).toEqual([
			'2026/q3/orders.json'
		]);
		const read = await ws.load({ id: 'f', path: '2026/q3/orders.json' });
		expect(read?.ownLabels).toBe('{"$[].id":{"cs":"Číslo"}}');
		expect(read?.folderLabels).toEqual([
			'{"id":{"cs":"Kód"}}',
			'{"id":{"en":"Id"}}'
		]);
		expect(read?.folderLabelNames).toEqual([
			'2026/q3/labels.json',
			'labels.json'
		]);
		expect(await ws.saveSidecar('ownLabels', '{"id":{"sk":"Číslo"}}')).toBe(
			'saved'
		);
		expect(await readText(await q3.getFileHandle('orders.labels.json'))).toBe(
			'{"id":{"sk":"Číslo"}}'
		);
		await opfs.removeEntry('labels.json');
	});
	it('renames a data file’s own labels in every language with it', async () => {
		await file(root, 'orders.json', '[]');
		await file(root, 'orders.labels.json', '{}');
		await file(root, 'labels.json', '{}');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.rename('f', 'orders.json', 'sales.json');
		const names: string[] = [];
		for await (const n of root.keys()) names.push(n);
		expect(names.sort()).toEqual([
			'labels.json',
			'sales.json',
			'sales.labels.json'
		]);
	});
	it('writes hints beside a folder file, only when they changed', async () => {
		await file(root, 'orders.json', '[]');
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'ws',
			handle: root,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'f', path: 'orders.json' });
		expect(await ws.saveSidecar('hints', '')).toBe('unchanged');
		expect(await ws.saveSidecar('hints', '{"id":{}}')).toBe('saved');
		expect(await readText(await root.getFileHandle('orders.hints.json'))).toBe(
			'{"id":{}}'
		);
		expect(await ws.saveSidecar('hints', '{"id":{}}')).toBe('unchanged');
		expect(await ws.saveSidecar('labels:cs', '{"id":"Číslo"}')).toBe('saved');
		expect(
			await readText(await root.getFileHandle('orders.cs.labels.json'))
		).toBe('{"id":"Číslo"}');
		expect(await ws.saveSidecar('labels:cs', '{"id":"Číslo"}')).toBe(
			'unchanged'
		);
	});
	it('a single file without a hints file needs one picked first', async () => {
		const data = await file(root, 'a.json', '{}');
		await putEntry({
			id: 'a',
			kind: 'file',
			name: 'a.json',
			handle: data,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'a' });
		expect(await ws.saveSidecar('hints', '{"x":{}}')).toBe('needs-pick');
		expect(await ws.saveSidecar('css', '  ')).toBe('unchanged');
		expect(await ws.saveSidecar('labels:de', '{"x":"X"}')).toBe('needs-pick');
	});
	it('saves the data, and notices a change made on disk by something else', async () => {
		const data = await file(root, 'a.json', '{"v":1}');
		await putEntry({
			id: 'a',
			kind: 'file',
			name: 'a.json',
			handle: data,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'a' });
		await ws.saveData('{"v":2}');
		expect(await readText(data)).toBe('{"v":2}');
		// Its own write is not a change on disk.
		expect(await ws.changedOnDisk()).toBeUndefined();
		await new Promise((r) => setTimeout(r, 10));
		await file(root, 'a.json', '{"v":3}');
		expect((await ws.changedOnDisk())?.text).toBe('{"v":3}');
		expect(await ws.changedOnDisk()).toBeUndefined();
	});
	it('notices a line appended to a log, though the append leaves its modified time as it was', async () => {
		const log = await file(root, 'app.log', 'one\n');
		await putEntry({
			id: 'l',
			kind: 'file',
			name: 'app.log',
			handle: log,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'l' });
		const before = (await log.getFile()).lastModified;
		const w = await log.createWritable({ keepExistingData: true });
		await w.seek(4);
		await w.write('two\n');
		await w.close();
		// The browser's own file system keeps the time; a disk can too, within its resolution.
		expect((await log.getFile()).lastModified).toBe(before);
		expect((await ws.changedOnDisk())?.text).toBe('one\ntwo\n');
	});
	it('forgetting an entry drops it from the list and from storage, not from disk', async () => {
		const data = await file(root, 'a.json', '{}');
		await putEntry({
			id: 'a',
			kind: 'file',
			name: 'a.json',
			handle: data,
			openedAt: 1
		});
		const ws = new Workspace();
		await ws.init();
		await ws.load({ id: 'a' });
		await ws.forget('a');
		expect(ws.opened).toEqual([]);
		expect(ws.current).toBeUndefined();
		expect(await listEntries()).toEqual([]);
		expect(await readText(await root.getFileHandle('a.json'))).toBe('{}');
	});
});
