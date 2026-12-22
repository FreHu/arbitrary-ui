// The open document against the browser's private file system (OPFS): every way in replaces the
// whole document, and reading the same one again keeps what the reader changed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '@arbitrary-ui/examples';
import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import {
	freshFolder,
	writeFile,
	writeFiles
} from '#web/workspace/opfs-testing.ts';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import { Workspace } from '#web/workspace/workspace.svelte.ts';
import { OpenDocument } from './open-document.svelte.ts';
import { BESIDE_FIELD, ShownDoc } from './shown-doc.svelte.ts';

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
afterEach(() => stop());

/** Starts an OpenDocument over the workspace remembered above, its host's calls counted. */
async function start() {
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
		closed: vi.fn(),
		locale: () => undefined,
		askUtf8: () => Promise.resolve(false)
	};
	let od!: OpenDocument;
	stop = $effect.root(() => {
		od = new OpenDocument({ ws, examples: allExamples, parsed }, host);
	});
	return { od, ws, host, parsed };
}

/** Marks what a field of the document before held, to tell it from what a new one starts with. */
const MARK = Object.freeze({ mark: 'the document before' });
/** Marks the files beside the data, which are written as text when another document opens. */
const TEXT_MARK = 'the document before';
const BESIDE: readonly string[] = Object.values(BESIDE_FIELD);

