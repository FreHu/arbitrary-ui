// The browser's private file system (OPFS) hands out the same handles as a folder a reader
// picks, so folder logic runs here against it, without a picker.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
	listLevel,
	readFolderAui,
	readSidecars,
	readText,
	walkBelow,
	rewrite,
	type Level
} from './folder';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { utf16 } from '@arbitrary-ui/core/infer/binary-testing';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { freshFolder, writeFile as file, writeFiles } from './opfs-testing';
import {
	deleteEntry,
	findEntry,
	listEntries,
	putEntry,
	type Entry
} from './store';
import { readsOnce, Workspace, type Current } from './workspace.svelte';
import { install } from '@arbitrary-ui/core/plugins';
import { decks } from './test-plugin';

// Defines a plugin's files: read from their bytes, a companion beside them.
install(decks);

let root: FileSystemDirectoryHandle;

/** Takes an entry as stored, less the time it was opened. */
type Remembered<E> = E extends Entry ? Omit<E, 'openedAt'> : never;

/** Starts a workspace with `entry` remembered, as if opened before. */
async function workspaceWith(entry: Remembered<Entry>) {
	await putEntry({ ...entry, openedAt: 1 });
	const ws = new Workspace();
	await ws.init();
	return ws;
}

/** Starts a workspace with the folder `ws` remembered, as if opened before. */
const folderWorkspace = () =>
	workspaceWith({
		id: 'f',
		kind: 'folder',
		name: 'ws',
		handle: root
	});

/** Starts a workspace with `a.json` remembered as a single file, `a.aui.json` picked with it. */
async function fileWithOptions() {
	const data = await file(root, 'a.json', '{}');
	const auiOptions = await file(root, 'a.aui.json', '{"x":{}}');
	return workspaceWith({
		id: 'a',
		kind: 'file',
		name: 'a.json',
		handle: data,
		aui: auiOptions
	});
}

/** Returns the open file's text, when it changed on disk; `gone` once it isn't there. */
async function textOnDisk(ws: Workspace) {
	const fresh = await ws.changedOnDisk();
	return fresh === 'gone' ? fresh : fresh?.text;
}

/** Starts a workspace with one file `name` opened by itself, as its own entry, and loaded. */
async function openedFile(
	name: string,
	text: string | Uint8Array<ArrayBuffer>,
	id = 'a'
) {
	const handle = await file(root, name, text);
	const ws = await workspaceWith({
		id,
		kind: 'file',
		name,
		handle
	});
	await ws.load({ id });
	return { ws, handle };
}

/** Makes an empty folder `ws`, with nothing remembered. */
async function fresh() {
	root = await freshFolder('ws');
	for (const e of await listEntries()) await deleteEntry(e.id);
}

describe('a folder', () => {
	beforeEach(fresh);

	/** Makes a project: data, code, dependencies, git's store, and `.gitignore` files at two levels. */
	async function project() {
		await file(root, 'orders.json', '[]');
		await file(root, 'app.js', '');
		await file(root, 'debug.log', '');
		await file(root, '.gitignore', 'node_modules/\n*.log\n');
		const sub = await root.getDirectoryHandle('exports', { create: true });
		await file(sub, 'customers.json', '[]');
		await file(sub, 'keep.log', '');
		await file(sub, '.gitignore', '!keep.log\n');
		const deps = await root.getDirectoryHandle('node_modules', {
			create: true
		});
		const lib = await deps.getDirectoryHandle('lib', { create: true });
		await file(lib, 'package.json', '{}');
		await file(deps, '.gitignore', 'lib/\n');
		const git = await root.getDirectoryHandle('.git', { create: true });
		await file(git, 'HEAD', '');
		return sub;
	}

	/** Walks below `path` of the folder, collecting each level's paths and what it left out. */
	async function walked(path: string) {
		const listed: string[] = [];
		const w = {
			level: (_: string, l: Level) =>
				listed.push(...l.files.map((f) => f.path), ...l.dirs),
			skipped: [] as string[],
			unlisted: [],
			stopped: () => false
		};
		await walkBelow(root, path, w);
		return { listed: listed.sort(), skipped: w.skipped.sort() };
	}

	it('lists what it holds itself, every file and subfolder: dependencies and dot folders too', async () => {
		const sub = await project();
		const level = await listLevel(root, '');
		expect(level.files.map((f) => f.path)).toEqual([
			'.gitignore',
			'app.js',
			'debug.log',
			'orders.json'
		]);
		expect(level.dirs.sort()).toEqual(['.git', 'exports', 'node_modules']);
		const inSub = await listLevel(sub, 'exports');
		expect(inSub.files.map((f) => f.path)).toContain('exports/customers.json');
		expect(await inSub.files[0].dir.isSameEntry(sub)).toBe(true);
	});

	it('walks every folder below, but not into .git or what .gitignore files leave out, the nearest one deciding', async () => {
		await project();
		const { listed, skipped } = await walked('');
		expect(skipped).toEqual(['.git', 'debug.log', 'node_modules']);
		expect(listed).toContain('exports/keep.log');
		expect(listed).not.toContain('node_modules/lib');
		expect(listed).not.toContain('.git/HEAD');
	});

	it('walks a folder .gitignore leaves out by its own rules only, when asked for it', async () => {
		await project();
		const { listed, skipped } = await walked('node_modules');
		expect(listed).toEqual(['node_modules/.gitignore', 'node_modules/lib']);
		expect(skipped).toEqual(['node_modules/lib']);
	});

	it('lists a folder a folder at a time: its own files first, a subfolder when shown, every file below for its tree', async () => {
		await project();
		const ws = await folderWorkspace();
		const paths = () => ws.opened[0].files?.map((f) => f.path).sort();
		expect(paths()).toEqual([
			'.gitignore',
			'app.js',
			'debug.log',
			'orders.json'
		]);
		expect(ws.levelListed('f', 'exports')).toBe(false);
		await ws.ensureLevel('f', 'node_modules');
		expect(ws.opened[0].dirs).toContain('node_modules/lib');
		await ws.ensureTree('f', '');
		expect(paths()).toContain('exports/customers.json');
		expect(paths()).not.toContain('node_modules/lib/package.json');
		expect(ws.treeOf('f', 'exports')).toEqual({
			at: '',
			tree: expect.objectContaining({ done: true, seen: 7 })
		});
		// Below a folder the tree left out, a tree of its own.
		expect(ws.treeOf('f', 'node_modules')).toBeUndefined();
	});
	it('reads and writes the aui file and CSS beside a data file, nothing of another file’s', async () => {
		await file(root, 'orders.json', '[]');
		await file(root, 'orders.aui.json', '{"a":{}}');
		await file(root, 'other.aui.json', '{}');
		expect(await readSidecars(root, 'orders.json')).toEqual({
			auiText: '{"a":{}}',
			css: undefined,
			schemaFiles: {}
		});
		const { css } = sidecarNames('orders.json');
		await rewrite({ dir: root, name: css }, () => '.au-td { color: red }');
		expect(await readText(await root.getFileHandle('orders.css'))).toBe(
			'.au-td { color: red }'
		);
	});
	it.each([
		['UTF-16', utf16],
		[
			'a Windows code page',
			(text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))
		]
	])('reads an aui file and its folder’s saved in %s', async (_, bytes) => {
		const text = '{"size":{"label":"Größe für Käufer","mask":true}}';
		await file(root, 'orders.json', '[]');
		await file(root, 'orders.aui.json', bytes(text));
		await file(root, 'aui.json', bytes(text));
		expect((await readSidecars(root, 'orders.json')).auiText).toBe(text);
		expect(await readFolderAui(root, 'orders.json')).toEqual([
			{ path: 'aui.json', text }
		]);
		const { was } = await rewrite({ dir: root, name: 'aui.json' }, () => text);
		expect(was).toBe(text);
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
		expect(read.schemaPath).toBe('schemas/orders.json');
	});
	it('clearing options that were never saved leaves no empty file', async () => {
		await rewrite({ dir: root, name: 'orders.aui.json' }, () => '  ');
		await expect(root.getFileHandle('orders.aui.json')).rejects.toThrow();
	});
});

