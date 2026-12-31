import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { EditorView } from '@codemirror/view';
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
	freshFolder,
	writeFile,
	writeFiles
} from '#web/workspace/opfs-testing.ts';
import { putEntry } from '#web/workspace/store.ts';
import {
	nameHeading,
	NOTHING_KEPT,
	openApp,
	pasteText,
	rememberFolder,
	sortByName
} from './page-testing';

/*
 * A pasted text saved as a file: what was set for it goes along, not saved beside the file yet.
 */

const PEOPLE = 'name,email\nCid,cid@example.com\nAnn,ann@example.com\n';
const AUI = '{"email":{"mask":"redact"},"name":{"label":"Name of"}}';
const CSS = '.mine {}';
const SCHEMA = '{"title":"Mine"}';

let dir: FileSystemDirectoryHandle;
beforeEach(async () => {
	dir = await freshFolder('page-saved-as');
});

const held = async (name: string) =>
	(await (await dir.getFileHandle(name)).getFile()).text();
const names = async () => {
	const all: string[] = [];
	for await (const name of dir.keys()) all.push(name);
	return all.sort();
};

/** Holds the names the dialogs were given. */
let suggested: string[] = [];

/** Answers the browser's save dialogs with `name` in the folder, or as cancelled; gives how many opened. */
function saveAs(...picked: (string | undefined)[]) {
	const was = Object.getOwnPropertyDescriptor(window, 'showSaveFilePicker');
	let opened = 0;
	suggested = [];
	Object.defineProperty(window, 'showSaveFilePicker', {
		configurable: true,
		value: async (options: { suggestedName: string }) => {
			// The browser opens no dialog without a click a moment before.
			expect(navigator.userActivation.isActive).toBe(true);
			suggested.push(options.suggestedName);
			const name = picked[opened++];
			if (!name) throw new DOMException('no', 'AbortError');
			// Emptied as it is picked, as the browser does.
			await writeFile(dir, name, '');
			// The page has the focus back before it has the file, and looks at the disk.
			dispatchEvent(new Event('focus'));
			await pause();
			return dir.getFileHandle(name);
		}
	});
	onTestFinished(() => {
		if (was) Object.defineProperty(window, 'showSaveFilePicker', was);
		else Reflect.deleteProperty(window, 'showSaveFilePicker');
	});
	return () => opened;
}

/** Lists what the tabs hold: the data, options, CSS and schema. */
const tabs = () =>
	[...document.querySelectorAll<HTMLElement>('.cm-editor')].map((e) =>
		EditorView.findFromDOM(e)!
	);
const typed = () => tabs().map((v) => v.state.doc.toString());

const emails = () =>
	[...document.querySelectorAll('.au-td[data-key="email"]')].map(
		(td) => td.textContent
	);
const isMasked = () =>
	emails().length === 2 && emails().every((s) => !s.includes('@'));
/** Waits past the pause after which the tabs beside the data are written. */
const pause = () => new Promise((r) => setTimeout(r, 400));
const press = (name: string) =>
	page.getByRole('button', { name, exact: true }).click();

/** Pastes the people, and sets options, CSS, a schema and a sort for them. */
async function pasted() {
	await openApp({ layout: 'side', panes: 'editor,preview' }, NOTHING_KEPT);
	pasteText(PEOPLE);
	await expect.poll(() => emails().length).toBe(2);
	// The editors' key: pasting shows the preview beside Files.
	await userEvent.keyboard('{Alt>}2{/Alt}');
	for (const [i, insert] of [AUI, CSS, SCHEMA].entries())
		tabs()[i + 1].dispatch({ changes: { from: 0, insert } });
	await expect.poll(isMasked).toBe(true);
	await sortByName();
}
const save = () => userEvent.keyboard('{Control>}s{/Control}');
const saved = (name: string) =>
	expect.poll(() => document.title).toContain(name.split('.')[0]);
const sorted = () =>
	document.querySelector('thead th[aria-sort="ascending"]')?.textContent;

it.each(['people.csv', 'people.txt'])(
	'opens %s with everything set for the text, and Save view asks where its aui file goes',
	async (name) => {
		const dialogs = saveAs(name, 'people.aui.json');
		await pasted();
		await save();
		await saved(name);
		await pause();
		expect(isMasked()).toBe(true);
		expect(sorted()).toContain('Name of');
		expect(typed()).toEqual([PEOPLE, AUI, CSS, SCHEMA]);
		expect(await names()).toEqual([name]);
		expect(dialogs()).toBe(1);

		await press(t('app.saveViewUnsaved'));
		await expect.poll(names).toEqual(['people.aui.json', name].sort());
		await expect.poll(() => held('people.aui.json')).toContain('sort');
		await expect.poll(() => typed()[1]).toBe(await held('people.aui.json'));
		expect(dialogs()).toBe(2);
	}
);

