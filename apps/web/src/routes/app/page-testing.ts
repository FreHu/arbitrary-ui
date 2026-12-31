// Opens the app's page for the specs of it (page-*.svelte.spec.ts), each a file by subject: one file runs on
// one page, so a long one holds up the whole suite. Importing it cleans up after each test of the file.
import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import { freshFolder, writeFiles } from '#web/workspace/opfs-testing.ts';
import { EditorView } from '@codemirror/view';
import '@arbitrary-ui/viewer/render/layout.css';
import Page from './+page.svelte';
import { asked, nameAsked, pasteAsked } from './ask.svelte';
import { KEPT_TEXT } from './kept-text';

export const testAddress = location.href;

/** Keeps an empty text from the last visit: the visit opens on no example. */
export const NOTHING_KEPT = { [KEPT_TEXT]: '{"text":""}' };

afterEach(async () => {
	// A question left open would open again over the next test's page.
	asked.current?.answer(false);
	nameAsked.current?.close();
	pasteAsked.current?.answer();
	// Gone before what it kept is: a page still up writes it again, and the next test starts from that.
	cleanup();
	history.replaceState(null, '', testAddress);
	localStorage.clear();
	sessionStorage.clear();
	for (const e of await listEntries()) await deleteEntry(e.id);
	Reflect.deleteProperty(window, 'opener');
});

/** Opens the app at `query` added to the address, as a fresh visit, the browser keeping `kept`. */
export async function openApp(
	query: Record<string, string> = {},
	kept: Record<string, string> = {},
	width = 1400
) {
	const url = new URL(testAddress);
	for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
	history.replaceState(null, '', url);
	localStorage.clear();
	for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
	await page.viewport(width, 1000);
	await render(Page);
}

/** Loads the page again as a refresh does: the same address, the tab's and the browser's storage. */
export async function refreshApp(width: number) {
	const query = Object.fromEntries(new URL(location.href).searchParams);
	const kept = { ...localStorage };
	cleanup();
	await openApp(query, kept, width);
}

/** Moves to `query` with the browser's Back or Forward, as a link the app wrote would. */
export function goBackTo(query: Record<string, string>) {
	const url = new URL(testAddress);
	for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
	history.pushState(null, '', url);
	dispatchEvent(new PopStateEvent('popstate'));
}

/** Pastes `text` on the page, as Ctrl+V does with the focus in no field; `taken`, by an editor. */
export function pasteText(text: string, taken = false) {
	const clipboardData = new DataTransfer();
	clipboardData.setData('text/plain', text);
	const e = new ClipboardEvent('paste', {
		clipboardData,
		bubbles: true,
		cancelable: true
	});
	if (taken) e.preventDefault();
	document.body.dispatchEvent(e);
}

/** Finds the editor on show. */
export function shownEditor() {
	const el = [...document.querySelectorAll<HTMLElement>('.cm-editor')].find(
		(e) => e.checkVisibility()
	);
	return el && EditorView.findFromDOM(el);
}

/** Gives the button that names the side `name` above a comparison. */
export const sideButton = (name: string) =>
	page.getByRole('status').getByRole('button', { name, exact: true });

/** Pastes two texts and compares them, as the second one offers to. */
export async function comparePasted() {
	pasteText('{"city":"Brno"}');
	await expect.element(page.getByText('Brno')).toBeVisible();
	pasteText('{"city":"Zlín"}');
	await page
		.getByRole('button', { name: t('folders.compare'), exact: true })
		.click();
}

/** Picks Rename for the side `name`, and gives its field. */
export async function renamingSide(name: string) {
	await sideButton(name).click();
	await page.getByRole('menuitem', { name: t('folders.rename') }).click();
	return page.getByRole('textbox', {
		name: t('common.newNameFor', { name })
	});
}

/** Returns the name the page carries for print and export, rendered whether shown or not. */
export const printedName = () =>
	document.querySelector('header.printed h1')?.textContent ?? '';

/** Finds the heading of a table's Name column. */
export const nameHeading = () =>
	[...document.querySelectorAll('thead th')].find((th) =>
		th.textContent.trim().startsWith('Name')
	);

/** Sorts the table on show by its Name column, as a click on its heading does. */
export async function sortByName() {
	await expect.poll(nameHeading).toBeTruthy();
	nameHeading()!.querySelector('button')!.click();
	await expect
		.poll(() => nameHeading()?.getAttribute('aria-sort'))
		.toBe('ascending');
}

/**
 * Remembers a folder holding `files` (by path), as if opened on a visit before: `page-spec`, unless
 * `as` names another place in the browser's private files and the id and name it's kept under.
 */
export async function rememberFolder(
	files: Record<string, string>,
	as = {
		dir: 'page-spec',
		id: 'f',
		name: 'page-spec'
	}
) {
	const top = await freshFolder(as.dir);
	await writeFiles(top, files);
	await putEntry({
		id: as.id,
		kind: 'folder',
		name: as.name,
		handle: top,
		openedAt: 1
	});
}

/** Forgets the home page's tile `name` through Forget in its right-click menu. */
export async function forgetTile(name: string) {
	await page.getByRole('link', { name }).click({ button: 'right' });
	await page
		.getByRole('menuitem', { name: t('folders.forget', { name }) })
		.click();
}

/** Finds the dialog that asks before a delete, once it shows, and checks its heading. */
export async function deleteDialog() {
	await expect
		.poll(() => document.querySelector('dialog h2')?.textContent)
		.toBe(t('folders.deleteTitle'));
	const dialog = document.querySelector('dialog')!;
	return {
		text: () => dialog.textContent,
		focused: () => document.activeElement?.textContent.trim(),
		button: (name: string) =>
			page.elementLocator(
				[...dialog.querySelectorAll('button')].find(
					(b) => b.textContent.trim() === name
				)!
			)
	};
}

/** Returns the names in the path above a folder's table, the last the one on show. */
export const trailNames = () =>
	[...document.querySelectorAll('#trail li')].map((li) =>
		li.textContent.trim()
	);

/** Finds the dialog that asks for a name, once it shows: its field and the button that uses it. */
export async function nameDialog(yes: string) {
	const field = page.getByRole('dialog').getByRole('textbox');
	await expect.element(field).toHaveFocus();
	return {
		field,
		use: page.getByRole('dialog').getByRole('button', { name: yes }),
		problem: () =>
			document.querySelector('dialog [role=alert]')?.textContent.trim()
	};
}

export const skipped = () => page.getByText(/^Skipped/);

export const ORDERS = 'Orders';

export const FILES = {
	'cities.json': '[{"city":"Brno"}]',
	'notes/plan.json': '{"step":"pack"}'
};

/**
 * Opens the app at `query` with no document beside Files (an empty editor, not the first visit's
 * example), the browser keeping `kept` too.
 */
export const openFolderApp = (
	query: Record<string, string> = {},
	kept: Record<string, string> = {}
) => openApp(query, { ...NOTHING_KEPT, ...kept });

/** Drops `handles` on the page, as files and folders dragged from the desktop, listing the files among them. */
export async function dropOnPage(handles: readonly FileSystemHandle[]) {
	const data = new DataTransfer();
	for (const h of handles)
		if (h instanceof FileSystemFileHandle) data.items.add(await h.getFile());
	const items = handles.map((h) => ({
		kind: 'file',
		getAsFileSystemHandle: () => Promise.resolve(h)
	}));
	const drop = new Event('drop', { bubbles: true, cancelable: true });
	Object.defineProperty(drop, 'dataTransfer', {
		value: { types: ['Files'], items, files: data.files }
	});
	dispatchEvent(drop);
}
