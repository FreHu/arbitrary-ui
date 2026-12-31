// The open document against the browser's private file system (OPFS): every way in replaces the
// whole document, and reading the same one again keeps what the reader changed.
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	onTestFinished,
	vi
} from 'vitest';
import { examples } from '@arbitrary-ui/examples';
import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import {
	freshFolder,
	writeFile,
	writeFiles
} from '#web/workspace/opfs-testing.ts';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import { SIDECARS, Workspace } from '#web/workspace/workspace.svelte.ts';
import type { Answer } from './ask.svelte.ts';
import { OpenDocument } from './open-document.svelte.ts';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { columnRenamed } from '@arbitrary-ui/core/infer/column-renamed';
import {
	renamedLine,
	RenamesMade
} from '@arbitrary-ui/core/infer/waiting-renames';
import { sideOfShown, sideOfText } from './sides.ts';
import { KEPT_WRITTEN, loadKeptWritten } from './kept-text.ts';
import { ShownDoc, type ShownInit, type Written } from './shown-doc.svelte.ts';

/** Holds back reading the file `name` until let go, as a slow drive does. */
function slowly(name: string) {
	const gate = Promise.withResolvers<void>();
	const getFile = FileSystemFileHandle.prototype.getFile;
	const asked = vi.fn();
	vi.spyOn(FileSystemFileHandle.prototype, 'getFile').mockImplementation(
		async function (this: FileSystemFileHandle) {
			if (this.name === name) {
				asked();
				await gate.promise;
			}
			return getFile.call(this);
		}
	);
	onTestFinished(() => {
		gate.resolve();
		vi.restoreAllMocks();
	});
	return { asked, answer: gate.resolve };
}

const allExamples = examples([]);

let root: FileSystemDirectoryHandle;
let stop = () => {};

beforeEach(async () => {
	root = await freshFolder('open-document');
	for (const e of await listEntries()) await deleteEntry(e.id);
	await writeFiles(root, {
		'a.json': '{"name": "a"}',
		'a.aui.json': '{"name": {"label": "Name of a"}}',
		'a.css': '.a {}',
		'b.json': '{"name": "b"}',
		'b.aui.json': '{"name": ',
		'b.css': '.b {}',
		'c.json': '{"name": "c"}'
	});
	await putEntry({
		id: 'f',
		kind: 'folder',
		name: 'open-document',
		handle: root,
		openedAt: 1
	});
	for (const name of ['a.json', 'c.json'])
		await putEntry({
			id: name,
			kind: 'file',
			name,
			handle: await root.getFileHandle(name),
			openedAt: 1
		});
});
afterEach(() => {
	stop();
	localStorage.clear();
});

/** Starts an OpenDocument over the workspace remembered above, on `init`, its host's calls counted. */
async function start(init?: ShownInit) {
	const ws = new Workspace();
	await ws.init();
	const parsed = new DocumentState();
	const host = {
		opened: vi.fn(),
		read: vi.fn(() =>
			parsed.readText({
				text: od.shown.text,
				name: od.shown.dataName,
				fromBytes: od.shown.fromBytes
			})
		),
		locale: () => undefined,
		askUtf8: () => Promise.resolve(false),
		askToSave: vi.fn<(file: string) => Promise<Answer>>(() =>
			Promise.resolve('other')
		)
	};
	let od!: OpenDocument;
	stop = $effect.root(() => {
		od = new OpenDocument({ ws, examples: allExamples, parsed }, host, init);
	});
	return { od, ws, host, parsed };
}

/** Marks what a field of the document before held, to tell it from what a new one starts with. */
const MARK = Object.freeze({ mark: 'the document before' });
/** Marks the files beside the data, which are written as text when another document opens. */
const TEXT_MARK = 'the document before';
const BESIDE: readonly string[] = SIDECARS;

/** Lists ShownDoc's fields: every accessor that can be set, so a field added later is checked too. `written` has its own. */
const FIELDS = Object.entries(
	Object.getOwnPropertyDescriptors(ShownDoc.prototype)
)
	.filter(([name, d]) => d.set && name !== 'written')
	.map(([name]) => name);

/** Holds each way of opening a document, and what it alone brings. */
const WAYS: {
	way: string;
	open: (od: OpenDocument) => Promise<unknown>;
	brings: (od: OpenDocument, ws: Workspace) => void;
}[] = [
	{
		way: 'a file from disk',
		open: (od) => od.openFile({ id: 'f', path: 'c.json' }),
		brings: (od, ws) => {
			expect(ws.current).toEqual({ id: 'f', path: 'c.json' });
			expect(od.shown.text).toBe('{"name": "c"}');
		}
	},
	{
		way: 'files opened together',
		open: (od) =>
			od.openFiles([
				new File(['{"n": 1}'], 'x.json'),
				new File(['{"n": 2}'], 'y.json')
			]),
		brings: (od, ws) => {
			expect(ws.current).toBeUndefined();
			expect(od.shown.opened.map((f) => f.name)).toEqual(['x.json', 'y.json']);
		}
	},
	{
		way: 'remembered files compared',
		open: (od) => od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]),
		brings: (od) => {
			expect(od.shown.compared).toEqual([{ id: 'a.json' }, { id: 'c.json' }]);
			expect(od.shown.comparison).toBeDefined();
		}
	},
	{
		way: 'an example',
		open: (od) => od.openExample(allExamples.find((e) => e.id === 'orders')!),
		brings: (od, ws) => {
			expect(ws.current).toBeUndefined();
			expect(od.shown.exampleId).toBe('orders');
			expect(od.shown.text).toContain('Ann Berg');
		}
	},
	{
		way: 'text handed over with its name',
		open: async (od) => od.openText('name = "x"\n[a]\nb = 1\n', 'clippy.toml'),
		brings: (od, ws) => {
			expect(ws.current).toBeUndefined();
			expect(od.shown.dataName).toBe('clippy.toml');
		}
	},
	{
		way: 'text pasted or handed over',
		open: async (od) => od.openText('{"pasted": true}'),
		brings: (od, ws) => {
			expect(ws.current).toBeUndefined();
			expect(od.shown.text).toBe('{"pasted": true}');
		}
	},
	{
		way: 'closing',
		open: async (od) => od.close(),
		brings: (od, ws) => {
			expect(ws.current).toBeUndefined();
			expect(od.shown.text).toBe('');
		}
	}
];

