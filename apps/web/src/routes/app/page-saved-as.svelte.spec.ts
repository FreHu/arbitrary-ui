import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { EditorView } from '@codemirror/view';
import { beforeEach, expect, it, onTestFinished } from 'vitest';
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
		value: (options: { suggestedName: string }) => {
			// The browser opens no dialog without a click a moment before.
			expect(navigator.userActivation.isActive).toBe(true);
			suggested.push(options.suggestedName);
			const name = picked[opened++];
			return name
				? dir.getFileHandle(name, { create: true })
				: Promise.reject(new DOMException('no', 'AbortError'));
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
async function openedAlone(kept: Record<string, string> = {}) {
	await writeFile(dir, 'people.csv', PEOPLE);
	await putEntry({
		id: 'p',
		kind: 'file',
		name: 'people.csv',
		handle: await dir.getFileHandle('people.csv'),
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

it('Save view cancelled in the dialog leaves the view in the tab, to be saved from there', async () => {
	const dialogs = saveAs(undefined, DIALOG);
	await openedAlone();
	await press(t('app.saveViewUnsaved'));
	await expect.poll(dialogs).toBe(1);
	await pause();
	expect(await names()).toEqual(['people.csv']);
	expect(nameHeading()?.getAttribute('aria-sort')).toBe('ascending');
	await userEvent.keyboard('{Alt>}2{/Alt}');
	await expect.poll(() => typed()[1]).toContain('"sort"');
	await page.getByRole('tab', { name: /aui/i }).first().click();
	await press(t('app.saveBeside'));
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
	await press(t('app.saveViewUnsaved'));
	await expect.poll(() => typed()[1]).toContain('sort');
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