const DIALOG = 'people.aui.json';
/** Opens people.csv by itself, sorted. */
async function openedAlone(kept: Record<string, string> = {}, aui?: string) {
	await writeFile(dir, 'people.csv', PEOPLE);
	if (aui !== undefined) await writeFile(dir, DIALOG, aui);
	await putEntry({
		id: 'p',
		kind: 'file',
		name: 'people.csv',
		handle: await dir.getFileHandle('people.csv'),
		...(aui !== undefined && { aui: await dir.getFileHandle(DIALOG) }),
		openedAt: 1
	});
	await openApp(
		{ layout: 'side', panes: 'editor,preview' },
		{ ...NOTHING_KEPT, ...kept }
	);
	await page.getByRole('link', { name: 'people.csv' }).click();
	await expect.poll(() => emails().length).toBe(2);
	await sortByName();
}
/** Sorts by Name the other way. */
const sortBack = async () => {
	nameHeading()!.querySelector('button')!.click();
	await expect
		.poll(() => nameHeading()?.getAttribute('aria-sort'))
		.toBe('descending');
};

it('Save view of a file opened by itself asks once where its aui file goes, then writes there', async () => {
	const dialogs = saveAs(DIALOG);
	await openedAlone();
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG).catch(() => '')).toContain('"sort"');
	expect(suggested).toEqual([DIALOG]);
	await sortBack();
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG)).toContain('desc');
	expect(dialogs()).toBe(1);
});

it('Save view cancelled in the dialog leaves everything as it was, to be saved still', async () => {
	const dialogs = saveAs(undefined, DIALOG);
	await openedAlone();
	await press(t('app.saveViewUnsaved'));
	await expect.poll(dialogs).toBe(1);
	await pause();
	expect(await names()).toEqual(['people.csv']);
	expect(nameHeading()?.getAttribute('aria-sort')).toBe('ascending');
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG).catch(() => '')).toContain('"sort"');
});

it('Save view finds the aui file beside a file of an open folder, and puts the view into it', async () => {
	const dialogs = saveAs();
	await writeFile(dir, DIALOG, AUI);
	await rememberFolder(
		{},
		{ dir: 'page-saved-as', id: 's', name: 'page-saved-as' }
	);
	await writeFile(dir, DIALOG, AUI);
	await openedAlone();
	expect(isMasked()).toBe(false);
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG)).toContain('"sort"');
	expect(JSON.parse(await held(DIALOG))).toMatchObject(
		JSON.parse(AUI) as object
	);
	expect(dialogs()).toBe(0);
	await expect.poll(isMasked).toBe(true);
});

it('Save view with the data itself picked says so, and leaves it as it was', async () => {
	saveAs('people.csv', DIALOG);
	await openedAlone();
	await press(t('app.saveViewUnsaved'));
	await expect
		.element(
			page.getByText(
				t('app.pickedIsData', { name: 'people.csv', suggested: DIALOG })
			)
		)
		.toBeVisible();
	expect(await held('people.csv')).toBe(PEOPLE);
	expect(await names()).toEqual(['people.csv']);
	dispatchEvent(new Event('focus'));
	await pause();
	expect(emails()).toHaveLength(2);
	expect(page.getByText(t('app.conflict')).query()).toBeNull();
	// Still to be saved.
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG).catch(() => '')).toContain('"sort"');
});

it('Always save opens no dialog by itself: the first Save view does, and changes save at once from there', async () => {
	const dialogs = saveAs(DIALOG);
	await openedAlone({ 'arbitrary-ui:saves-view': 'on' });
	await pause();
	expect(dialogs()).toBe(0);
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG).catch(() => '')).toContain('"sort"');
	await sortBack();
	await expect.poll(() => held(DIALOG)).toContain('desc');
	expect(dialogs()).toBe(1);
});

it('keeps it for the file while others open, and the browser asks before the tab closes', async () => {
	const asksToClose = () => {
		const leaving = new Event('beforeunload', { cancelable: true });
		dispatchEvent(leaving);
		return leaving.defaultPrevented;
	};
	saveAs('people.csv', undefined);
	await pasted();
	expect(asksToClose()).toBe(false);
	await save();
	await saved('people.csv');
	const before = typed();
	pasteText('[{"city":"Brno"},{"city":"Oslo"}]');
	await expect.element(page.getByText('Brno').first()).toBeVisible();
	expect(asksToClose()).toBe(true);
	// Files, whose Home lists it.
	if (!page.getByRole('link', { name: 'people.csv' }).query())
		await userEvent.keyboard('{Alt>}1{/Alt}');
	await page.getByRole('link', { name: 'people.csv' }).click();
	await expect.poll(() => emails().length).toBe(2);
	expect(isMasked()).toBe(true);
	// An editor out of sight takes a text once it shows.
	await userEvent.keyboard('{Alt>}2{/Alt}');
	await expect.poll(typed).toEqual(before);
	expect(await names()).toEqual(['people.csv']);
});