describe('remembered entries', () => {
	beforeEach(fresh);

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
	beforeEach(fresh);

	it("reads a file by its path relative to the open file, within its folder: a dataset's clips", async () => {
		const voice = await root.getDirectoryHandle('voice', { create: true });
		await file(voice, 'validated.tsv', 'path\tsentence\nclips/a.mp3\tAhoj\n');
		const clips = await voice.getDirectoryHandle('clips', { create: true });
		await file(clips, 'a.mp3', 'ID3');
		const ws = await folderWorkspace();
		await ws.load({ id: 'f', path: 'voice/validated.tsv' });
		expect(await (await ws.fileBeside('clips/a.mp3'))?.text()).toBe('ID3');
		expect(await ws.fileBeside('clips/none.mp3')).toBeUndefined();
	});
	it('reads up with .. and from the root with /, never above the opened folder', async () => {
		const docs = await root.getDirectoryHandle('docs', { create: true });
		await file(docs, 'links.md', '# Links\n');
		const assets = await root.getDirectoryHandle('assets', { create: true });
		await file(assets, 'logo.png', 'PNG');
		const ws = await folderWorkspace();
		await ws.load({ id: 'f', path: 'docs/links.md' });
		expect(await (await ws.fileBeside('../assets/logo.png'))?.text()).toBe(
			'PNG'
		);
		expect(await (await ws.fileBeside('/assets/logo.png'))?.text()).toBe('PNG');
		expect(await ws.fileBeside('../../assets/logo.png')).toBeUndefined();
	});
	it('lists the files at and below the open file’s folder a markdown file can show in place', async () => {
		const docs = await root.getDirectoryHandle('docs', { create: true });
		await file(docs, 'report.md', '# Report\n');
		await file(docs, 'timings.csv', 'ms\n1\n');
		const data = await docs.getDirectoryHandle('data', { create: true });
		await file(data, 'orders.json', '[]');
		await file(root, 'far.csv', 'a\n1\n');
		const ws = await folderWorkspace();
		await ws.load({ id: 'f', path: 'docs/report.md' });
		expect(await ws.filesBeside()).toEqual([
			'report.md',
			'timings.csv',
			'data/orders.json'
		]);
	});
	it("reads what a folder table's data names as an open file's links read, without opening a file", async () => {
		const docs = await root.getDirectoryHandle('docs', { create: true });
		const notes = await docs.getDirectoryHandle('notes', { create: true });
		await file(notes, 'b.png', 'B');
		await file(root, 'Logo.PNG', 'PNG');
		const ws = await folderWorkspace();
		expect(
			await (await ws.fileFrom('f', 'docs', './notes/b.png'))?.text()
		).toBe('B');
		expect(await (await ws.fileFrom('f', 'docs', '../logo.png'))?.text()).toBe(
			'PNG'
		);
		expect(await (await ws.fileFrom('f', 'docs', '/Logo.PNG'))?.text()).toBe(
			'PNG'
		);
		expect(await ws.fileFrom('f', 'docs', '../../Logo.PNG')).toBeUndefined();
		expect(await ws.fileFrom('nowhere', 'docs', 'notes/b.png')).toBeUndefined();
	});
	it('finds what a link names in any letter case, and every one where several differ only in it', async () => {
		// The private file system tells case apart, as Linux's disks do.
		const docs = await root.getDirectoryHandle('Docs', { create: true });
		await file(docs, 'setup.md', '# Setup\n');
		await file(root, 'README.md', '# A\n');
		await file(root, 'readme.md', '# B\n');
		await file(root, 'logo.PNG', 'PNG');
		const ws = await folderWorkspace();
		expect(await ws.inFolder('f', 'docs/SETUP.md')).toEqual({
			path: 'Docs/setup.md'
		});
		expect(await ws.inFolder('f', 'readme.md')).toEqual({ path: 'readme.md' });
		expect(await ws.inFolder('f', 'Readme.md')).toEqual({
			several: ['README.md', 'readme.md']
		});
		expect(await ws.inFolder('f', 'nowhere.md')).toBeUndefined();
		await ws.load({ id: 'f', path: 'Docs/setup.md' });
		expect(await (await ws.fileBeside('../LOGO.png'))?.text()).toBe('PNG');
		expect(await ws.fileBeside('../Readme.md')).toBeUndefined();
	});
	it('tells what a link leads to: a file of any kind, a folder, or nothing', async () => {
		const docs = await root.getDirectoryHandle('docs', { create: true });
		await file(docs, 'links.md', '# Links\n');
		await file(root, 'LICENSE', 'MIT');
		const ws = await folderWorkspace();
		expect(await ws.kindAt('f', 'LICENSE')).toEqual({
			kind: 'file',
			writable: true
		});
		expect((await ws.kindAt('f', 'docs')).kind).toBe('folder');
		expect((await ws.kindAt('f', '')).kind).toBe('folder');
		expect(await ws.kindAt('f', 'docs/nowhere.md')).toEqual({
			writable: true
		});
		expect(await ws.create('f', 'docs', 'nowhere.md', 'file')).toBe(
			'docs/nowhere.md'
		);
		expect(ws.opened[0].files?.some((f) => f.path === 'docs/nowhere.md')).toBe(
			true
		);
	});
	it("opens a plugin's file as its document, with the companion beside it joined", async () => {
		await file(root, 'intro.deck', 'DECK');
		await file(root, 'intro.notes', 'Speak slowly');
		const ws = await folderWorkspace();
		const loaded = await ws.load({ id: 'f', path: 'intro.deck' });
		expect(JSON.parse(loaded!.text)).toEqual({
			deck: 'intro.deck',
			bytes: 4,
			notes: 'Speak slowly'
		});
	});
	it('lists a remembered folder and opens a file in it with its options and CSS', async () => {
		await file(root, 'orders.json', '[1]');
		await file(root, 'orders.aui.json', '{"id":{}}');
		await file(root, 'orders.css', 'td{}');
		const ws = await folderWorkspace();
		expect(ws.opened[0]).toMatchObject({ access: 'granted' });
		expect(ws.opened[0].files?.map((f) => f.path)).toEqual([
			'orders.aui.json',
			'orders.css',
			'orders.json'
		]);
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
			auiText: '{"id":{}}',
			css: 'td{}',
			schemaFiles: {},
			folderAui: []
		});
		expect(ws.current).toEqual({ id: 'f', path: 'orders.json' });
	});
	it('a remembered folder gone from disk is listed as failed, and the others still are', async () => {
		const gone = await root.getDirectoryHandle('gone', { create: true });
		const kept = await root.getDirectoryHandle('kept', { create: true });
		await file(kept, 'orders.json', '[]');
		await putEntry({
			id: 'g',
			kind: 'folder',
			name: 'gone',
			handle: gone,
			openedAt: 2
		});
		await root.removeEntry('gone', { recursive: true });
		const ws = await workspaceWith({
			id: 'k',
			kind: 'folder',
			name: 'kept',
			handle: kept
		});
		const byId = Object.fromEntries(ws.opened.map((o) => [o.entry.id, o]));
		expect(byId.g).toMatchObject({ failed: expect.any(String), gone: true });
		expect(byId.k.files?.map((f) => f.path)).toEqual(['orders.json']);
		// Clicked, as a drive left unplugged: still gone, which the page says.
		expect(await ws.reconnect('g')).toMatchObject({ gone: true });
	});

	it('a subfolder the system won’t list is left out and named, and the rest is listed', async () => {
		await file(root, 'orders.json', '[]');
		await root.getDirectoryHandle('My Music', { create: true });
		const proto = FileSystemDirectoryHandle.prototype;
		const values = proto.values;
		proto.values = function (this: FileSystemDirectoryHandle) {
			if (this.name === 'My Music')
				throw new DOMException('Refused', 'NotAllowedError');
			return values.call(this);
		};
		try {
			const ws = await workspaceWith({
				id: 'f',
				kind: 'folder',
				name: 'ws',
				handle: root
			});
			await ws.ensureTree('f', '');
			expect(ws.opened[0].failed).toBeUndefined();
			expect(ws.opened[0].files?.map((f) => f.path)).toEqual(['orders.json']);
			expect(ws.opened[0].unlisted).toEqual([
				{ name: 'My Music', error: 'Refused' }
			]);
			expect(ws.treeOf('f', '')?.tree.done).toBe(true);
			// Shown by itself, it lists as empty, and says why.
			await ws.ensureLevel('f', 'My Music');
			expect(ws.levelListed('f', 'My Music')).toBe(true);
			expect(ws.opened[0].unlisted).toEqual([
				{ name: 'My Music', error: 'Refused' }
			]);
		} finally {
			proto.values = values;
		}
	});

	it('a theme deleted since the folder was listed is left out, the others still read', async () => {
		await file(root, 'a.theme.css', '/* A */ & {}');
		await file(root, 'b.theme.css', '/* B */ & {}');
		const ws = await folderWorkspace();
		await root.removeEntry('a.theme.css');
		await ws.refreshThemes();
		expect(ws.themes.map((t) => t.name)).toEqual(['B']);
	});

	it('reads a folder’s own .theme.css files as themes, named and read afresh, not its subfolders’', async () => {
		await file(root, 'orders.json', '[]');
		await file(root, 'ocean.theme.css', '/* Ocean: deep blues. */ & {}');
		const sub = await root.getDirectoryHandle('looks', { create: true });
		await file(sub, 'forest.theme.css', '/* Forest */ & {}');
		const ws = await folderWorkspace();
		expect(ws.themes).toMatchObject([
			{ id: 'folder:f:ocean.theme.css', name: 'Ocean' }
		]);
		await file(
			root,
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
			const ws = await workspaceWith({
				id: 'a',
				kind: 'file',
				name: 'a.json',
				handle: data
			});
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
	it('saves data in the encoding it was read as; what it can’t hold, only once the reader chooses UTF-8', async () => {
		const table = new TextDecoder('windows-1250').decode(
			Uint8Array.from({ length: 256 }, (_, i) => i)
		);
		const cp1250 = (s: string) =>
			Uint8Array.from([...s], (c) => table.indexOf(c));
		const { ws, handle: data } = await openedFile(
			'a.csv',
			cp1250('jméno\nŽofie\n')
		);
		ws.readAs('windows-1250');
		const bytes = async () =>
			new Uint8Array(await (await data.getFile()).arrayBuffer());

		expect(await ws.saveData('jméno\nŽofie\nŠárka\n')).toMatchObject({
			written: []
		});
		expect(await bytes()).toEqual(cp1250('jméno\nŽofie\nŠárka\n'));

		const beyond = 'jméno\nŽofie\nŠárka\n日本\n';
		expect(await ws.saveData(beyond)).toEqual({
			missing: '日',
			at: beyond.indexOf('日'),
			encoding: 'windows-1250'
		});
		expect(await bytes()).toEqual(cp1250('jméno\nŽofie\nŠárka\n'));

		// A CSV gets the mark Excel tells UTF-8 by, and stays UTF-8.
		expect(await ws.saveData(beyond, true)).toMatchObject({
			file: { decoded: { encoding: 'utf-8', by: 'bom' } }
		});
		const marked = new TextDecoder('utf-8', { ignoreBOM: true });
		expect(marked.decode(await bytes())).toBe(`\ufeff${beyond}`);
		await ws.saveData(`${beyond}語\n`);
		expect(marked.decode(await bytes())).toBe(`\ufeff${beyond}語\n`);
	});
	it('saves a character the encoding lacks with JSON’s escape, the rest of the bytes as they were', async () => {
		const { ws, handle: data } = await openedFile(
			'a.json',
			Uint8Array.from([0x22, 0xe9, 0x22])
		);
		ws.readAs('windows-1252');
		expect(await ws.saveData('"éř"')).toMatchObject({
			file: { decoded: { text: '"é\\u0159"', encoding: 'windows-1252' } },
			written: [{ char: 'ř', as: '\\u0159' }]
		});
		expect([
			...new Uint8Array(await (await data.getFile()).arrayBuffer())
		]).toEqual([0x22, 0xe9, ...new TextEncoder().encode('\\u0159"')]);
	});
	it('reads a file’s own aui file, and the aui.json in its folder only', async () => {
		const opfs = await navigator.storage.getDirectory();
		// Above the opened folder: never read.
		await file(opfs, 'aui.json', '{"id":{"label":"Outside"}}');
		await file(root, 'aui.json', '{"id":{"label":"Id"}}');
		const year = await root.getDirectoryHandle('2026', { create: true });
		const q3 = await year.getDirectoryHandle('q3', { create: true });
		await file(q3, 'orders.json', '[]');
		await file(q3, 'orders.aui.json', '{"$[].id":{"label":{"cs":"Číslo"}}}');
		await file(q3, 'aui.json', '{"id":{"label":{"cs":"Kód"}}}');
		const ws = await folderWorkspace();
		// The aui files open as files of their own, and still apply to the data.
		await ws.ensureTree('f', '');
		expect(ws.opened[0].files?.map((f) => f.path).sort()).toEqual([
			'2026/q3/aui.json',
			'2026/q3/orders.aui.json',
			'2026/q3/orders.json',
			'aui.json'
		]);
		const read = await ws.load({ id: 'f', path: '2026/q3/orders.json' });
		expect(read?.auiText).toBe('{"$[].id":{"label":{"cs":"Číslo"}}}');
		expect(read?.folderAui).toEqual([
			{ path: '2026/q3/aui.json', text: '{"id":{"label":{"cs":"Kód"}}}' }
		]);
		await opfs.removeEntry('aui.json');
	});
	it('writes the aui.json of the open file’s folder, for Save view’s edits into its entries', async () => {
		const q3 = await root.getDirectoryHandle('q3', { create: true });
		await file(q3, 'statement.csv', 'a\n1\n');
		const read = '{"$":{"files":[{"$":{"match":"*.csv"}}]}}';
		await file(q3, 'aui.json', read);
		const ws = await folderWorkspace();
		await ws.ensureTree('f', '');
		await ws.load({ id: 'f', path: 'q3/statement.csv' });
		const edit = {
			pattern: 'a',
			option: 'label',
			value: 'A',
			entry: 0
		} as const;
		const onDisk = async () =>
			JSON.parse(await readText(await q3.getFileHandle('aui.json'))) as unknown;
		expect(await ws.editFolderAui([edit], read)).toMatchObject({
			written: expect.stringContaining('"label": "A"') as string
		});
		const made = { $: { match: '*.csv' }, a: { label: 'A' } };
		expect(await onDisk()).toEqual({ $: { files: [made] } });
		// An entry gone meanwhile takes no edits, and nothing else is written over.
		await file(q3, 'aui.json', '{"$":{"files":[{"$":{"match":"*.json"}}]}}');
		expect(await ws.editFolderAui([edit], read)).toEqual({ refused: 'file' });
		expect(await onDisk()).toEqual({
			$: { files: [{ $: { match: '*.json' } }] }
		});
	});

	it('renames a data file’s own aui file with it, not its folder’s', async () => {
		await file(root, 'orders.json', '[]');
		await file(root, 'orders.aui.json', '{}');
		await file(root, 'aui.json', '{}');
		const ws = await folderWorkspace();
		await ws.rename('f', 'orders.json', 'sales.json');
		const names: string[] = [];
		for await (const n of root.keys()) names.push(n);
		expect(names.sort()).toEqual(['aui.json', 'sales.aui.json', 'sales.json']);
	});
	it('renaming in a subfolder gone since it was listed fails, and lists the folder again', async () => {
		const sub = await root.getDirectoryHandle('exports', { create: true });
		await file(sub, 'orders.json', '[]');
		const ws = await folderWorkspace();
		await ws.ensureLevel('f', 'exports');
		expect(ws.opened[0].files?.map((f) => f.path)).toEqual([
			'exports/orders.json'
		]);
		await root.removeEntry('exports', { recursive: true });
		await expect(
			ws.rename('f', 'exports/orders.json', 'sales.json')
		).rejects.toThrow();
		expect(ws.opened[0].files).toEqual([]);
	});
	it('reads files picked in a folder to compare, each with its own aui file and their folder’s', async () => {
		await file(root, 'aui.json', '{"above":{}}');
		const sub = await root.getDirectoryHandle('exports', { create: true });
		await file(sub, 'aui.json', '{"total":{}}');
		await file(sub, 'a.json', '[1]');
		await file(sub, 'a.aui.json', '{"id":{}}');
		await file(sub, 'b.json', '[2]');
		await file(sub, 'c.json', '[3]');
		const ws = await folderWorkspace();
		await ws.ensureLevel('f', 'exports');
		const { read, unreadable, folderAui } = await ws.readPaths('f', [
			'exports/a.json',
			'exports/b.json'
		]);
		expect(read.map((r) => r.name).sort()).toEqual([
			'a.aui.json',
			'a.json',
			'b.json'
		]);
		expect(unreadable).toEqual([]);
		expect(folderAui.map((a) => a.text)).toEqual(['{"total":{}}']);
	});
	it('duplicates a file byte for byte beside it, its options along', async () => {
		const bytes = new Uint8Array([0, 255, 10, 13, 128]);
		await file(root, 'clip.json', bytes);
		await file(root, 'clip.aui.json', '{"a":{}}');
		const ws = await folderWorkspace();
		expect(await ws.duplicate('f', 'clip.json')).toBe('clip copy.json');
		const copy = await (await root.getFileHandle('clip copy.json')).getFile();
		expect(new Uint8Array(await copy.arrayBuffer())).toEqual(bytes);
		expect(await readText(await root.getFileHandle('clip copy.aui.json'))).toBe(
			'{"a":{}}'
		);
	});
	it('lists a folder again for what changed on disk outside the page', async () => {
		await file(root, 'a.json', '[]');
		const ws = await folderWorkspace();
		await file(root, 'b.json', '[]');
		await root.removeEntry('a.json');
		await ws.refresh('f');
		expect(ws.opened[0].files?.map((f) => f.path)).toEqual(['b.json']);
	});
	it('a single file without an aui file needs one picked first', async () => {
		const { ws } = await openedFile('a.json', '{}');
		expect(await ws.saveSidecar('schema', '{}')).toBe('needs-pick');
		expect(await ws.saveSidecar('aui', '{"x":{}}')).toBe('needs-pick');
		expect(await ws.saveSidecar('css', '  ')).toBe('unchanged');
	});
	it('saves the data, and notices a change made on disk by something else', async () => {
		const { ws, handle: data } = await openedFile('a.json', '{"v":1}');
		await ws.saveData('{"v":2}');
		expect(await readText(data)).toBe('{"v":2}');
		// Its own write is not a change on disk.
		expect(await ws.changedOnDisk()).toBeUndefined();
		await new Promise((r) => setTimeout(r, 10));
		await file(root, 'a.json', '{"v":3}');
		expect(await textOnDisk(ws)).toBe('{"v":3}');
		expect(await ws.changedOnDisk()).toBeUndefined();
	});
	it('notices a line appended to a log, though the append leaves its modified time as it was', async () => {
		const { ws, handle: log } = await openedFile('app.log', 'one\n', 'l');
		const before = (await log.getFile()).lastModified;
		const w = await log.createWritable({ keepExistingData: true });
		await w.seek(4);
		await w.write('two\n');
		await w.close();
		// The browser's own file system keeps the time; a disk can too, within its resolution.
		expect((await log.getFile()).lastModified).toBe(before);
		expect(await textOnDisk(ws)).toBe('one\ntwo\n');
	});
	it('says the open file is gone once it is deleted, not that it is unchanged', async () => {
		const { ws } = await openedFile('a.json', '{}');
		await root.removeEntry('a.json');
		expect(await ws.changedOnDisk()).toBe('gone');
	});
	it('forgetting an entry drops it from the list and from storage, not from disk', async () => {
		const { ws } = await openedFile('a.json', '{}');
		await ws.forget('a');
		expect(ws.opened).toEqual([]);
		expect(ws.current).toBeUndefined();
		expect(await listEntries()).toEqual([]);
		expect(await readText(await root.getFileHandle('a.json'))).toBe('{}');
	});
});

describe('a single file with its options picked', () => {
	let ws: Workspace;
	beforeAll(async () => {
		await fresh();
		ws = await fileWithOptions();
	});

	it('opens a single file with the options picked along with it', async () => {
		expect(await ws.load({ id: 'a' })).toEqual({
			text: '{}',
			file: expect.objectContaining({
				decoded: {
					text: '{}',
					encoding: 'utf-8',
					by: 'utf-8'
				}
			}),
			auiText: '{"x":{}}',
			css: undefined
		});
	});
	// Last: it deletes the options.
	it('opens a single file whose remembered options are gone without them, naming what was left out', async () => {
		await root.removeEntry('a.aui.json');
		const loaded = await ws.load({ id: 'a' });
		expect(loaded?.text).toBe('{}');
		expect(loaded?.auiText).toBeUndefined();
		expect(loaded?.unreadable?.map((u) => u.name)).toEqual(['a.aui.json']);
	});
});

describe('a folder file’s sidecars', () => {
	let ws: Workspace;
	beforeAll(async () => {
		await fresh();
		await file(root, 'orders.json', '[]');
		ws = await folderWorkspace();
		await ws.load({ id: 'f', path: 'orders.json' });
	});

	it('writes options beside a folder file, only when they changed', async () => {
		expect(await ws.saveSidecar('aui', '')).toBe('unchanged');
		expect(await ws.saveSidecar('aui', '{"id":{}}')).toBe('saved');
		expect(await readText(await root.getFileHandle('orders.aui.json'))).toBe(
			'{"id":{}}'
		);
		expect(await ws.saveSidecar('aui', '{"id":{}}')).toBe('unchanged');
	});
	it('writes a schema beside a folder file, where opening it again reads it', async () => {
		expect(await ws.saveSidecar('schema', '{"type":"array"}')).toBe('saved');
		expect(await readText(await root.getFileHandle('orders.schema.json'))).toBe(
			'{"type":"array"}'
		);
		expect((await ws.load({ id: 'f', path: 'orders.json' }))?.schema).toBe(
			'{"type":"array"}'
		);
	});
	it('writes a change to a schema many files share for the open file alone', async () => {
		const shared = '{"type":"array"}';
		await file(root, 'may.csv', 'id\n1\n');
		await file(root, 'shared.json', shared);
		await file(
			root,
			'aui.json',
			'{"$":{"files":[{"$":{"match":"*.csv","schema":"shared.json"}}]}}'
		);
		const at = { id: 'f', path: 'may.csv' };
		expect(await ws.load(at)).toMatchObject({
			schema: shared,
			schemaPath: 'shared.json'
		});
		expect(await ws.saveSidecar('schema', '{"title":"Mine"}')).toBe('saved');
		expect(await readText(await root.getFileHandle('shared.json'))).toBe(
			shared
		);
		expect(await ws.load(at)).toMatchObject({
			schema: '{"title":"Mine"}',
			schemaPath: 'may.schema.json'
		});
	});
});

type Pickers = Pick<
	Window,
	'showOpenFilePicker' | 'showSaveFilePicker' | 'showDirectoryPicker'
>;

/**
 * Answers the browser's pickers with `stubs` while `run` runs, as a reader would: a picker opens
 * a dialog of the system's, which no test can click through, but what it hands back is the same
 * kind of handle the private file system gives.
 */
async function withPickers(stubs: Partial<Pickers>, run: () => Promise<void>) {
	const w = window as unknown as Pickers;
	const kept: Partial<Pickers> = {};
	for (const k of Object.keys(stubs) as (keyof Pickers)[]) {
		Object.assign(kept, { [k]: w[k] });
		Object.assign(w, { [k]: stubs[k] });
	}
	try {
		await run();
	} finally {
		Object.assign(w, kept);
	}
}

/** Gives the edit that leaves the field `pattern` out of a comparison. */
const without = (pattern: string): AuiEdit[] => [
	{ pattern, option: 'compare', value: false }
];

const cancelled = () =>
	Promise.reject(new DOMException('The user aborted a request.', 'AbortError'));

/** Picks `handles` in a new workspace's file picker, then checks what it gave with `check`. */
async function picking(
	handles: FileSystemFileHandle[],
	check: (
		ws: Workspace,
		r: Awaited<ReturnType<Workspace['pickFiles']>>
	) => Promise<void>
) {
	const ws = new Workspace();
	await ws.init();
	await withPickers({ showOpenFilePicker: async () => handles }, async () =>
		check(ws, await ws.pickFiles())
	);
}

/** Checks that picking `handles` keeps none of them, and gives them all to read once. */
const readOnce = (handles: FileSystemFileHandle[]) =>
	picking(handles, async (ws, { picked, once }) => {
		expect(picked).toEqual([]);
		expect(once).toEqual(handles);
		expect(ws.opened).toEqual([]);
	});

describe('the pickers', () => {
	beforeEach(fresh);

	it('picking a folder’s aui.json with a data file remembers none, and gives them all to read once, as a drop', async () => {
		const handles = [
			await file(root, 'statement-2026-12.csv', 'a\n1\n'),
			await file(root, 'aui.json', '{"a":{}}')
		];
		await readOnce(handles);
	});

	it('picking files remembers each data file with the aui file and CSS picked along with it', async () => {
		const handles = [
			await file(root, 'orders.json', '[1]'),
			await file(root, 'orders.aui.json', '{"a":{}}'),
			await file(root, 'orders.css', 'body {}'),
			await file(root, 'customers.json', '[2]')
		];
		await picking(handles, async (ws, { picked }) => {
			// The data files, in the order picked; what goes with one isn't an entry of its own.
			expect(ws.opened.map((o) => o.entry.name)).toEqual(
				expect.arrayContaining(['orders.json', 'customers.json'])
			);
			expect(picked).toHaveLength(2);
			expect(await ws.load(picked[0])).toMatchObject({
				text: '[1]',
				auiText: '{"a":{}}',
				css: 'body {}'
			});
			// Another file's options don't go with it.
			expect(await ws.load(picked[1])).toMatchObject({
				text: '[2]',
				auiText: undefined,
				css: undefined
			});
		});
		expect((await listEntries()).map((e) => e.name).sort()).toEqual([
			'customers.json',
			'orders.json'
		]);
	});

	it('gives files it can’t all keep to read once, a text or an archive among them, so none is passed over', async () => {
		const handles = [
			await file(root, 'orders.json', '[1]'),
			await file(root, 'token.txt', 'x'),
			await file(root, 'logs.zip', 'x')
		];
		await readOnce(handles);
		const read = (...names: string[]) =>
			readsOnce(names.map((name) => ({ name })));
		expect(read('a.json', 'a.aui.json', 'a.css', 'a.schema.json')).toBe(false);
		expect(read('a.json', 'b.json', 'rules.aui.json')).toBe(false);
		// Options of no file among them apply only to files read together.
		expect(read('a.json', 'rules.aui.json')).toBe(true);
		expect(read('a.aui.json')).toBe(true);
		expect(read('a.css')).toBe(true);
	});

	it('a cancelled pick opens nothing', async () => {
		const ws = new Workspace();
		await ws.init();
		await withPickers({ showOpenFilePicker: cancelled }, async () => {
			expect(await ws.pickFiles()).toEqual({ picked: [] });
			expect(await ws.pickFolder()).toBeUndefined();
		});
		expect(await listEntries()).toEqual([]);
	});

	it('saving options a single file has none of asks where, writes there, and remembers it for the next visit', async () => {
		const { ws } = await openedFile('a.json', '{}');
		let suggested: string | undefined;
		await withPickers(
			{
				showSaveFilePicker: async (options) => {
					suggested = options?.suggestedName;
					return file(root, 'a.aui.json', '');
				}
			},
			async () => {
				expect(await ws.pickSidecar('aui', '{"x":{}}')).toBe(true);
			}
		);
		expect(suggested).toBe('a.aui.json');
		expect(await readText(await root.getFileHandle('a.aui.json'))).toBe(
			'{"x":{}}'
		);
		// The next visit reads it with the data, unasked.
		const again = new Workspace();
		await again.init();
		expect((await again.load({ id: 'a' }))?.auiText).toBe('{"x":{}}');
		// And a save from now on writes it in place.
		expect(await again.saveSidecar('aui', '{"y":{}}')).not.toBe('needs-pick');
		expect(await readText(await root.getFileHandle('a.aui.json'))).toBe(
			'{"y":{}}'
		);
	});

	it.each([
		['aui', 'b.json', 'b.aui.json'],
		['css', 'b', 'b.css'],
		['schema', 'b.json', 'b.schema.json']
	] as const)(
		'a name for the %s picked without its ending, %s, gets it',
		async (kind, picked, name) => {
			const { ws } = await openedFile('a.json', '{}');
			const suggested: (string | undefined)[] = [];
			await withPickers(
				{
					showSaveFilePicker: async (o) => {
						suggested.push(o?.suggestedName);
						return file(root, suggested.length > 1 ? name : picked, '');
					}
				},
				async () => {
					expect(await ws.pickSidecar(kind, '{}')).toBe(true);
				}
			);
			expect(suggested).toEqual([sidecarNames('a.json')[kind], name]);
			expect(await readText(await root.getFileHandle(name))).toBe('{}');
			expect(await readText(await root.getFileHandle(picked))).toBe('');
		}
	);

	it('a file picked again by itself keeps the files remembered beside it, and takes one picked with it', async () => {
		await writeFiles(root, {
			'p.csv': 'a\n1\n',
			'p.aui.json': '{"a":{}}',
			'p.css': '.a {}'
		});
		const data = await root.getFileHandle('p.csv');
		const aui = await root.getFileHandle('p.aui.json');
		const css = await root.getFileHandle('p.css');
		const ws = new Workspace();
		await ws.init();
		await ws.addFiles([data, aui]);
		await ws.addFiles([data]);
		const [at] = await ws.addFiles([data, css]);
		expect(await ws.load(at)).toMatchObject({
			auiText: '{"a":{}}',
			css: '.a {}'
		});
	});

	it('text no file holds saves as a new file where the reader picks, remembered as a file picked is', async () => {
		const ws = new Workspace();
		await ws.init();
		let suggested: string | undefined;
		let at: Awaited<ReturnType<Workspace['saveNew']>>;
		await withPickers(
			{
				showSaveFilePicker: async (options) => {
					suggested = options?.suggestedName;
					return file(root, 'pasted.json', '');
				}
			},
			async () => {
				at = await ws.saveNew('[{"city":"Brno"}]', 'data.json');
			}
		);
		expect(suggested).toBe('data.json');
		expect(await readText(await root.getFileHandle('pasted.json'))).toBe(
			'[{"city":"Brno"}]'
		);
		expect(at).toBeDefined();
		expect((await ws.load(at!))?.text).toBe('[{"city":"Brno"}]');
		expect((await listEntries()).map((e) => e.name)).toEqual(['pasted.json']);
	});

	it('a cancelled save as a new file remembers nothing', async () => {
		const ws = new Workspace();
		await ws.init();
		await withPickers({ showSaveFilePicker: cancelled }, async () => {
			expect(await ws.saveNew('[1]', 'data.json')).toBeUndefined();
		});
		expect(await listEntries()).toEqual([]);
	});

	it('a cancelled save writes nothing', async () => {
		const { ws } = await openedFile('a.json', '{}');
		await withPickers({ showSaveFilePicker: cancelled }, async () => {
			expect(await ws.pickSidecar('css', 'body {}')).toBe(false);
		});
		await expect(root.getFileHandle('a.css')).rejects.toThrow();
	});

	it('a file in a folder the browser guards is found out before a change, and its save says why', async () => {
		const { ws } = await openedFile('a.json', '{}');
		expect(await ws.saveRefusedHere()).toBeUndefined();
		const proto = FileSystemFileHandle.prototype;
		const create = proto.createWritable;
		proto.createWritable = async () => {
			throw new DOMException('An attempt was made…', 'SecurityError');
		};
		try {
			expect(await ws.saveRefusedHere()).toBe('a.json');
			await expect(ws.saveData('{"a":1}')).rejects.toThrow(
				t('files.writeBlocked', { name: 'a.json' })
			);
		} finally {
			proto.createWritable = create;
		}
		expect(await readText(await root.getFileHandle('a.json'))).toBe('{}');
	});

	it('options picked with the data but only readable are asked to be written, not picked again', async () => {
		const proto = FileSystemHandle.prototype;
		const query = proto.queryPermission;
		const request = proto.requestPermission;
		proto.queryPermission = async (d) =>
			d?.mode === 'readwrite' ? may : 'granted';
		let may: PermissionState = 'prompt';
		let answer: PermissionState = 'granted';
		proto.requestPermission = async () => (may = answer);
		const picker = async (): Promise<FileSystemFileHandle> => {
			throw new Error('the save picker opened');
		};
		try {
			const data = await file(root, 'a.json', '{}');
			const auiOptions = await file(root, 'a.aui.json', '{}');
			const ws = await workspaceWith({
				id: 'a',
				kind: 'file',
				name: 'a.json',
				handle: data,
				aui: auiOptions
			});
			await ws.load({ id: 'a' });
			await withPickers({ showSaveFilePicker: picker }, async () => {
				expect(await ws.pickSidecar('aui', '{"x":{}}')).toBe(true);
			});
			expect(await readText(auiOptions)).toBe('{"x":{}}');
			// Refused: then it asks where after all, and the reader cancels.
			may = 'prompt';
			answer = 'denied';
			await withPickers({ showSaveFilePicker: cancelled }, async () => {
				expect(await ws.pickSidecar('aui', '{"y":{}}')).toBe(false);
			});
			expect(await readText(auiOptions)).toBe('{"x":{}}');
		} finally {
			proto.queryPermission = query;
			proto.requestPermission = request;
		}
	});

	it('files picked together read their own aui files and the rules file picked with them, remembered for them', async () => {
		const handles = [
			await file(root, 'first.json', '{"a":1}'),
			await file(root, 'second.json', '{"a":2}'),
			await file(root, 'first.aui.json', '{"a":{"label":"A"}}'),
			await file(root, 'api-rules.aui.json', '{"a":{"compare":false}}')
		];
		await picking(handles, async (ws, { picked }) => {
			expect(picked).toHaveLength(2);
			expect(ws.rulesFor(picked)?.name).toBe('api-rules.aui.json');
			expect(ws.rulesFor([...picked].reverse())?.name).toBe(
				'api-rules.aui.json'
			);
			const { read } = await ws.readFiles(picked);
			expect(read.map((f) => f.name).sort()).toEqual([
				'api-rules.aui.json',
				'first.aui.json',
				'first.json',
				'second.json'
			]);
		});
	});

	it('Save view in files compared together asks where their rules go once, then writes there without asking', async () => {
		const handles = [
			await file(root, 'first.json', '{"a":1}'),
			await file(root, 'second.json', '{"a":2}')
		];
		const ws = new Workspace();
		await ws.init();
		const rules = await file(root, 'calls.aui.json', '');
		let asked = 0;
		await withPickers(
			{
				showOpenFilePicker: async () => handles,
				showSaveFilePicker: async () => {
					asked++;
					return rules;
				}
			},
			async () => {
				const { picked } = await ws.pickFiles();
				expect(
					await ws.saveComparisonRules(picked, without('a'), false)
				).toBeUndefined();
				expect(asked).toBe(0);
				expect(
					await ws.saveComparisonRules(picked, without('a'), true)
				).toEqual({ written: 'calls.aui.json' });
				expect(
					await ws.saveComparisonRules(picked, without('b'), false)
				).toEqual({ written: 'calls.aui.json' });
				expect(asked).toBe(1);
				expect(JSON.parse(await readText(rules))).toEqual({
					a: { compare: false },
					b: { compare: false }
				});
			}
		);
	});

	/**
	 * Opens `first.json` and `second.json` together, from the folder opened before when `inFolder`.
	 * The save picker first makes an empty `picked`, then takes the name it suggests, or is
	 * cancelled when `cancelAgain`; `run` gets the names it suggested.
	 */
	async function compareWithSaveAs(
		picked: string,
		{ inFolder = false, cancelAgain = false },
		run: (
			ws: Workspace,
			at: Current[],
			suggested: (string | undefined)[]
		) => Promise<void>
	) {
		const handles = [
			await file(root, 'first.json', '{"a":1}'),
			await file(root, 'second.json', '{"a":2}')
		];
		const ws = inFolder ? await folderWorkspace() : new Workspace();
		if (!inFolder) await ws.init();
		const suggested: (string | undefined)[] = [];
		await withPickers(
			{
				showOpenFilePicker: async () => handles,
				showSaveFilePicker: async (o) => {
					suggested.push(o?.suggestedName);
					if (cancelAgain && suggested.length > 1) return cancelled();
					const name = suggested.length === 1 ? picked : o?.suggestedName;
					return root.getFileHandle(name ?? '', { create: true });
				}
			},
			async () => run(ws, (await ws.pickFiles()).picked, suggested)
		);
	}

	/** Lists the names in the folder the files sit in. */
	async function namesInRoot() {
		const names: string[] = [];
		for await (const name of root.keys()) names.push(name);
		return names.sort();
	}

	it('a rules file named without .aui.json gets it, the file picked left as the browser emptied it', async () => {
		await compareWithSaveAs(
			'rules.json',
			{ inFolder: true },
			async (ws, at, suggested) => {
				expect(await ws.saveComparisonRules(at, without('a'), true)).toEqual({
					written: 'rules.aui.json'
				});
				expect(suggested).toEqual(['comparison-first-second.aui.json']);
				expect(await namesInRoot()).toEqual([
					'first.json',
					'rules.aui.json',
					'rules.json',
					'second.json'
				]);
				expect(
					JSON.parse(await readText(await root.getFileHandle('rules.aui.json')))
				).toEqual({ a: { compare: false } });
				// Remembered under its new name: the next save writes there without asking.
				expect(ws.rulesFor(at)?.name).toBe('rules.aui.json');
			}
		);
	});

	it('a rules file named without .aui.json that already exists keeps the rules of other comparisons', async () => {
		await file(
			root,
			'rules.aui.json',
			'{"other":{"compare":false,"label":"Other"}}'
		);
		await compareWithSaveAs('rules', { inFolder: true }, async (ws, at) => {
			expect(await ws.saveComparisonRules(at, without('a'), true)).toEqual({
				written: 'rules.aui.json'
			});
			expect(
				JSON.parse(await readText(await root.getFileHandle('rules.aui.json')))
			).toEqual({
				other: { compare: false, label: 'Other' },
				a: { compare: false }
			});
			expect(await namesInRoot()).toEqual([
				'first.json',
				'rules',
				'rules.aui.json',
				'second.json'
			]);
		});
	});

	it('outside a folder opened, a rules file named without .aui.json has the browser ask again with it', async () => {
		await compareWithSaveAs('rules.json', {}, async (ws, at, suggested) => {
			expect(await ws.saveComparisonRules(at, without('a'), true)).toEqual({
				written: 'rules.aui.json'
			});
			// Asking again lets the browser's own prompt guard a rules.aui.json already there.
			expect(suggested).toEqual([
				'comparison-first-second.aui.json',
				'rules.aui.json'
			]);
			expect(await namesInRoot()).toEqual([
				'first.json',
				'rules.aui.json',
				'rules.json',
				'second.json'
			]);
		});
	});

	it('cancelling that second ask keeps no rules file', async () => {
		await compareWithSaveAs(
			'rules.json',
			{ cancelAgain: true },
			async (ws, at) => {
				expect(
					await ws.saveComparisonRules(at, without('a'), true)
				).toBeUndefined();
				expect(await namesInRoot()).toEqual([
					'first.json',
					'rules.json',
					'second.json'
				]);
				expect(ws.rulesFor(at)).toBeUndefined();
			}
		);
	});

	it("a rules file named as a compared file's own aui file is refused", async () => {
		await compareWithSaveAs('first', {}, async (ws, at) => {
			expect(await ws.saveComparisonRules(at, without('a'), true)).toEqual({
				ownAui: 'first.aui.json',
				of: 'first.json'
			});
			expect(await namesInRoot()).toEqual([
				'first',
				'first.json',
				'second.json'
			]);
			expect(ws.rulesFor(at)).toBeUndefined();
		});
	});

	it('a file remembered with the files compared, picked for their rules, holds what it held', async () => {
		const own = '{"a":{"label":"A"}}';
		const others = '{"b":{"compare":false}}';
		const first = await file(root, 'first.json', '{"a":1}');
		const second = await file(root, 'second.json', '{"a":2}');
		const third = await file(root, 'third.json', '{"a":3}');
		const aui = await file(root, 'first.aui.json', own);
		const rules = await file(root, 'rules.aui.json', others);
		const ws = new Workspace();
		await ws.init();
		await ws.addFiles([first, third, rules]);
		const at = await ws.addFiles([first, second, aui]);
		const saveInto = async (name: string) => {
			let saved: unknown;
			// Emptied as it is picked, as the browser does.
			const showSaveFilePicker = () => file(root, name, '');
			await withPickers({ showSaveFilePicker }, async () => {
				saved = await ws.saveComparisonRules(at, without('a'), true);
			});
			return saved;
		};
		expect(await saveInto('first.aui.json')).toEqual({
			ownAui: 'first.aui.json',
			of: 'first.json'
		});
		expect(await readText(aui)).toBe(own);
		await expect(saveInto('second.json')).rejects.toThrow('second.json');
		expect(await readText(second)).toBe('{"a":2}');
		expect(await saveInto('rules.aui.json')).toEqual({
			written: 'rules.aui.json'
		});
		expect(JSON.parse(await readText(rules))).toEqual({
			a: { compare: false },
			b: { compare: false }
		});
	});

	it.each(['SecurityError', 'NotAllowedError'])(
		'a dialog the browser doesn’t open is said, not taken for a cancel: %s',
		async (name) => {
			const { ws } = await openedFile('a.json', '{}');
			const showSaveFilePicker = () =>
				Promise.reject(new DOMException('no click', name));
			await withPickers({ showSaveFilePicker }, async () => {
				await expect(ws.pickSidecar('aui', '{"x":{}}')).rejects.toThrow(
					t('app.dialogRefused', { name: 'a.json' })
				);
			});
		}
	);
});