describe('what opens', () => {
	it.each(WAYS)(
		'$way replaces the whole document: nothing the one before held stays',
		async ({ open, brings }) => {
			const { od, ws, host } = await start();
			expect(await od.openFile({ id: 'f', path: 'a.json' })).toBe(true);
			expect(FIELDS).toEqual(
				expect.arrayContaining([
					'text',
					'opened',
					'auiRead',
					'jumpedTo',
					'cursorPath',
					'searchable',
					'schemaErrors'
				])
			);
			const before = od.shown as unknown as Record<string, unknown>;
			const written = od.shown.written as unknown as Record<string, unknown>;
			for (const f of FIELDS) before[f] = MARK;
			for (const f of Object.keys(written))
				if (f !== 'renames') written[f] = BESIDE.includes(f) ? TEXT_MARK : MARK;
			host.read.mockClear();
			// What is beside the file before is written as it is left: not here, where it holds marks.
			ws.saveSidecar = () => Promise.resolve('saved');
			await open(od);
			const now = od.shown as unknown as Record<string, unknown>;
			expect(now).not.toBe(before);
			for (const f of FIELDS) expect(now[f], f).not.toBe(MARK);
			for (const [f, v] of Object.entries(od.shown.written))
				expect([TEXT_MARK, MARK], f).not.toContain(v);
			brings(od, ws);
			// Read once, as it opened, not after a typing pause.
			expect(host.read).toHaveBeenCalledOnce();
		}
	);

	it('keeps the answers on images from the web by document: back at it they hold, another asks', async () => {
		const { od } = await start();
		const answersTo = async (open: () => unknown) => {
			await open();
			return od.shown.written.imageAnswers;
		};
		const example = (id: string) =>
			od.openExample(allExamples.find((e) => e.id === id)!);
		const both = [{ id: 'a.json' }, { id: 'c.json' }];
		const again: (() => unknown)[] = [
			() => od.openFile({ id: 'f', path: 'a.json' }),
			() => od.openFile({ id: 'f', path: 'b.json' }),
			() => od.openFile({ id: 'a.json' }),
			() => example('orders'),
			() => example('csv-export'),
			() => od.openRemembered(both)
		];
		const first = [];
		for (const open of again) first.push(await answersTo(open));
		expect(new Set(first).size).toBe(again.length);
		for (const [i, open] of again.entries())
			expect(await answersTo(open)).toBe(first[i]);
		// Text and files the browser doesn't remember are a new document each time.
		const once: (() => unknown)[] = [
			() => od.openText('[1]'),
			() => od.openText('[1]'),
			() => od.openFiles([new File(['[1]'], 'x.json')]),
			() => od.openFiles([new File(['[1]'], 'x.json')])
		];
		const each = [];
		for (const open of once) each.push(await answersTo(open));
		expect(new Set([...first, ...each]).size).toBe(first.length + each.length);
		// Dropped files compared come back with their answers, and so does a file read in another encoding.
		const dropped = await answersTo(() =>
			od.openFiles([
				new File(['{"n": 1}'], 'x.json'),
				new File(['{"n": 2}'], 'y.json')
			])
		);
		const kept = od.keepComparison()!;
		await od.openText('[1]');
		expect(await answersTo(() => od.reopenComparison(kept))).toBe(dropped);
		expect(await answersTo(() => od.readAs('x.json', 'windows-1250'))).toBe(
			dropped
		);
	});

	it('a file from disk brings its options and CSS, applied at once; the next one’s broken options show none of them', async () => {
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Name of a' } });
		expect(od.shown.appliedCss).toBe('.a {}');
		await od.openFile({ id: 'f', path: 'b.json' });
		expect(od.shown.auiRead.invalid).toBeTruthy();
		expect(od.shown.auiRead.file).toEqual({});
		expect(od.shown.appliedCss).toBe('.b {}');
	});

	it('options typed half-way keep the last that parsed, in the same document', async () => {
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		od.shown.written.aui = '{"name": ';
		od.shown.applyOptions();
		expect(od.shown.auiRead.invalid).toBeTruthy();
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Name of a' } });
	});

	it('files that don’t read leave what shows, and say so', async () => {
		const { od, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		const before = od.shown;
		host.opened.mockClear();
		await od.openRead([], [{ name: 'gone.json', error: 'not found' }]);
		expect(od.shown).toBe(before);
		expect(od.shown.skippedFiles).toEqual([
			{ name: 'gone.json', error: 'not found' }
		]);
		expect(host.opened).not.toHaveBeenCalled();
	});

	it('an example loading late doesn’t show over what opened meanwhile', async () => {
		const { od } = await start();
		const late = od.openExample(allExamples.find((e) => e.id === 'orders')!);
		await od.openText('{"meanwhile": true}');
		await late;
		expect(od.shown.text).toBe('{"meanwhile": true}');
		expect(od.shown.exampleId).toBe('');
	});

	it('an example whose file can’t be read says why, not that the network failed', async () => {
		const { od } = await start();
		const orders = allExamples.find((e) => e.id === 'orders')!;
		const before = od.shown;
		await od.openExample({
			...orders,
			load: () => Promise.reject(new Error('Bad header.'))
		});
		expect(od.shown).toBe(before);
		await expect
			.poll(() => document.querySelector('.au-toast')?.textContent)
			.toBe("Couldn't read the example: Bad header. Pick another example.");
		document.querySelectorAll('.au-toast').forEach((t) => t.remove());
	});
});

describe('something else opening over changes that aren’t saved', () => {
	const EDITED = '{"name": "a, edited"}';
	const onDisk = async () =>
		(await (await root.getFileHandle('a.json')).getFile()).text();
	/** Opens a.json, changes it, and answers the question about it with `answer`. */
	async function edited(answer: Answer) {
		const started = await start();
		const { od, host } = started;
		await od.openFile({ id: 'f', path: 'a.json' });
		od.shown.text = EDITED;
		host.askToSave.mockResolvedValue(answer);
		return started;
	}
	const OPENS = WAYS.filter((w) => w.way !== 'closing');

	it.each(OPENS)('$way: staying leaves the file and its changes', async (w) => {
		const { od, ws, host } = await edited(false);
		const before = od.shown;
		await w.open(od);
		expect(host.askToSave).toHaveBeenCalledExactlyOnceWith('a.json');
		expect(od.shown).toBe(before);
		expect(od.shown.text).toBe(EDITED);
		expect(ws.current).toEqual({ id: 'f', path: 'a.json' });
		expect(od.onDisk.dirty).toBe(true);
	});

	it.each(OPENS)('$way: saving writes them first', async (w) => {
		const { od, ws } = await edited(true);
		await w.open(od);
		expect(await onDisk()).toBe(EDITED);
		w.brings(od, ws);
	});

	it('not saving drops them, and nothing is written', async () => {
		const { od } = await edited('other');
		await od.openText('[1]');
		expect(od.shown.text).toBe('[1]');
		expect(await onDisk()).toBe('{"name": "a"}');
	});

	it('a save that fails stays on the file', async () => {
		const { od, ws } = await edited(true);
		ws.saveData = () => Promise.resolve('refused');
		await od.openText('[1]');
		expect(od.shown.text).toBe(EDITED);
	});

	it('Back to files compared asks too', async () => {
		const { od, host } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		const kept = od.keepComparison()!;
		await od.openFile({ id: 'f', path: 'a.json' });
		od.shown.text = EDITED;
		host.askToSave.mockResolvedValue(false);
		await od.reopenComparison(kept);
		expect(od.shown.text).toBe(EDITED);
	});

	it.each<[string, Answer, boolean]>([
		['staying', false, false],
		['saving', true, true],
		['not saving', 'other', true]
	])('closing it asks: %s', async (_, answer, closes) => {
		const { od } = await edited(answer);
		expect(await od.mayClose('f')).toBe(closes);
		expect(await onDisk()).toBe(answer === true ? EDITED : '{"name": "a"}');
		expect(od.shown.text).toBe(EDITED);
	});

	it('closing another file or folder asks nothing', async () => {
		const { od, host } = await edited(false);
		expect(await od.mayClose('c.json')).toBe(true);
		expect(host.askToSave).not.toHaveBeenCalled();
	});

	it('reading it in another encoding asks: staying keeps the changes, saving reads them again', async () => {
		const { od, host } = await edited(false);
		await od.readAs('a.json', 'windows-1252');
		expect(od.shown.text).toBe(EDITED);
		expect(od.shown.guessed).toEqual([]);
		host.askToSave.mockResolvedValue(true);
		await od.readAs('a.json', 'windows-1252');
		expect(await onDisk()).toBe(EDITED);
		expect(od.shown.text).toBe(EDITED);
		expect(od.shown.guessed[0].decoded.encoding).toBe('windows-1252');
	});

	it('renaming the file, or a folder it is in, keeps them, to be saved under the new name', async () => {
		await writeFiles(root, { 'sub/x.json': '1' });
		const { od, ws, host } = await start();
		await od.openFile({ id: 'f', path: 'sub/x.json' });
		od.shown.text = '2';
		await ws.rename('f', 'sub/x.json', 'y.json');
		await ws.rename('f', 'sub', 'now');
		expect(ws.current).toEqual({ id: 'f', path: 'now/y.json' });
		expect(od.shown.text).toBe('2');
		expect(od.onDisk.dirty).toBe(true);
		expect(host.askToSave).not.toHaveBeenCalled();
		await od.onDisk.save();
		const dir = await root.getDirectoryHandle('now');
		const file = await (await dir.getFileHandle('y.json')).getFile();
		expect(await file.text()).toBe('2');
	});

	it('nothing to save, or files that don’t read, ask nothing', async () => {
		const { od, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await od.openText('[1]');
		await od.openFile({ id: 'f', path: 'a.json' });
		od.shown.text = EDITED;
		await od.openRead([], [{ name: 'gone.json', error: 'not found' }]);
		expect(host.askToSave).not.toHaveBeenCalled();
	});
});

describe('saving the open file', () => {
	it('while another opens: the save leaves the new document alone', async () => {
		const { od, ws } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		// The write waits until the other file has opened.
		const opened = Promise.withResolvers<void>();
		const saveData = ws.saveData.bind(ws);
		ws.saveData = async (text, utf8) => {
			await opened.promise;
			return saveData(text, utf8);
		};
		od.shown.text = '{"name": "a, edited"}';
		const saving = od.onDisk.save();
		await od.openFile({ id: 'f', path: 'c.json' });
		opened.resolve();
		await saving;
		expect(od.onDisk.text).toBe('{"name": "c"}');
		expect(od.onDisk.dirty).toBe(false);
		expect(od.shown.text).toBe('{"name": "c"}');
	});
});

describe('the files beside the open one, changed on disk by another program', () => {
	const at = { id: 'f', path: 'a.json' };
	const check = (od: OpenDocument) => od.onDisk.reloadIfChanged();
	const onDisk = async (name: string) =>
		(await (await root.getFileHandle(name)).getFile()).text();

	it('the CSS, the aui file and the schema show as saved, the data not read again', async () => {
		const { od, host } = await start();
		await od.openFile(at);
		host.read.mockClear();
		const { auiAround } = od.shown;
		await writeFile(root, 'a.css', '.a { color: red; }');
		await check(od);
		expect(od.shown.appliedCss).toBe('.a { color: red; }');
		expect(od.shown.written.css).toBe('.a { color: red; }');
		await writeFile(root, 'a.aui.json', '{"name": {"label": "New"}}');
		await check(od);
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'New' } });
		await writeFile(root, 'a.schema.json', '{"$ref": "defs.json"}');
		await check(od);
		expect(od.shown.written.schema).toBe('{"$ref": "defs.json"}');
		expect(od.shown.auiAround).toBe(auiAround);
		expect(host.read).not.toHaveBeenCalled();
	});

	it('one made shows, and one deleted goes', async () => {
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'c.json' });
		await writeFile(root, 'c.css', '.c {}');
		await check(od);
		expect(od.shown.appliedCss).toBe('.c {}');
		await root.removeEntry('c.css');
		await check(od);
		expect(od.shown.appliedCss).toBe('');
		expect(od.shown.written.css).toBe('');
		// Nothing puts it back.
		await new Promise((r) => setTimeout(r, 300));
		await expect(root.getFileHandle('c.css')).rejects.toThrow();
	});

	it('a file the schema names shows, though the schema stays the same, and nothing else checks the data again', async () => {
		await writeFiles(root, {
			'a.schema.json': '{"$ref": "defs.json"}',
			'defs.json': '{}'
		});
		const { od } = await start();
		await od.openFile(at);
		const { schemaFrom } = od.shown.written;
		await writeFile(root, 'a.css', '.b2 {}');
		await check(od);
		expect(od.shown.written.schemaFrom).toBe(schemaFrom);
		await writeFile(root, 'defs.json', '{"type": "object"}');
		await check(od);
		expect(od.shown.written.schemaFrom.files).toEqual({
			'defs.json': '{"type": "object"}'
		});
	});

	it('the folder’s aui.json shows', async () => {
		const { od, host } = await start();
		await od.openFile(at);
		host.read.mockClear();
		await writeFile(root, 'aui.json', '{"name": {"label": "Folder"}}');
		await check(od);
		expect(od.shown.auiAround.folderAui).toEqual([
			{ path: 'aui.json', text: '{"name": {"label": "Folder"}}' }
		]);
		expect(host.read).not.toHaveBeenCalled();
	});

	it('those picked with a single file show', async () => {
		await putEntry({
			id: 'picked',
			kind: 'file',
			name: 'a.json',
			handle: await root.getFileHandle('a.json'),
			css: await root.getFileHandle('a.css'),
			openedAt: 1
		});
		const { od } = await start();
		await od.openFile({ id: 'picked' });
		await writeFile(root, 'a.css', '.picked {}');
		await check(od);
		expect(od.shown.appliedCss).toBe('.picked {}');
		await root.removeEntry('a.css');
		await check(od);
		expect(od.shown.appliedCss).toBe('');
	});

	it('what is typed and in no file stays, and the reader picks', async () => {
		const { od } = await start();
		await od.openFile(at);
		// Half-typed JSON is in no file.
		od.shown.written.aui = '{"name": ';
		await writeFile(root, 'a.aui.json', '{"name": {"label": "Theirs"}}');
		await writeFile(root, 'a.css', '.theirs {}');
		await check(od);
		expect(od.shown.written.aui).toBe('{"name": ');
		expect(od.shown.appliedCss).toBe('.theirs {}');
		expect(od.onDisk.besideConflicts).toMatchObject({
			aui: '{"name": {"label": "Theirs"}}',
			css: undefined
		});
		// Mine, half typed: theirs stays on disk until it reads as JSON.
		await od.settleBeside('aui', 'mine');
		expect(od.onDisk.besideConflicts.aui).toBeUndefined();
		expect(await onDisk('a.aui.json')).toBe('{"name": {"label": "Theirs"}}');
		od.shown.written.aui = '{"name": {"label": "Mine"}}';
		await expect
			.poll(() => onDisk('a.aui.json'))
			.toBe('{"name": {"label": "Mine"}}');
		expect(od.onDisk.besideConflicts.aui).toBeUndefined();
	});

	it('theirs, picked, shows', async () => {
		const { od } = await start();
		await od.openFile(at);
		od.shown.written.aui = '{"name": ';
		await writeFile(root, 'a.aui.json', '{"name": {"label": "Theirs"}}');
		await check(od);
		await od.settleBeside('aui', 'theirs');
		expect(od.shown.written.aui).toBe('{"name": {"label": "Theirs"}}');
		await check(od);
		expect(od.onDisk.besideConflicts.aui).toBeUndefined();
	});

	it('its own writes are no change, however often it checks meanwhile', async () => {
		const { od } = await start();
		await od.openFile(at);
		for (let i = 0; i < 12; i++) {
			od.shown.written.css = `.mine-${i} {}`;
			await new Promise((r) => setTimeout(r, 60 * (i % 5)));
			await check(od);
			expect(od.shown.written.css).toBe(`.mine-${i} {}`);
			expect(od.onDisk.besideConflicts.css).toBeUndefined();
		}
		await expect.poll(() => onDisk('a.css')).toBe('.mine-11 {}');
	});

	it('a theme in the folder shows as saved', async () => {
		await writeFile(root, 'x.theme.css', '& { --a: 1; }');
		const { ws } = await start();
		expect(ws.themes.map((t) => t.css)).toEqual(['& { --a: 1; }']);
		const { themes } = ws;
		await ws.followThemes();
		expect(ws.themes).toBe(themes);
		await writeFile(root, 'x.theme.css', '& { --a: 22; }');
		await ws.followThemes();
		expect(ws.themes.map((t) => t.css)).toEqual(['& { --a: 22; }']);
	});
});