/** Lists ShownDoc's fields: every accessor that can be set, so a field added later is checked too. */
const FIELDS = Object.entries(
	Object.getOwnPropertyDescriptors(ShownDoc.prototype)
)
	.filter(([, d]) => d.set)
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
					'auiText',
					'opened',
					'auiRead',
					'jumpedTo',
					'cursorPath',
					'searchable',
					'schemaErrors'
				])
			);
			const before = od.shown as unknown as Record<string, unknown>;
			for (const f of FIELDS) before[f] = BESIDE.includes(f) ? TEXT_MARK : MARK;
			host.read.mockClear();
			// What is beside the file before is written as it is left: not here, where it holds marks.
			ws.saveSidecar = () => Promise.resolve('saved');
			await open(od);
			const now = od.shown as unknown as Record<string, unknown>;
			expect(now).not.toBe(before);
			for (const f of FIELDS) {
				expect(now[f], f).not.toBe(MARK);
				expect(now[f], f).not.toBe(TEXT_MARK);
			}
			brings(od, ws);
			// Read once, as it opened, not after a typing pause.
			expect(host.read).toHaveBeenCalledOnce();
		}
	);

	it('keeps the answers on images from the web by document: back at it they hold, another asks', async () => {
		const { od } = await start();
		const answersTo = async (open: () => unknown) => {
			await open();
			return od.shown.imageAnswers;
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
		const kept = od.keepComparison([])!;
		od.openText('[1]');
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
		od.shown.applyOptions('{"name": ');
		expect(od.shown.auiRead.invalid).toBeTruthy();
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Name of a' } });
	});

	it('files that don’t read leave what shows, and say so', async () => {
		const { od, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		const before = od.shown;
		host.opened.mockClear();
		od.openRead([], [{ name: 'gone.json', error: 'not found' }]);
		expect(od.shown).toBe(before);
		expect(od.shown.skippedFiles).toEqual([
			{ name: 'gone.json', error: 'not found' }
		]);
		expect(host.opened).not.toHaveBeenCalled();
	});

	it('an example loading late doesn’t show over what opened meanwhile', async () => {
		const { od } = await start();
		const late = od.openExample(allExamples.find((e) => e.id === 'orders')!);
		od.openText('{"meanwhile": true}');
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

describe('the open file going', () => {
	it('deleted here, closes: nothing of it shows or is kept', async () => {
		const { od, ws, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.remove('f', 'a.json');
		expect(od.shown.text).toBe('');
		expect(od.shown.auiText).toBe('');
		expect(od.shown.css).toBe('');
		expect(host.closed).toHaveBeenCalledOnce();
	});

	it('its folder forgotten, closes', async () => {
		const { od, ws, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.forget('f');
		expect(od.shown.text).toBe('');
		expect(host.closed).toHaveBeenCalledOnce();
	});

	it('one of files compared forgotten, closes them: nothing of either shows or is kept', async () => {
		const { od, ws, host } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		expect(od.shown.compared).toHaveLength(2);
		await ws.forget('c.json');
		expect(od.shown.text).toBe('');
		expect(od.shown.compared).toEqual([]);
		expect(host.closed).toHaveBeenCalledOnce();
	});

	it('a file forgotten that isn’t shown leaves what shows', async () => {
		const { od, ws, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.forget('c.json');
		expect(od.shown.text).toBe('{"name": "a"}');
		expect(host.closed).not.toHaveBeenCalled();
	});

	it('another file deleted leaves it open', async () => {
		const { od, ws, host } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		await ws.remove('f', 'c.json');
		expect(od.shown.text).toBe('{"name": "a"}');
		expect(host.closed).not.toHaveBeenCalled();
	});
});

describe('the open file changed on disk', () => {
	it('shows what is on disk now, and keeps what was typed beside it and has no file yet', async () => {
		const { od } = await start();
		// Opened by itself: no aui file, CSS or schema until the reader picks one.
		await od.openFile({ id: 'c.json' });
		od.shown.auiText = '{"name": {"label": "Typed"}}';
		od.shown.applyOptions(od.shown.auiText);
		od.shown.css = '.typed {}';
		od.shown.schemaText = '{"type": "object"}';
		await writeFile(root, 'c.json', '{"name": "c, a line longer"}');
		await od.onDisk.reloadIfChanged();
		expect(od.shown.text).toBe('{"name": "c, a line longer"}');
		expect(od.shown.auiText).toBe('{"name": {"label": "Typed"}}');
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Typed' } });
		expect(od.shown.css).toBe('.typed {}');
		expect(od.shown.schemaText).toBe('{"type": "object"}');
	});

	it('takes from the disk each file beside it that the reader left as it was', async () => {
		const { od } = await start();
		await od.openFile({ id: 'f', path: 'a.json' });
		// Half-typed: never written, so the disk holds another.
		od.shown.auiText = '{"name": ';
		await writeFiles(root, {
			'a.json': '{"name": "a, changed"}',
			'a.css': '.changed {}'
		});
		await od.onDisk.reloadIfChanged();
		expect(od.shown.text).toBe('{"name": "a, changed"}');
		expect(od.shown.auiText).toBe('{"name": ');
		expect(od.shown.css).toBe('.changed {}');
		expect(od.shown.appliedCss).toBe('.changed {}');
	});
});

describe('files compared, read again', () => {
	it('in another encoding: the same comparison, its rules file, what was typed beside it and view choices kept', async () => {
		const { od, host } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		const compared = od.shown.compared;
		od.shown.rulesName = 'calls.aui.json';
		od.shown.auiText = '{"name": {"label": "Typed"}}';
		od.shown.css = '.typed {}';
		od.shown.schemaText = '{"type": "object"}';
		od.shown.viewEdits.choices.set(['name'], 'hidden', true);
		host.opened.mockClear();
		od.readAs('c.json', 'windows-1252');
		expect(od.shown.compared).toBe(compared);
		expect(od.shown.rulesName).toBe('calls.aui.json');
		expect(od.shown.auiText).toBe('{"name": {"label": "Typed"}}');
		expect(od.shown.css).toBe('.typed {}');
		expect(od.shown.schemaText).toBe('{"type": "object"}');
		expect(od.shown.viewEdits.choices.list).toHaveLength(1);
		expect(od.shown.guessed.map((f) => f.name)).toContain('c.json');
		expect(host.opened).not.toHaveBeenCalled();
	});

	it('Back keeps only files compared that show: an example’s files aren’t the ones read before', async () => {
		const { od } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		expect(od.keepComparison([])).toBe(1);
		await od.openExample(
			allExamples.find((e) => e.id === 'arbitrary-ui-translations')!
		);
		expect(od.shown.comparison).toBeDefined();
		expect(od.keepComparison([])).toBeUndefined();
	});

	it('Back shows them again as kept: rules file, options, CSS, schema and view choices', async () => {
		const { od } = await start();
		await od.openRemembered([{ id: 'a.json' }, { id: 'c.json' }]);
		od.shown.rulesName = 'calls.aui.json';
		od.shown.auiText = '{"name": {"label": "Typed"}}';
		od.shown.css = '.typed {}';
		od.shown.schemaText = '{"type": "object"}';
		const id = od.keepComparison([
			{ path: ['name'], option: 'hidden', value: true }
		])!;
		od.openText('{}');
		od.reopenComparison(id);
		expect(od.shown.compared).toEqual([{ id: 'a.json' }, { id: 'c.json' }]);
		expect(od.shown.rulesName).toBe('calls.aui.json');
		expect(od.shown.auiRead.file).toEqual({ name: { label: 'Typed' } });
		expect(od.shown.appliedCss).toBe('.typed {}');
		expect(od.shown.schemaText).toBe('{"type": "object"}');
		expect(od.shown.viewEdits.choices.list).toHaveLength(1);
	});
});
