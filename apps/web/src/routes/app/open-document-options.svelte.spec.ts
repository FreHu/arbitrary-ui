// The options of the open document as its data changes under them: a column renamed, a text saved as a file.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { columnRenamed } from '@arbitrary-ui/core/infer/column-renamed';
import { renamedLine } from '@arbitrary-ui/core/infer/waiting-renames';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { writeFile, writeFiles } from '#web/workspace/opfs-testing.ts';
import type { OpenDocument } from './open-document.svelte.ts';
import {
	allExamples,
	root,
	start,
	stop
} from './open-document-testing.svelte.ts';
import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
import { sideOfShown, sideOfText } from './sides.ts';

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

describe('a document no file holds, saved as a new file', () => {
	const AUI = '{"name":{"mask":"redact"}}';

	it.each([
		[
			'a file opened once',
			(od: OpenDocument) =>
				od.openFiles([
					new File(['{"name":"x"}'], 'x.json'),
					new File([AUI], 'x.aui.json')
				])
		],
		[
			'an example edited',
			async (od: OpenDocument) => {
				await od.openExample(allExamples.find((e) => e.id === 'orders')!);
				od.shown.written.aui = AUI;
				od.shown.text = '{"name":"x"}';
				od.typed();
			}
		]
	])('takes everything written on it along: %s', async (_, open) => {
		const { od, ws } = await start();
		await open(od);
		const was = od.shown;
		was.written.viewEdits.choices.set(['name'], 'hidden', true);
		await writeFile(root, 'new.json', was.text);
		const [at] = await ws.addFiles([await root.getFileHandle('new.json')]);
		await od.openSaved(at, was);
		expect(ws.current).toEqual(at);
		expect(od.shown).not.toBe(was);
		expect(JSON.stringify(od.shown.written)).toBe(JSON.stringify(was.written));
		expect(od.shown.auiRead.file).toEqual(JSON.parse(AUI));
		// Held as not saved: the tab offers to.
		await expect.poll(() => od.onDisk.needsPick.aui).toBe(true);
		await expect(root.getFileHandle('new.aui.json')).rejects.toThrow();
	});

	it('shows what the file has beside it of a kind the text had none of', async () => {
		const { od, ws } = await start();
		await od.openText('{"name":"x"}');
		od.shown.written.css = '.mine {}';
		const [at] = await ws.addFiles(
			await Promise.all(
				['a.json', 'a.aui.json', 'a.css'].map((n) => root.getFileHandle(n))
			)
		);
		await od.openSaved(at, od.shown);
		expect(od.shown.written.aui).toContain('Name of a');
		expect(od.shown.written.css).toBe('.mine {}');
		await expect
			.poll(() => od.onDisk.besideConflicts)
			.toEqual({
				css: '.a {}'
			});
	});

	/** Opens a text with `aui` as its options, saved as new.csv; what is set on it before that is `set`'s. */
	async function savedText(set: (od: OpenDocument) => void) {
		const started = await start();
		const { od, ws } = started;
		await od.openText('email,n\nann,1\nbob,2\n', 'new.csv');
		set(od);
		od.shown.applyOptions();
		await writeFile(root, 'new.csv', od.shown.text);
		const [at] = await ws.addFiles([await root.getFileHandle('new.csv')]);
		const was = od.shown;
		await od.openSaved(at, was);
		return { ...started, at, was };
	}
	const OPTIONS = '{"email":{"mask":"redact"}}';

	it('is kept for the file while others open, until a file beside it holds it', async () => {
		const { od, ws, at } = await savedText(({ shown: { written } }) => {
			written.aui = OPTIONS;
			written.css = '.mine {}';
			written.schema = '{"title":"Mine"}';
			written.viewEdits.choices.set(['n'], 'hidden', true);
		});
		const { written } = od.shown;
		const set = JSON.stringify(written);
		expect(od.unsavedBeside).toBe(true);
		await od.openFile({ id: 'f', path: 'a.json' });
		expect(od.shown.written.aui).toContain('Name of a');
		expect(od.unsavedBeside).toBe(true);
		await od.openFile(at);
		expect(JSON.stringify(od.shown.written)).toBe(set);
		expect(od.shown.auiRead.file).toEqual(JSON.parse(OPTIONS));

		// A file each beside it: from there on, it is as on disk.
		const beside = { 'new.aui.json': OPTIONS, 'new.css': '.mine {}' };
		await writeFiles(root, { ...beside, 'new.schema.json': written.schema });
		const handles = ['new.csv', ...Object.keys(beside), 'new.schema.json'];
		await ws.addFiles(
			await Promise.all(handles.map((n) => root.getFileHandle(n)))
		);
		await od.openFile(at);
		await expect.poll(() => od.unsavedBeside).toBe(false);
		await od.openFile({ id: 'f', path: 'a.json' });
		await writeFile(root, 'new.css', '.theirs {}');
		await od.openFile(at);
		expect(od.shown.written.css).toBe('.theirs {}');
		expect(od.shown.written.viewEdits.choices.kept).toEqual(
			new ViewEdits().choices.kept
		);
		expect(od.onDisk.besideConflicts.css).toBeUndefined();
	});

	it('is kept for the file where it was set in the view alone', async () => {
		const { od, at } = await savedText(({ shown }) =>
			shown.written.viewEdits.choices.set(['email'], 'mask', 'redact')
		);
		const set = JSON.stringify(od.shown.written.viewEdits);
		expect(set).toContain('redact');
		await od.openText('[1]');
		await od.openFile(at);
		expect(JSON.stringify(od.shown.written.viewEdits)).toBe(set);
	});

	it.each([
		['typed in its tab', false],
		['set in the view', true]
	])(
		'is kept for the file opened from its folder too: %s',
		async (_, inView) => {
			const { od, at } = await savedText(({ shown: { written } }) => {
				if (inView) written.viewEdits.choices.set(['email'], 'mask', 'redact');
				else written.aui = OPTIONS;
			});
			const shows = () =>
				inView
					? od.shown.written.viewEdits.choices.list.map((c) => c.value)
					: od.shown.auiRead.file;
			const set = shows();
			const inFolder = { id: 'f', path: 'new.csv' };
			await od.openFile(inFolder);
			expect(shows()).toEqual(set);
			// Beside a folder's file, options are written as typed.
			if (!inView)
				await expect
					.poll(async () =>
						(await (await root.getFileHandle('new.aui.json')).getFile()).text()
					)
					.toBe(OPTIONS);
			await od.openFile({ id: 'f', path: 'a.json' });
			await od.openFile(at);
			expect(shows()).toEqual(set);
		}
	);

	it.each([
		['typed in its tab', false],
		['set in the view', true]
	])(
		'is kept where a text with nothing set is saved over the file: %s',
		async (_, inView) => {
			const { od, ws, at } = await savedText(({ shown: { written } }) => {
				if (inView) written.viewEdits.choices.set(['email'], 'mask', 'redact');
				else written.aui = OPTIONS;
				written.css = '.kept {}';
			});
			const view = JSON.stringify(od.shown.written.viewEdits);
			await od.openText('email,n\ncat,3\ndan,4\n', 'new.csv');
			od.shown.written.css = '.newer {}';
			const doc = od.shown;
			await writeFile(root, 'new.csv', doc.text);
			await ws.addFiles([await root.getFileHandle('new.csv')]);
			await od.openSaved(at, doc);
			expect(od.shown.text).toContain('cat');
			expect(od.shown.written.aui).toBe(inView ? '' : OPTIONS);
			expect(JSON.stringify(od.shown.written.viewEdits)).toBe(view);
			expect(od.shown.written.css).toBe('.newer {}');
		}
	);

	it('is let go with the file, and with everything', async () => {
		const set = ({ shown }: OpenDocument) => void (shown.written.aui = OPTIONS);
		const { od, ws, at } = await savedText(set);
		await od.openText('[1]');
		await ws.forget(at.id);
		expect(od.unsavedBeside).toBe(false);
		stop();
		const next = await savedText(set);
		next.od.closeAll();
		expect(next.od.unsavedBeside).toBe(false);
	});

	it('goes on with options half typed as they last read, and with a rename they still owe', async () => {
		const { od } = await savedText((od) => {
			const doc = od.shown;
			doc.written.aui = OPTIONS;
			doc.applyOptions();
			doc.written.aui = OPTIONS.slice(0, -1);
			const was = doc.text;
			const r = columnRenamed(
				parseResponse(was, 'new.csv').value,
				[],
				'email',
				'mail'
			);
			od.write({ start: 0, end: 5, was: 'email', text: 'mail', of: was });
			od.renamed(doc, r, renamedLine(was, doc.text, 0));
		});
		const mail = { mail: { mask: 'redact' } };
		expect(od.shown.auiRead.file).toEqual(mail);
		od.shown.written.aui = OPTIONS;
		await expect.poll(() => JSON.parse(od.shown.written.aui)).toEqual(mail);
		expect(od.shown.auiRead.file).toEqual(mail);
	});

	it('is the file’s own: what is saved or changed there leaves the text as it was', async () => {
		const { od, was } = await savedText(({ shown }) =>
			shown.written.viewEdits.choices.set(['email'], 'mask', 'redact')
		);
		const set = JSON.stringify(was.written.viewEdits);
		od.shown.written.viewEdits.discard();
		expect(JSON.stringify(was.written.viewEdits)).toBe(set);
		expect(od.shown.written.renames).not.toBe(was.written.renames);
	});
});