describe('the open file going', () => {
	/** Gives all page storage holds for the next visit, once it is kept. */
	async function keptNextVisit() {
		await expect.poll(() => localStorage.getItem(KEPT_WRITTEN)).toBeTruthy();
		return Object.values(localStorage).join('\n');
	}

	it('deleted here, closes: nothing of it shows or is kept', async () => {
		const { od, ws } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.remove('f', 'a.json');
		expect(od.shown.text).toBe('');
		expect(od.shown.written.aui).toBe('');
		expect(od.shown.written.css).toBe('');
		expect(await keptNextVisit()).not.toMatch(/"a"|Name of a|\.a/);
	});

	it('its folder forgotten, closes', async () => {
		const { od, ws } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.forget('f');
		expect(od.shown.text).toBe('');
		expect(await keptNextVisit()).not.toMatch(/"a"|Name of a|\.a/);
	});

	it('one of files compared forgotten, closes them: nothing of either shows or is kept', async () => {
		const { od, ws } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		expect(od.shown.compared).toHaveLength(2);
		await ws.forget('c.json');
		expect(od.shown.text).toBe('');
		expect(od.shown.compared).toEqual([]);
		expect(await keptNextVisit()).not.toMatch(/"a"|Name of a|\.a/);
	});

	it('a file forgotten that isn’t shown leaves what shows', async () => {
		const { od, ws } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.forget('c.json');
		expect(od.shown.text).toBe('{"name": "a"}');
	});

	it('another file deleted leaves it open', async () => {
		const { od, ws } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.remove('f', 'c.json');
		expect(od.shown.text).toBe('{"name": "a"}');
	});
});