it('leaves the aui file beside a name in an open folder to the reader', async () => {
	await rememberFolder(
		{},
		{ dir: 'page-saved-as', id: 's', name: 'page-saved-as' }
	);
	const theirs = '{"name":{"label":"Theirs"}}';
	await writeFiles(dir, { 'people.csv': 'old\n1\n' });
	await writeFile(dir, 'people.aui.json', theirs);
	saveAs('people.csv');
	await pasted();
	await save();
	await expect
		.element(
			page.getByText(t('app.conflictBeside', { name: 'people.aui.json' }))
		)
		.toBeVisible();
	expect(isMasked()).toBe(true);
	expect(await held('people.aui.json')).toBe(theirs);
	expect(await held('people.csv')).toBe(PEOPLE);
	await press(t('app.keepMine'));
	await expect.poll(() => held('people.aui.json')).toBe(AUI);
	expect(isMasked()).toBe(true);
});

it('stays as it is where the dialog is cancelled', async () => {
	const dialogs = saveAs(undefined);
	await pasted();
	const before = typed();
	await save();
	await expect.poll(dialogs).toBe(1);
	await pause();
	expect(typed()).toEqual(before);
	expect(isMasked()).toBe(true);
	expect(await names()).toEqual([]);
});

/** Has the browser let the page only read files until it asks, as it does for files picked open; counts the asks. */
function readOnly() {
	let may: PermissionState = 'prompt';
	vi.spyOn(
		FileSystemFileHandle.prototype,
		'queryPermission'
	).mockImplementation((d) =>
		Promise.resolve(d?.mode === 'readwrite' ? may : 'granted')
	);
	const asked = vi
		.spyOn(FileSystemFileHandle.prototype, 'requestPermission')
		.mockImplementation(() => {
			expect(navigator.userActivation.isActive).toBe(true);
			return Promise.resolve((may = 'granted'));
		});
	onTestFinished(() => void vi.restoreAllMocks());
	return asked;
}
/** Gives what the open menu says. */
const menu = () => document.querySelector('[role="menu"]')?.textContent ?? '';
const saveButton = (name: string) =>
	page.getByRole('button', { name, exact: true });

it.each([
	['Save view', {}],
	[
		'Always save, which waits for the click',
		{ 'arbitrary-ui:saves-view': 'on' }
	]
])(
	'an aui file picked with its data is asked to be written: %s',
	async (_, kept) => {
		const dialogs = saveAs();
		const asked = readOnly();
		await openedAlone(kept, AUI);
		await pause();
		await pause();
		expect(asked).not.toHaveBeenCalled();
		expect(await held(DIALOG)).toBe(AUI);
		await press(t('app.saveViewUnsaved'));
		await expect.poll(() => held(DIALOG)).toContain('"sort"');
		expect(asked).toHaveBeenCalledOnce();
		expect(dialogs()).toBe(0);
		await expect.element(saveButton(t('app.saveView'))).toBeVisible();
	}
);

it('an aui file that can’t be written leaves the view unsaved, and the next click writes it once it can', async () => {
	await openedAlone({}, AUI);
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const locked = vi
		.spyOn(FileSystemFileHandle.prototype, 'createWritable')
		.mockRejectedValue(
			new DOMException('locked', 'NoModificationAllowedError')
		);
	onTestFinished(() => void vi.restoreAllMocks());
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => locked.mock.calls.length).toBeGreaterThan(0);
	await pause();
	await pause();
	await expect.element(saveButton(t('app.saveViewUnsaved'))).toBeVisible();
	expect(await held(DIALOG)).toBe(AUI);
	locked.mockRestore();
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => held(DIALOG)).toContain('"sort"');
	await expect.element(saveButton(t('app.saveView'))).toBeVisible();
});

it('options typed for a file without an aui file are unsaved until it has one, and no such file is listed', async () => {
	const dialogs = saveAs(DIALOG);
	await writeFile(dir, 'people.csv', PEOPLE);
	await openedAlone();
	await page.getByRole('button', { name: t('app.viewMenu') }).click();
	await page
		.getByRole('menuitem', { name: t('app.discardViewChanges') })
		.click();
	await expect.element(saveButton(t('app.saveView'))).toBeVisible();
	await userEvent.keyboard('{Alt>}2{/Alt}');
	tabs()[1].dispatch({ changes: { from: 0, insert: AUI } });
	await expect.element(saveButton(t('app.saveViewUnsaved'))).toBeVisible();
	await page.getByRole('button', { name: t('app.viewMenu') }).click();
	await expect.poll(menu).toContain(t('app.saveView'));
	expect(menu()).not.toContain(DIALOG);
	await page.getByRole('menuitem', { name: t('app.saveView') }).click();
	await expect.poll(() => held(DIALOG).catch(() => '')).toBe(AUI);
	expect(dialogs()).toBe(1);
	await expect.element(saveButton(t('app.saveView'))).toBeVisible();
	await page.getByRole('button', { name: t('app.viewMenu') }).click();
	await expect.poll(menu).toContain(DIALOG);
});