/** Sets each field of what the reader writes on a document: one added there has no way to set it here until it is written. */
const WRITE: { [K in keyof Written]: (w: Written) => void } = {
	aui: (w) => (w.aui = '{"name": {"label": "Typed"}}'),
	css: (w) => (w.css = '.typed {}'),
	schema: (w) => (w.schema = '{"$ref": "defs.json"}'),
	schemaFrom: (w) =>
		(w.schemaFrom = {
			path: 'schemas/a.json',
			files: { 'schemas/defs.json': '{}' }
		}),
	rulesName: (w) => (w.rulesName = 'calls.aui.json'),
	viewEdits: (w) => w.viewEdits.choices.set(['name'], 'hidden', true),
	imageAnswers: (w) => {
		w.imageAnswers.shown = true;
		w.imageAnswers.sites.add('example.com');
	},
	renames: (w) => (w.renames = Object.assign(new RenamesMade(), { of: 'it' }))
};

/** Holds each way the same document shows again: how it opens first, and what shows it again. */
const AGAIN: {
	way: string;
	open: (od: OpenDocument) => unknown;
	again: (od: OpenDocument) => unknown;
}[] = [
	{
		way: 'its file changed on disk',
		open: (od) => od.openFile({ id: 'c.json' }),
		again: async (od) => {
			await writeFile(root, 'c.json', '{"name": "c, a line longer"}');
			await od.onDisk.reloadIfChanged();
			expect(od.shown.text).toBe('{"name": "c, a line longer"}');
		}
	},
	{
		way: 'its file in another encoding',
		open: (od) => od.openFile({ id: 'c.json' }),
		again: (od) => od.readAs('c.json', 'windows-1252')
	},
	{
		way: 'files compared in another encoding',
		open: (od) => od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]),
		again: (od) => od.readAs('c.json', 'windows-1252')
	},
	{
		way: 'a file opened once in another encoding',
		open: (od) => od.openFiles([new File(['{"n": 1}'], 'x.json')]),
		again: (od) => od.readAs('x.json', 'windows-1252')
	},
	{
		way: 'files compared, on Back',
		open: (od) => od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]),
		again: async (od) => {
			const id = od.keepComparison()!;
			await od.openFile({ id: 'f', path: 'a.json' });
			await od.reopenComparison(id);
			expect(od.shown.compared).toEqual([{ id: 'a.json' }, { id: 'c.json' }]);
		}
	},
	{
		way: 'files compared in another encoding, on Back',
		open: (od) =>
			od.openFiles([
				new File(['{"n": 1}'], 'x.json'),
				new File(['{"n": 2}'], 'y.json')
			]),
		again: async (od) => {
			const id = od.keepComparison()!;
			await od.readAs('x.json', 'windows-1252');
			await od.openText('{}');
			await od.reopenComparison(id);
			expect(od.shown.opened[0].decoded.encoding).toBe('windows-1252');
		}
	}
];

describe('a document that shows again keeps everything the reader wrote on it', () => {
	/** Gives what is written on the document shown as plain data, to compare whole. */
	const writtenOn = (od: OpenDocument): Record<string, unknown> => {
		const { shown, sites } = od.shown.written.imageAnswers;
		return {
			...(JSON.parse(JSON.stringify(od.shown.written)) as object),
			imageAnswers: { shown, sites: [...sites] }
		};
	};

	/** Writes every field of the document shown, and gives them all. */
	function writeAll(od: OpenDocument) {
		const before = writtenOn(od);
		for (const write of Object.values(WRITE)) write(od.shown.written);
		const after = writtenOn(od);
		for (const f of Object.keys(WRITE))
			expect(after[f], f).not.toEqual(before[f]);
		return after;
	}

	it.each(AGAIN)('$way', async ({ open, again }) => {
		const { od } = await start();
		await open(od);
		const written = writeAll(od);
		await again(od);
		expect(writtenOn(od)).toEqual(written);
		await expect.poll(() => od.shown.appliedCss).toBe('.typed {}');
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Typed' } });
	});

	it('text pasted, on the next visit: all but the answers on images from the web, which end with the visit', async () => {
		const { od } = await start();
		await od.openText('[1]');
		const written = writeAll(od);
		await expect
			.poll(() => localStorage.getItem(KEPT_WRITTEN))
			.toContain('calls.aui.json');
		// Left out on purpose: a yes given once would load images on a later visit, unasked.
		expect(localStorage.getItem(KEPT_WRITTEN)).not.toMatch(
			/imageAnswers|example\.com/
		);
		stop();
		const next = await start({ text: '[1]', ...loadKeptWritten() });
		expect(writtenOn(next.od)).toEqual({
			...written,
			// The options have followed them.
			renames: {},
			imageAnswers: { shown: false, sites: [] }
		});
		expect(next.od.shown.auiRead.file).toEqual({ name: { label: 'Typed' } });
	});

	it('on the next visit after an update: options, CSS and folder options as older versions kept them', async () => {
		localStorage.setItem('arbitrary-ui:aui', '{"n": {"label": "Kept"}}');
		localStorage.setItem('arbitrary-ui:css', '.kept {}');
		localStorage.setItem('arbitrary-ui:aui-around', '{"folderAui": []}');
		const { od } = await start(loadKeptWritten());
		expect(od.shown.written.aui).toBe('{"n": {"label": "Kept"}}');
		expect(od.shown.appliedCss).toBe('.kept {}');
		expect(od.shown.auiAround).toEqual({ folderAui: [] });
		expect(localStorage.getItem('arbitrary-ui:aui')).toBeNull();
	});

	it('starts with nothing written where what was kept doesn’t read', async () => {
		localStorage.setItem(KEPT_WRITTEN, '{"written": {"viewEdits": 1}}');
		const { od } = await start(loadKeptWritten());
		expect(writtenOn(od)).toEqual(writtenOn((await start()).od));
	});
});

describe('what was typed just before another document opens', () => {
	it('an example’s options come back with it', async () => {
		const { od } = await start();
		const example = (id: string) =>
			od.openExample(allExamples.find((e) => e.id === id)!);
		await example('orders');
		od.shown.written.aui = '{"name": {"label": "Typed"}}';
		await example('csv-export');
		await example('orders');
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Typed' } });
	});

	it('options typed while the next file is still read are written', async () => {
		const { od, ws } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		const opening = od.openFile({ id: 'f', path: 'c.json' });
		od.shown.written.aui = '{"name": {"label": "Typed"}}';
		await opening;
		await expect
			.poll(async () =>
				(await (await root.getFileHandle('a.aui.json')).getFile()).text()
			)
			.toBe('{"name": {"label": "Typed"}}');
		expect(ws.current).toEqual({ id: 'f', path: 'c.json' });
		expect(od.shown.written.aui).toBe('');
	});
});

describe('the open file changed on disk', () => {
	it('shows what is on disk now, and keeps what was typed beside it and has no file yet', async () => {
		const { od } = await start();
		// Opened by itself: no aui file, CSS or schema until the reader picks one.
		await od.openFile({ id: 'c.json' });
		od.shown.written.aui = '{"name": {"label": "Typed"}}';
		od.shown.applyOptions();
		od.shown.written.css = '.typed {}';
		od.shown.written.schema = '{"type": "object"}';
		await writeFile(root, 'c.json', '{"name": "c, a line longer"}');
		await od.onDisk.reloadIfChanged();
		expect(od.shown.text).toBe('{"name": "c, a line longer"}');
		expect(od.shown.written.aui).toBe('{"name": {"label": "Typed"}}');
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Typed' } });
		expect(od.shown.written.css).toBe('.typed {}');
		expect(od.shown.written.schema).toBe('{"type": "object"}');
	});

	it('takes from the disk each file beside it that the reader left as it was', async () => {
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		// Half-typed: never written, so the disk holds another.
		od.shown.written.aui = '{"name": ';
		await writeFiles(root, {
			'a.json': '{"name": "a, changed"}',
			'a.css': '.changed {}'
		});
		await od.onDisk.reloadIfChanged();
		expect(od.shown.text).toBe('{"name": "a, changed"}');
		expect(od.shown.written.aui).toBe('{"name": ');
		expect(od.shown.written.css).toBe('.changed {}');
		expect(od.shown.appliedCss).toBe('.changed {}');
	});
});

describe('comparing over unsaved changes to the open file', () => {
	/** Opens a.json, types over it, and answers what is asked about it with `answer`. */
	async function typedOver(answer: Answer) {
		const started = await start();
		const { od, host } = started;
		await od.openFile({ id: 'a.json' });
		od.shown.text = '{"name": "typed"}';
		host.askToSave.mockResolvedValue(answer);
		return started;
	}
	const WAYS: [string, (od: OpenDocument) => Promise<unknown>][] = [
		[
			'files opened together',
			(od) => od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }])
		],
		[
			'a text pasted as the other side',
			(od) => {
				od.startCompare();
				return od.openText('{"name": "pasted"}');
			}
		],
		[
			'a file as the other side',
			(od) => {
				od.startCompare();
				return od.openFile({ id: 'c.json' });
			}
		]
	];

	it.each(WAYS)('%s: asked once, and saved is what shows', async (_, open) => {
		const { od, host } = await typedOver(true);
		await open(od);
		expect(od.shown.text).toContain('"typed"');
		expect(host.askToSave).toHaveBeenCalledOnce();
	});

	it.each(WAYS)(
		'%s: asked once, and dropped they stay out',
		async (_, open) => {
			const { od, host } = await typedOver('other');
			await open(od);
			expect(od.shown.text).not.toContain('"typed"');
			expect(od.shown.text).toContain('"a"');
			expect(host.askToSave).toHaveBeenCalledOnce();
		}
	);
});

describe('what was asked for, once something else came meanwhile', () => {
	/** Starts waiting for the other side of a pasted text. */
	async function waiting() {
		const started = await start();
		await started.od.openText('{"n": 0}');
		started.od.startCompare();
		return started;
	}

	it('isn’t compared, the wait canceled while the other side was read', async () => {
		const { od } = await waiting();
		const opening = od.openFile({ id: 'a.json' });
		od.cancelCompare();
		await opening;
		expect(od.shown.comparison).toBeUndefined();
	});

	it('leaves what opened after Cancel', async () => {
		const { od } = await waiting();
		const opening = od.openFile({ id: 'a.json' });
		od.cancelCompare();
		await od.openText('{"later": 1}');
		await opening;
		expect(od.shown.text).toBe('{"later": 1}');
	});

	it('leaves what opened while files picked together were read', async () => {
		const { od } = await start();
		const opening = od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		await od.openText('{"later": 1}');
		await opening;
		expect(od.shown.text).toBe('{"later": 1}');
	});

	it('asks about what was typed while the other side was read', async () => {
		const { od, host } = await start();
		await od.openFile({ id: 'a.json' });
		od.startCompare();
		const { asked, answer } = slowly('c.json');
		const opening = od.openFile({ id: 'c.json' });
		await expect.poll(() => asked.mock.calls.length).toBeGreaterThan(0);
		od.shown.text = '{"name": "typed"}';
		answer();
		await opening;
		expect(host.askToSave).toHaveBeenCalledOnce();
	});

	it.each([
		['the document', 'a.json', (od: OpenDocument) => od.openText('{"n": 1}')],
		[
			'the other side',
			'c.json',
			(od: OpenDocument) => od.openFile({ id: 'c.json' })
		]
	])(
		'leaves another that waits for a side of its own by now, %s still being read',
		async (_, name, give) => {
			const { od } = await start();
			await od.openFile({ id: 'a.json' });
			od.startCompare();
			const { asked, answer } = slowly(name);
			const opening = give(od);
			await expect.poll(() => asked.mock.calls.length).toBeGreaterThan(0);
			await od.openExample(allExamples.find((e) => e.id === 'orders')!);
			const other = od.shown;
			od.startCompare();
			answer();
			await opening;
			expect(od.shown).toBe(other);
			expect(od.waiting).toBe(true);
		}
	);
});

describe('a rules file deleted since it was kept', () => {
	it.each<[string, (od: OpenDocument) => Promise<unknown>]>([
		[
			'files picked together',
			(od) => od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }])
		],
		[
			'Compare with…',
			async (od) => {
				await od.openFile({ id: 'a.json' });
				od.startCompare();
				await od.openFile({ id: 'c.json' });
			}
		]
	])('is said, of %s', async (_, open) => {
		await writeFile(root, 'rules.aui.json', '{"name": {"compare": false}}');
		const rules = await root.getFileHandle('rules.aui.json');
		for (const e of await listEntries())
			if (e.kind === 'file')
				await putEntry({
					...e,
					comparisonRules: { 'a.json|c.json': rules }
				});
		await root.removeEntry('rules.aui.json');
		const { od } = await start();
		await open(od);
		expect(od.shown.comparison).toBeDefined();
		expect(od.shown.skippedFiles.map((f) => f.name)).toContain(
			'rules.aui.json'
		);
	});
});

describe('a file of a folder Files never listed', () => {
	it('is taken as the other side', async () => {
		await writeFiles(root, { 'sub/deep/b.json': '{"name": "deep"}' });
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		od.startCompare();
		await od.openFile({ id: 'f', path: 'sub/deep/b.json' });
		expect(Object.values(parseResponse(od.shown.text).value as object)).toEqual(
			[{ name: 'a' }, { name: 'deep' }]
		);
	});
});

describe('comparing a file read in an encoding the reader picked', () => {
	it.each([
		['a file of a folder', { id: 'f', path: 'names.txt' }],
		['a file remembered by itself', { id: 'names.txt' }]
	])('%s is compared in it', async (_, at) => {
		const handle = await writeFile(root, 'names.txt', '');
		const out = await handle.createWritable();
		// "Łódź, Žilina" in windows-1250.
		await out.write(
			new Uint8Array([
				0xa3, 0xf3, 0x64, 0x9f, 0x2c, 0x20, 0x8e, 0x69, 0x6c, 0x69, 0x6e, 0x61
			])
		);
		await out.close();
		await putEntry({
			id: 'names.txt',
			kind: 'file',
			name: 'names.txt',
			handle,
			openedAt: 1
		});
		const { od, ws } = await start();
		await ws.ensureLevel('f', '');
		await od.openFile(at);
		await od.readAs('names.txt', 'windows-1250');
		expect(od.shown.text).toBe('Łódź, Žilina');
		od.startCompare();
		await od.openText('Łódź, Praha');
		expect(Object.values(parseResponse(od.shown.text).value as object)[0]).toBe(
			'Łódź, Žilina'
		);
	});
});

describe('comparing a text without a file', () => {
	/** Pastes `texts` in turn; gives the documents they were. */
	async function pasted(od: OpenDocument, ...texts: string[]) {
		const docs = [];
		for (const text of texts) {
			await od.openText(text);
			docs.push(od.shown);
		}
		return docs;
	}
	/** Compares two texts pasted. */
	async function comparing(a: string, b: string) {
		const started = await start();
		const { od } = started;
		const docs = await pasted(od, a, b);
		const compared = await od.compare(await Promise.all(docs.map(sideOfText)));
		return { ...started, docs, compared };
	}
	const value = (od: OpenDocument) => parseResponse(od.shown.text).value;
	const headings = (od: OpenDocument) =>
		Object.keys(value(od) as Record<string, unknown>);

	it.each<[string, string, string, string]>([
		['two objects', '{"n": 2}', '{"n": 1}', 'pivot'],
		['two tables', 'id,n\n1,2\n2,3\n', 'id,n\n1,5\n2,3\n', 'diff'],
		['two lists', '[{"id": 1}]', '[{"id": 2}]', 'diff'],
		['two texts', 'hello world', 'hello there', 'diff'],
		['two tokens', madeUpToken({ a: 1 }), madeUpToken({ a: 2 }), 'pivot'],
		['guarded JSON', ')]}\'\n{"n": 1}', '{"n": 2}', 'pivot']
	])('%s, in the order pasted', async (_, a, b, view) => {
		const { od, compared } = await comparing(a, b);
		expect(compared).toBe(true);
		expect(headings(od)).toEqual(['Pasted 1', 'Pasted 2']);
		expect(od.shown.auiRead.file.$).toMatchObject({ view });
		expect(od.shown.skippedFiles).toEqual([]);
		expect(od.shown.shownName).toBe('Pasted 1 + Pasted 2');
	});

	it('as edited since, and by the options it showed with: what a mask hid stays hidden', async () => {
		const { od } = await start();
		const [first, second] = await pasted(
			od,
			'{"sub": "ann", "n": 1}',
			'{"sub": "bo", "n": 1}'
		);
		first.text = '{"sub": "ann", "n": 5}';
		first.written.viewEdits.take([
			{ pattern: 'sub', option: 'mask', value: 'redact' }
		]);
		await od.compare([await sideOfText(first), await sideOfText(second)]);
		expect(value(od)).toMatchObject({ 'Pasted 1': { n: 5 } });
		expect(JSON.stringify(od.shown.auiAround.parts)).toContain('redact');
	});

	it('one sent with its name goes by it, and reads by it', async () => {
		const { od } = await start();
		await od.openText('name: x\n', 'a.yaml');
		const [first] = [od.shown];
		await od.openText('{"name": "y"}');
		await od.compare([await sideOfText(first), await sideOfText(od.shown)]);
		expect(value(od)).toEqual({
			'a.yaml': { name: 'x' },
			Pasted: { name: 'y' }
		});
	});

	it('keeps nothing of a token, nor of a file, compared with it', async () => {
		await comparing(madeUpToken({ sub: 'ann' }), madeUpToken({ sub: 'bo' }));
		await new Promise((r) => setTimeout(r, 400));
		expect(JSON.stringify({ ...localStorage })).not.toContain('payload');
		stop();
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		od.startCompare();
		await od.openText('{"name": "pasted"}');
		expect(headings(od)).toEqual(['a.json', 'Pasted']);
		await new Promise((r) => setTimeout(r, 400));
		expect(JSON.stringify({ ...localStorage })).not.toContain('pasted');
	});

	it('a pair that can’t be compared leaves what shows, and says why', async () => {
		const { od } = await start();
		await od.openText('{"n": 1}');
		const before = od.shown;
		od.startCompare();
		await od.openText('{"n": ');
		expect(od.shown).toBe(before);
		expect(od.shown.skippedFiles.map((f) => f.name)).toEqual(['Pasted 2.json']);
		expect(od.waiting).toBe(true);
	});
});

describe('what a pasted text took the place of', () => {
	it('is offered to compare it with, and goes once something else opens', async () => {
		const { od } = await start();
		await od.openText('{"n": 1}');
		expect(od.before).toBeUndefined();
		await od.openText('{"n": 2}');
		expect(od.before).toBe('text');
		await od.takeBefore();
		expect(parseResponse(od.shown.text).value).toEqual({
			'Pasted 1': { n: 1 },
			'Pasted 2': { n: 2 }
		});
		expect(od.before).toBeUndefined();
	});

	it('is the text just before, of three', async () => {
		const { od } = await start();
		for (const n of [1, 2, 3]) await od.openText(`{"n": ${n}}`);
		await od.takeBefore();
		expect(parseResponse(od.shown.text).value).toEqual({
			'Pasted 1': { n: 2 },
			'Pasted 2': { n: 3 }
		});
	});

	it.each<[string, (od: OpenDocument) => Promise<unknown>, string]>([
		['a file', (od) => od.openFile({ id: 'f', path: 'a.json' }), '{"n": 1}'],
		[
			'a file opened once',
			(od) => od.openFiles([new File(['{"n": 1}'], 'x.json')]),
			'{"n": 2}'
		],
		[
			'an example',
			(od) => od.openExample(allExamples.find((e) => e.id === 'orders')!),
			'[{"id": 1}]'
		],
		['another kind of data', (od) => od.openText('[{"id": 1}]'), '{"id": 1}'],
		['the same text', (od) => od.openText('{"n": 1}'), ' {"n": 1}\n'],
		['a text that doesn’t read', (od) => od.openText('{"n": '), '{"n": 1}'],
		['nothing', () => Promise.resolve(), '{"n": 1}']
	])('isn’t offered after %s', async (_, open, text) => {
		const { od } = await start();
		await open(od);
		await od.openText(text);
		expect(od.shown.text).toBe(text);
		expect(od.before).toBeUndefined();
	});

	it('a comparison comes back as it was', async () => {
		const { od } = await start();
		await od.openText('{"n": 1}');
		await od.openText('{"n": 2}');
		await od.takeBefore();
		const comparison = od.shown;
		await od.openText('[1]');
		expect(od.before).toBe('comparison');
		await od.takeBefore();
		expect(od.shown).toBe(comparison);
	});

	it('dismissed, is gone', async () => {
		const { od } = await start();
		await od.openText('{"n": 1}');
		await od.openText('{"n": 2}');
		od.dismissBefore();
		expect(od.before).toBeUndefined();
		await od.takeBefore();
		expect(od.shown.text).toBe('{"n": 2}');
	});
});

describe('the sides of a comparison with a pasted text', () => {
	/** Compares two texts pasted, and gives the first side. */
	async function compared(...texts: [string, string]) {
		const started = await start();
		const { od } = started;
		for (const text of texts) await od.openText(text);
		await od.takeBefore();
		return { ...started, side: od.shown.sides![0] };
	}
	const keys = (od: OpenDocument) =>
		Object.keys(parseResponse(od.shown.text).value as object);

	it.each([
		['two objects', '{"n": 1}', '{"n": 2}'],
		['two lists', '[{"id": 1}]', '[{"id": 2}]'],
		['two texts', 'hello world', 'hello there']
	])('take another name: %s', async (_, a, b) => {
		const { od, side } = await compared(a, b);
		await od.renameSide(side, 'works v1.2');
		expect(keys(od)).toEqual(['works v1.2', 'Pasted 2']);
		expect(od.shown.sides?.map((s) => s.key)).toEqual([
			'works v1.2',
			'Pasted 2'
		]);
		expect(od.shown.shownName).toBe('works v1.2 + Pasted 2');
		// What a zip hands over goes by it too, still read as what it is.
		expect(od.shown.opened[0].name).toMatch(/^works v1\.2\.(json|txt)$/);
		await od.renameSide(od.shown.sides![1], 'fails');
		expect(keys(od)).toEqual(['works v1.2', 'fails']);
	});

	it('keep under a new name what the reader set on them: a rule, a mask', async () => {
		const { od, side } = await compared(
			'{"sub": "ann", "at": 1}',
			'{"sub": "bo", "at": 2}'
		);
		const { written } = od.shown;
		written.aui =
			'{"$": {"view": "pivot"}, "$[\\"Pasted 1\\"].sub": {"mask": "redact"}, "at": {"compare": false}}';
		written.viewEdits.choices.set(['Pasted 1', 'at'], 'mask', 'redact', {
			exact: true
		});
		await od.renameSide(side, 'works');
		expect(od.shown.auiRead.file).toEqual({
			$: { view: 'pivot' },
			'$.works.sub': { mask: 'redact' },
			at: { compare: false }
		});
		expect(
			od.shown.written.viewEdits.choices.chosen(['works', 'at'], 'mask', {
				exact: true
			})
		).toBe('redact');
	});

	it('take another name in a text typed over, which stays as typed', async () => {
		const { od, side } = await compared('{"n": 1}', '{"n": 2}');
		// Nested under its own name, so only the side's key is one to rename.
		const typed = (name: string) =>
			`{ "${name}": {"n": 1, "Pasted 1": "by hand"},\n  "Pasted 2": {"n": 3} }`;
		od.shown.text = typed('Pasted 1');
		await od.renameSide(side, 'works');
		expect(od.shown.text).toBe(typed('works'));
		expect(od.shown.sides?.map((s) => s.key)).toEqual(['works', 'Pasted 2']);
		// Typed over, it is no longer what the files make.
		expect(od.shown.text).not.toBe(od.shown.comparison?.text);
		await od.renameSide(od.shown.sides![1], 'fails');
		expect(od.shown.text).toBe(typed('works').replace('"Pasted 2"', '"fails"'));
	});

	it('are the files they name, two of one name from two folders among them', async () => {
		await writeFiles(root, {
			'north/orders.json': '{"n": 1}',
			'south/orders.json': '{"n": 2}',
			'orders (2).json': '{"n": 3}'
		});
		const { od, ws } = await start();
		for (const dir of ['north', 'south']) await ws.ensureLevel('f', dir);
		await ws.ensureLevel('f', '');
		await od.openText('{"n": 0}');
		od.startCompare();
		const paths = ['north/orders.json', 'south/orders.json', 'orders (2).json'];
		const { read, unreadable, folderAui } = await ws.readPaths('f', paths);
		await od.openRead(read, unreadable, undefined, folderAui, {
			remembered: paths.map((path) => ({ id: 'f', path }))
		});
		const value = parseResponse(od.shown.text).value as Record<
			string,
			{ n: number }
		>;
		expect(Object.keys(value)).toEqual(od.shown.sides?.map((s) => s.key));
		expect(
			Object.values(value)
				.map((v) => v.n)
				.toSorted()
		).toEqual([0, 1, 2, 3]);
	});

	it('refuse a name typed into the text as a key', async () => {
		const { od, side } = await compared('{"n": 1}', '{"n": 2}');
		od.shown.text =
			'{"Pasted 1": {}, "Pasted 2": {}, "works": {}, "half": {"n": ';
		for (const name of ['works', 'Half'])
			expect(od.sideNameProblem(side, name), name).toBe(
				t('folders.nameTaken', { name })
			);
		expect(od.sideNameProblem(side, 'n')).toBeUndefined();
	});

	it('keep a mask the text had before it was compared', async () => {
		const { od } = await start();
		await od.openText('{"sub": "ann"}');
		od.shown.written.aui = '{"$.sub": {"mask": "redact"}}';
		od.shown.apply();
		await od.openText('{"sub": "bo"}');
		await od.takeBefore();
		await od.renameSide(od.shown.sides![0], 'works');
		// On every side: a mask one file sets covers the others too.
		expect(od.shown.auiAround.parts).toEqual({
			'$[].sub': { mask: 'redact' }
		});
	});

	it('refuse a name of the other, one of digits alone, and none', async () => {
		const { od, side } = await compared('{"n": 1}', '{"n": 2}');
		const taken = t('folders.nameTaken', { name: 'pasted 2' });
		expect(od.sideNameProblem(side, 'pasted 2')).toBe(taken);
		for (const name of ['2', ''])
			expect(od.sideNameProblem(side, name)).toBe(t('app.sideNameNumber'));
		for (const name of ['Pasted 1', 'works', '2 works', 'a/b'])
			expect(od.sideNameProblem(side, name), name).toBeUndefined();
	});

	it('open alone, as they were left', async () => {
		const { od } = await start();
		await od.openText('{"n": 1}');
		const first = od.shown;
		await od.openText('{"n": 2}');
		await od.takeBefore();
		const back = od.keepComparison()!;
		await od.openSide(od.shown.sides![0]);
		expect(od.shown).toBe(first);
		await od.reopenComparison(back);
		expect(keys(od)).toEqual(['Pasted 1', 'Pasted 2']);
	});

	it('are headed as the line above names them, a file named by digits among them', async () => {
		const { od } = await start();
		await od.openText('{"n": 1}');
		od.startCompare();
		await od.openFiles([new File(['{"n": 2}'], '2024')]);
		const keys = od.shown.sides?.map((s) => s.key);
		expect(keys).toEqual(['Pasted', '#2024']);
		expect(Object.keys(parseResponse(od.shown.text).value as object)).toEqual(
			keys
		);
	});

	it('refuse a name that would make a side the options of another', async () => {
		const { od, side } = await compared('{"n": 1}', '{"n": 2}');
		for (const name of ['works.aui.json', 'aui', 'x.aui'])
			expect(od.sideNameProblem(side, name), name).toBe(
				t('app.sideNameOptions')
			);
	});

	it('open one dropped with all that lay beside it', async () => {
		const { od } = await start();
		await od.openText('{"name": "pasted"}');
		od.startCompare();
		await od.openFiles([
			new File(['{"name": "x"}'], 'x.json'),
			new File(['.x {}'], 'x.css'),
			new File(['{"type": "object"}'], 'x.schema.json')
		]);
		await od.openSide(od.shown.sides![1]);
		expect(od.shown.shownName).toBe('x.json');
		expect(od.shown.written.css).toBe('.x {}');
		expect(od.shown.written.schema).toBe('{"type": "object"}');
	});

	it('open a file from where it is, and one dropped as it was read', async () => {
		const { od, ws } = await start();
		await od.openText('{"name": "pasted"}');
		od.startCompare();
		await od.openFile({ id: 'f', path: 'a.json' });
		expect(keys(od)).toEqual(['Pasted', 'a.json']);
		await od.openSide(od.shown.sides![1]);
		expect(ws.current).toEqual({ id: 'f', path: 'a.json' });

		await od.openText('{"name": "pasted"}');
		od.startCompare();
		await od.openFiles([
			new File(['{"name": "x"}'], 'x.json'),
			new File(['{"name": {"label": "X"}}'], 'x.aui.json')
		]);
		await od.openSide(od.shown.sides![1]);
		expect(od.shown.shownName).toBe('x.json');
		expect(od.shown.comparison).toBeUndefined();
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'X' } });
	});
});

describe('waiting for the other side of a comparison', () => {
	const A_JSON = { id: 'f', path: 'a.json' };

	it.each<[string, (od: OpenDocument) => Promise<unknown>]>([
		['a file of a folder', (od) => od.openFile({ id: 'f', path: 'c.json' })],
		['a file picked', (od) => od.openRemembered([{ id: 'c.json' }])],
		[
			'a file dropped',
			(od) => od.openFiles([new File(['{"name": "c"}'], 'c.json')])
		]
	])('takes %s, after the file open, its options along', async (_, open) => {
		const { od, ws } = await start();
		await od.openFile(A_JSON);
		od.startCompare();
		await open(od);
		expect(od.waiting).toBe(false);
		expect(ws.current).toBeUndefined();
		expect(parseResponse(od.shown.text).value).toEqual({
			a: { name: 'a' },
			c: { name: 'c' }
		});
		expect(JSON.stringify(od.shown.auiAround.parts)).toContain('Name of a');
		// Files alone keep their names: there is nothing to rename.
		expect(od.shown.sides).toBeUndefined();
	});

	it('keeps the document it started from first, whatever the names', async () => {
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'c.json' });
		od.startCompare();
		await od.openFile(A_JSON);
		expect(Object.keys(JSON.parse(od.shown.text) as object)).toEqual([
			'c',
			'a'
		]);
	});

	it('compares two single files by their rules file, as picking both does', async () => {
		const { od } = await start();
		await od.openFile({ id: 'a.json' });
		od.startCompare();
		await od.openFile({ id: 'c.json' });
		expect(od.shown.compared).toEqual([{ id: 'a.json' }, { id: 'c.json' }]);
	});

	it('asks about changes to the open file first, and stays on it', async () => {
		const { od, host } = await start();
		await od.openFile(A_JSON);
		od.shown.text = '{"name": "a, edited"}';
		od.startCompare();
		host.askToSave.mockResolvedValue(false);
		await od.openText('{"name": "b"}');
		expect(od.shown.comparison).toBeUndefined();
		host.askToSave.mockResolvedValue(true);
		await od.openText('{"name": "b"}');
		expect(host.askToSave).toHaveBeenCalledTimes(2);
		expect(parseResponse(od.shown.text).value).toMatchObject({
			'a.json': { name: 'a, edited' }
		});
	});

	it('ends when it is cancelled, or an example opens', async () => {
		const { od } = await start();
		await od.openText('[1]');
		od.startCompare();
		od.cancelCompare();
		await od.openText('[2]');
		expect(od.shown.text).toBe('[2]');
		od.startCompare();
		await od.openExample(allExamples.find((e) => e.id === 'orders')!);
		expect(od.shown.exampleId).toBe('orders');
		expect(od.waiting).toBe(false);
	});
});

describe('files the browser remembers, shown together', () => {
	const both = ['a.json', 'c.json'].map((path) => ({ id: 'f', path }));
	const kept = () =>
		new Promise((r) => setTimeout(r, 400)).then(() =>
			JSON.stringify({ ...localStorage })
		);

	it.each<[string, (od: OpenDocument, ws: Workspace) => Promise<unknown>]>([
		[
			'dropped',
			(od) =>
				od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }], {
					rules: false
				})
		],
		[
			'compared in their folder',
			async (od, ws) => {
				await ws.ensureLevel('f', '');
				const { read, unreadable, folderAui } = await ws.readPaths('f', [
					'a.json',
					'c.json'
				]);
				await od.openRead(read, unreadable, undefined, folderAui, {
					remembered: both
				});
			}
		]
	])('%s: nothing of them is kept in page storage', async (_, open) => {
		const { od, ws } = await start();
		await open(od, ws);
		expect(od.shown.text).toContain('"name"');
		expect(await kept()).not.toContain('name');
	});
});

describe('files compared, read again', () => {
	it('in another encoding: the same comparison, its rules file, what was typed beside it and view choices kept', async () => {
		const { od, host } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		const compared = od.shown.compared;
		od.shown.written.rulesName = 'calls.aui.json';
		od.shown.written.aui = '{"name": {"label": "Typed"}}';
		od.shown.written.css = '.typed {}';
		od.shown.written.schema = '{"type": "object"}';
		od.shown.written.viewEdits.choices.set(['name'], 'hidden', true);
		host.opened.mockClear();
		await od.readAs('c.json', 'windows-1252');
		expect(od.shown.compared).toBe(compared);
		expect(od.shown.written.rulesName).toBe('calls.aui.json');
		expect(od.shown.written.aui).toBe('{"name": {"label": "Typed"}}');
		expect(od.shown.written.css).toBe('.typed {}');
		expect(od.shown.written.schema).toBe('{"type": "object"}');
		expect(od.shown.written.viewEdits.choices.list).toHaveLength(1);
		expect(od.shown.guessed.map((f) => f.name)).toContain('c.json');
		expect(host.opened).not.toHaveBeenCalled();
	});

	it('Back keeps only files compared that show: an example’s files aren’t the ones read before', async () => {
		const { od } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		expect(od.keepComparison()).toBe(1);
		await od.openExample(
			allExamples.find((e) => e.id === 'arbitrary-ui-translations')!
		);
		expect(od.shown.comparison).toBeDefined();
		expect(od.keepComparison()).toBeUndefined();
	});
});

describe('a column renamed in the data', () => {
	const MASK = { mask: 'redact' };
	const DATA = 'email,n\nann,1\nbob,2\n';
	const at = { id: 'f', path: 'd.csv' };
	const onDisk = async (name: string) =>
		(await (await root.getFileHandle(name)).getFile()).text();
	const heldAui = async () => JSON.parse(await onDisk('d.aui.json')) as unknown;
	const options = (od: OpenDocument) => od.shown.auiRead.file;
	const toasts = () =>
		[...document.querySelectorAll('.au-toast')].map((e) => e.textContent);

	/** Renames a column as the preview does. */
	function rename(od: OpenDocument, from: string, to: string) {
		const doc = od.shown;
		const { value } = parseResponse(doc.text, 'd.csv');
		const start = doc.text.indexOf(from);
		const was = doc.text;
		const r = columnRenamed(value, [], from, to);
		const end = start + from.length;
		expect(od.write({ start, end, was: from, text: to, of: was })).toBe(
			undefined
		);
		od.renamed(doc, r, renamedLine(was, doc.text, start));
	}

	/** Opens d.csv with a mask on its email. */
	async function opened() {
		await writeFiles(root, {
			'd.csv': DATA,
			'd.aui.json': JSON.stringify({ email: MASK })
		});
		document.querySelectorAll('.au-toast').forEach((e) => e.remove());
		const started = await start();
		await started.od.openFile(at);
		return started;
	}

	it('while its options are half typed: they show on, are said not to follow, and do once they read', async () => {
		const { od } = await opened();
		od.shown.written.aui = '{"email":{"mask":"redact"},';
		od.shown.applyOptions();
		rename(od, 'email', 'mail');
		expect(options(od)).toEqual({ mail: MASK });
		await od.onDisk.save();
		expect(await onDisk('d.csv')).toBe(DATA.replace('email', 'mail'));
		expect(options(od)).toEqual({ mail: MASK });
		await expect.poll(toasts).toEqual([
			t('app.renameAuiInvalid', {
				kind: 'column',
				name: 'd.aui.json',
				from: 'email',
				to: 'mail'
			})
		]);
		od.shown.written.aui = '{"email":{"mask":"redact"},"n":{"label":"N"}}';
		await expect.poll(heldAui).toEqual({ mail: MASK, n: { label: 'N' } });
		expect(options(od)).toEqual({ mail: MASK, n: { label: 'N' } });
	});

	it('is saved where the aui file can’t be, and says which options don’t apply', async () => {
		const { od, ws } = await opened();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		onTestFinished(() => void vi.restoreAllMocks());
		const { saveSidecar } = ws;
		ws.saveSidecar = () => Promise.reject(new Error('locked'));
		rename(od, 'email', 'mail');
		await od.onDisk.save();
		expect(await onDisk('d.csv')).toBe(DATA.replace('email', 'mail'));
		expect(options(od)).toEqual({ mail: MASK });
		await expect.poll(toasts).toContain(
			t('app.renameAuiNotSaved', {
				kind: 'column',
				name: 'd.aui.json',
				from: 'email',
				to: 'mail'
			})
		);
		ws.saveSidecar = saveSidecar;
	});

	it('goes into the aui file as another program left it', async () => {
		const { od } = await opened();
		rename(od, 'email', 'mail');
		const theirs = { n: { label: 'Theirs' }, email: MASK };
		await writeFile(root, 'd.aui.json', JSON.stringify(theirs));
		await od.onDisk.save();
		await expect.poll(heldAui).toEqual({ n: { label: 'Theirs' }, mail: MASK });
		expect(od.onDisk.besideConflicts.aui).toBeUndefined();
	});

	it.each(['mine', 'theirs'] as const)(
		'waits for the reader’s pick where both typed there: %s',
		async (choice) => {
			const { od } = await opened();
			rename(od, 'email', 'mail');
			const label = (l: string) => ({ n: { label: l }, email: MASK });
			await writeFile(root, 'd.aui.json', JSON.stringify(label('Theirs')));
			od.shown.written.aui = JSON.stringify(label('Mine'));
			await od.onDisk.save();
			expect(od.onDisk.besideConflicts.aui).toBeDefined();
			expect(options(od)).toHaveProperty('mail', MASK);
			await od.settleBeside('aui', choice);
			const picked = choice === 'mine' ? 'Mine' : 'Theirs';
			await expect.poll(heldAui).toEqual({ n: { label: picked }, mail: MASK });
			expect(options(od)).toEqual({ n: { label: picked }, mail: MASK });
		}
	);

	it('is a side of a comparison by the names of the data compared', async () => {
		const { od } = await opened();
		rename(od, 'email', 'mail');
		const auiOf = async (side: ReturnType<typeof sideOfText>) =>
			JSON.parse((await side).read[1].decoded.text) as unknown;
		expect(await auiOf(sideOfText(od.shown))).toEqual({ mail: MASK });
		const file = await readFile(
			await (await root.getFileHandle('d.csv')).getFile()
		);
		expect(await auiOf(sideOfShown(od.shown, { read: [file] }))).toEqual({
			email: MASK
		});
	});

	it('in a file opened once: its options follow at once, and go back as it is read again in another encoding', async () => {
		const { od } = await start();
		await od.openFiles([
			new File([DATA], 'd.csv'),
			new File([JSON.stringify({ email: MASK })], 'd.aui.json')
		]);
		rename(od, 'email', 'mail');
		expect(JSON.parse(od.shown.written.aui)).toEqual({ mail: MASK });
		await od.readAs('d.csv', 'windows-1252');
		expect(od.shown.text).toBe(DATA);
		expect(options(od)).toEqual({ email: MASK });
	});

	it('in an example: the options kept for it stay by its own names', async () => {
		const { od } = await start();
		const orders = allExamples.find((e) => e.id === 'csv-export')!;
		await od.openExample(orders);
		const [first] = od.shown.text.split(/[,;\n]/);
		od.shown.written.aui = JSON.stringify({ [first]: MASK });
		await expect
			.poll(() => localStorage.getItem('arbitrary-ui:example-aui:csv-export'))
			.toContain(first);
		rename(od, first, 'given');
		expect(options(od)).toEqual({ given: MASK });
		await od.openExample(orders);
		expect(options(od)).toEqual({ [first]: MASK });
	});
});
