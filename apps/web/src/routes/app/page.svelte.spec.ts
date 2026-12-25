import { EDITING_KEY } from '@arbitrary-ui/viewer/render/edit-mode.svelte.ts';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import {
	freshFolder,
	writeFile,
	writeFiles
} from '#web/workspace/opfs-testing.ts';
import { decks } from '#web/workspace/test-plugin.ts';
import { handOver, takeHandedOver } from '#web/workspace/handover.ts';
import { EditorView } from '@codemirror/view';
import { undo } from '@codemirror/commands';
import Page from './+page.svelte';
import { asked, nameAsked, pasteAsked } from './ask.svelte';
import { OpenDocument } from './open-document.svelte';
import { openFiles } from './open-files-testing';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { KEPT_TEXT, KEPT_WRITTEN } from './kept-text';
import { watchCopies } from '@arbitrary-ui/viewer/render/clipboard-testing';
import {
	tapSize,
	touchScreen,
	pastScreenEdges,
	keyboardShows
} from '@arbitrary-ui/viewer/render/touch-testing';
import {
	fromMore,
	menuLines,
	rightClick
} from '@arbitrary-ui/viewer/render/table-testing';

/*
 * The app page as a whole: what opens replaces what showed, and nothing of the document before
 * stays behind (its banners, its name, its file).
 */

const testAddress = location.href;

/** Keeps an empty text from the last visit: the visit opens on no example. */
const NOTHING_KEPT = { [KEPT_TEXT]: '{"text":""}' };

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
async function openApp(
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
async function refreshApp(width: number) {
	const query = Object.fromEntries(new URL(location.href).searchParams);
	const kept = { ...localStorage };
	cleanup();
	await openApp(query, kept, width);
}

/** Moves to `query` with the browser's Back or Forward, as a link the app wrote would. */
function goBackTo(query: Record<string, string>) {
	const url = new URL(testAddress);
	for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
	history.pushState(null, '', url);
	dispatchEvent(new PopStateEvent('popstate'));
}

/** Pastes `text` on the page, as Ctrl+V does with the focus in no field; `taken`, by an editor. */
function pasteText(text: string, taken = false) {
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
function shownEditor() {
	const el = [...document.querySelectorAll<HTMLElement>('.cm-editor')].find(
		(e) => e.checkVisibility()
	);
	return el && EditorView.findFromDOM(el);
}

/** Gives the button that names the side `name` above a comparison. */
const sideButton = (name: string) =>
	page.getByRole('status').getByRole('button', { name, exact: true });

/** Pastes two texts and compares them, as the second one offers to. */
async function comparePasted() {
	pasteText('{"city":"Brno"}');
	await expect.element(page.getByText('Brno')).toBeVisible();
	pasteText('{"city":"Zlín"}');
	await page
		.getByRole('button', { name: t('folders.compare'), exact: true })
		.click();
}

/** Picks Rename for the side `name`, and gives its field. */
async function renamingSide(name: string) {
	await sideButton(name).click();
	await page.getByRole('menuitem', { name: t('folders.rename') }).click();
	return page.getByRole('textbox', {
		name: t('folders.renameTo', { name })
	});
}

/** Returns the name the page carries for print and export, rendered whether shown or not. */
const printedName = () =>
	document.querySelector('header.printed h1')?.textContent ?? '';

/** Finds the heading of a table's Name column. */
const nameHeading = () =>
	[...document.querySelectorAll('thead th')].find((th) =>
		th.textContent.trim().startsWith('Name')
	);

/** Sorts the table on show by its Name column, as a click on its heading does. */
async function sortByName() {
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
async function rememberFolder(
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
async function forgetTile(name: string) {
	await page.getByRole('link', { name }).click({ button: 'right' });
	await page
		.getByRole('menuitem', { name: t('folders.forget', { name }) })
		.click();
}

/** Finds the dialog that asks before a delete, once it shows, and checks its heading. */
async function deleteDialog() {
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
const trailNames = () =>
	[...document.querySelectorAll('#trail li')].map((li) =>
		li.textContent.trim()
	);

/** Finds the dialog that asks for a name, once it shows: its field and the button that uses it. */
async function nameDialog(yes: string) {
	const field = page.getByRole('dialog').getByRole('textbox');
	await expect.element(field).toHaveFocus();
	return {
		field,
		use: page.getByRole('dialog').getByRole('button', { name: yes }),
		problem: () =>
			document.querySelector('dialog [role=alert]')?.textContent.trim()
	};
}

const skipped = () => page.getByText(/^Skipped/);

const ORDERS = 'Orders';

describe('data naming a schema the app doesn’t load', () => {
	it('says so with its address, until other data shows', async () => {
		const url = 'https://example.com/orders.json';
		await openApp({}, NOTHING_KEPT);
		pasteText(`{"$schema":"${url}","city":"Brno"}`);
		const link = page.getByText(/^Not checked/).getByRole('link');
		await expect.element(link).toHaveAttribute('href', url);
		pasteText('{"city":"Zlín"}');
		await expect.element(page.getByText('Zlín').first()).toBeVisible();
		expect(document.querySelector('.au-schema-left')).toBeNull();
	});
});

describe('the splitter from the keyboard', () => {
	it('Alt+R, then the arrows across it take the pane last clicked in round the window', async ({
		onTestFinished
	}) => {
		// The panes move at once, as for a browser without view transitions: where they end up is the
		// point. Chromium's renderer crashed on about every other run when the panes swapped order inside
		// a view transition in the test's frame (a top-level page of the app didn't, in 24 swaps).
		Object.defineProperty(document, 'startViewTransition', {
			value: undefined,
			configurable: true
		});
		onTestFinished(() => {
			Reflect.deleteProperty(document, 'startViewTransition');
		});
		await openApp({
			example: 'orders',
			layout: 'stacked',
			panes: 'preview,editor'
		});
		const layout = () => {
			const q = new URLSearchParams(location.search);
			return `${q.get('layout')} ${q.get('panes')}`;
		};
		await expect
			.poll(() => document.querySelector('.main > .slot-3'))
			.toBeTruthy();
		// The editor, below the preview, is the pane last worked in.
		document
			.querySelector('.main > .slot-3')!
			.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await userEvent.keyboard('{Alt>}r{/Alt}');
		expect(document.activeElement?.getAttribute('role')).toBe('separator');
		const seen: string[] = [];
		for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
			const before = layout();
			await userEvent.keyboard(`{${key}}`);
			await expect.poll(layout).not.toBe(before);
			seen.push(layout());
		}
		expect(seen).toEqual([
			'side preview,editor',
			'stacked preview,editor',
			'side editor,preview',
			'stacked editor,preview'
		]);
		expect(document.activeElement?.getAttribute('role')).toBe('separator');
	});
});

describe('the panes from the keyboard', { timeout: 60_000 }, () => {
	/** Names the pane that has the keyboard, by its label. */
	const focusedPane = () =>
		document.activeElement
			?.closest('.main > .pane')
			?.getAttribute('aria-label');

	it('Tab takes them in the order they show, Files on the left before the preview on the right', async () => {
		await openApp({
			example: 'orders',
			layout: 'side',
			panes: 'files,preview'
		});
		await expect
			.poll(() => document.querySelector('.files-pane table'))
			.toBeTruthy();
		// The preview has nothing for Tab to reach until the example shows in it.
		await expect
			.poll(() =>
				document.querySelector(
					`.main > .pane[aria-label="${t('app.preview')}"] table`
				)
			)
			.toBeTruthy();
		// Files comes after the preview in the markup; the page still tabs into it first.
		// From the rail's last toggle, just before the main area.
		const rail = [...document.querySelectorAll<HTMLElement>('nav.rail button')];
		rail.at(-1)!.focus();
		await userEvent.keyboard('{Tab}');
		expect(focusedPane()).toBe(t('common.files'));
		document.querySelector<HTMLElement>('[role=separator]')!.focus();
		await userEvent.keyboard('{Tab}');
		expect(focusedPane()).toBe(t('app.preview'));
	});

	it('F6 steps through them, then the status bar’s search, and back to where it was in each', async () => {
		await openApp({
			example: 'orders',
			layout: 'side',
			panes: 'files,preview'
		});
		await expect
			.poll(() => document.querySelector('.files-pane tbody a[href]'))
			.toBeTruthy();
		const inSearch = () => !!document.activeElement?.closest('.au-status-find');
		await userEvent.keyboard('{F6}');
		expect(focusedPane()).toBe(t('common.files'));
		// In Files, a file the arrows reach is where F6 comes back to.
		const files = [
			...document.querySelectorAll<HTMLElement>('.files-pane tbody a[href]')
		];
		files[0].focus();
		await userEvent.keyboard('{ArrowDown}');
		const reached = document.activeElement;
		expect(reached).toBe(files[1]);
		await userEvent.keyboard('{F6}');
		expect(focusedPane()).toBe(t('app.preview'));
		await userEvent.keyboard('{F6}');
		expect(inSearch()).toBe(true);
		await userEvent.keyboard('{F6}');
		expect(document.activeElement).toBe(reached);
		await userEvent.keyboard('{Shift>}{F6}{/Shift}');
		expect(inSearch()).toBe(true);
	});

	it('a panel opens from the rail at its own dock, closes with its ×, and keeps a dock it was moved to', async () => {
		await openApp({ example: 'orders', layout: 'one', panes: 'preview' });
		const layout = () => {
			const q = new URLSearchParams(location.search);
			return `${q.get('layout')} ${q.get('panes')}`;
		};
		const toggle = (name: string) =>
			page
				.getByRole('navigation', { name: t('app.panels') })
				.getByRole('button', {
					name,
					exact: true
				});
		// The editor opens below the page, Files beside it.
		await toggle(t('app.paneEditor')).click();
		await expect.poll(layout).toBe('stacked preview,editor');
		await toggle(t('common.files')).click();
		await expect.poll(layout).toBe('side files,preview');
		await page
			.getByRole('button', {
				name: t('app.closePane', { name: t('common.files') })
			})
			.click();
		await expect.poll(layout).toBe('one preview');
		// Moved below the page, the editor opens there again; beside it once moved back.
		await toggle(t('app.paneEditor')).click();
		await page.getByRole('button', { name: t('app.dockSide') }).click();
		await expect.poll(layout).toBe('side editor,preview');
		await toggle(t('app.paneEditor')).click();
		await expect.poll(layout).toBe('one preview');
		await toggle(t('app.paneEditor')).click();
		await expect.poll(layout).toBe('side editor,preview');
	});

	it('the page shows the preview or the structure, the preview a panel beside the structure only', async () => {
		await openApp({ example: 'orders', layout: 'one', panes: 'preview' });
		const panesParam = () => new URLSearchParams(location.search).get('panes');
		const rail = page.getByRole('navigation', { name: t('app.panels') });
		expect(
			rail.getByRole('button', { name: t('app.preview'), exact: true }).query()
		).toBeNull();
		await page
			.getByRole('group', { name: t('app.pageShows') })
			.getByRole('button', { name: t('common.structure') })
			.click();
		await expect.poll(panesParam).toBe('structure');
		await rail
			.getByRole('button', { name: t('app.preview'), exact: true })
			.click();
		await expect.poll(panesParam).toBe('structure,preview');
		// The preview takes the page back, and leaves the panel: it would show twice.
		await page
			.getByRole('group', { name: t('app.pageShows') })
			.getByRole('button', { name: t('app.preview') })
			.click();
		await expect.poll(panesParam).toBe('preview');
	});

	it('Alt+1–4 toggle the rail’s panels and give the keyboard to what shows', async () => {
		await openApp({ example: 'orders', layout: 'one', panes: 'preview' });
		const panesParam = () => new URLSearchParams(location.search).get('panes');
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		await userEvent.keyboard('{Alt>}1{/Alt}');
		await expect.poll(panesParam).toBe('files,preview');
		await expect.poll(focusedPane).toBe(t('common.files'));
		await userEvent.keyboard('{Alt>}1{/Alt}');
		await expect.poll(panesParam).toBe('preview');
		await expect.poll(focusedPane).toBe(t('app.preview'));
		// The preview is a panel only beside the structure: Alt+4 does nothing here.
		await userEvent.keyboard('{Alt>}4{/Alt}');
		expect(panesParam()).toBe('preview');
		// The editor gives the keyboard to its text, not its tabs.
		await userEvent.keyboard('{Alt>}2{/Alt}');
		await expect
			.poll(() => !!document.activeElement?.closest('.cm-editor'))
			.toBe(true);
	});

	it('? lists the keys, those of the place the keyboard is in first; in a field it types', async () => {
		await openApp({
			example: 'orders',
			layout: 'side',
			panes: 'files,preview'
		});
		const list = () => document.querySelector('dialog.au-keys');
		const link = await expect
			.poll(() =>
				document.querySelector<HTMLElement>('.files-pane tbody a[href]')
			)
			.toBeTruthy();
		void link;
		const file = document.querySelector<HTMLElement>(
			'.files-pane tbody a[href]'
		)!;
		file.focus();
		await userEvent.keyboard('?');
		await expect.poll(list).toBeTruthy();
		expect(list()!.querySelector('section h3')?.textContent).toContain(
			t('common.files')
		);
		await userEvent.keyboard('{Escape}');
		await expect.poll(list).toBeNull();
		expect(document.activeElement).toBe(file);
		const search = document.querySelector<HTMLInputElement>(
			'.au-status-find input'
		)!;
		search.focus();
		await userEvent.keyboard('?');
		expect(search.value).toBe('?');
		expect(list()).toBeNull();
	});

	it('a folder opened by Enter keeps the keyboard in Files; Backspace lands on the folder come from', async () => {
		await openApp({}, NOTHING_KEPT);
		const examples = page.getByRole('link', { name: t('folders.examples') });
		await expect.element(examples).toBeVisible();
		(examples.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(focusedPane).toBe(t('common.files'));
		expect(document.activeElement?.closest('.au-table-toolbar')).toBeNull();
		await userEvent.keyboard('{Backspace}');
		await expect
			.poll(() => document.activeElement?.textContent.trim())
			.toBe(t('folders.examples'));
	});
});
describe('a pane that fills the window', { timeout: 60_000 }, () => {
	const paneShown = (name: string) =>
		[...document.querySelectorAll('.main > .pane')].some(
			(p) => p.getAttribute('aria-label') === name && p.checkVisibility()
		);
	const barShown = () =>
		document.querySelector('header.header')!.checkVisibility();
	/** Fills the window with the pane named `name`, as a click in it and the status bar's button do. */
	async function fillWith(name: string) {
		await expect.poll(() => paneShown(name)).toBe(true);
		[...document.querySelectorAll('.main > .pane')]
			.find((p) => p.getAttribute('aria-label') === name)!
			.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await page.getByRole('button', { name: t('app.fillPane') }).click();
		await expect.poll(barShown).toBe(false);
	}
	const openOrders = (panes: string) =>
		openApp({ example: 'orders', layout: 'side', panes });

	it('gives the rest back when a file opened from Files shows beside it', async () => {
		await openOrders('files,preview');
		const file = () =>
			document.querySelector<HTMLElement>('.files-pane tbody a[href]');
		await expect.poll(file).toBeTruthy();
		await fillWith(t('common.files'));
		expect(paneShown(t('app.preview'))).toBe(false);
		file()!.click();
		await expect.poll(() => paneShown(t('app.preview'))).toBe(true);
		expect(barShown()).toBe(true);
	});

	it('gives the rest back for a panel’s key, which shows the panel behind it', async () => {
		await openOrders('files,preview');
		await fillWith(t('app.preview'));
		await userEvent.keyboard('{Alt>}1{/Alt}');
		await expect.poll(() => paneShown(t('common.files'))).toBe(true);
		expect(barShown()).toBe(true);
		await expect
			.poll(() =>
				document.activeElement
					?.closest('.main > .pane')
					?.getAttribute('aria-label')
			)
			.toBe(t('common.files'));
	});

	it('gives the rest back for an Alt+click to the text', async () => {
		await openOrders('preview,editor');
		const city = () =>
			document.querySelector('.au-td[data-path="[1,\\"city\\"]"]');
		await expect.poll(city).toBeTruthy();
		await fillWith(t('app.preview'));
		city()!.dispatchEvent(
			new MouseEvent('click', { altKey: true, bubbles: true })
		);
		await expect.poll(() => paneShown(t('app.editors'))).toBe(true);
		expect(barShown()).toBe(true);
	});

	it('gives the rest back for Back, which returns to a pane behind it', async () => {
		await openOrders('preview,editor');
		const city = () =>
			document.querySelector('.au-td[data-path="[1,\\"city\\"]"]');
		await expect.poll(city).toBeTruthy();
		city()!.dispatchEvent(
			new MouseEvent('click', { altKey: true, bubbles: true })
		);
		await expect.poll(() => location.search).toContain('at=');
		await fillWith(t('app.editors'));
		history.back();
		await expect.poll(() => paneShown(t('app.preview'))).toBe(true);
		expect(barShown()).toBe(true);
	});

	it('Files shows in a window made narrow with Files beside the document', async () => {
		await openOrders('files,preview');
		await page.viewport(390, 800);
		await expect.poll(() => paneShown(t('common.files'))).toBe(false);
		document.querySelector<HTMLElement>('#home')!.click();
		await expect.poll(() => paneShown(t('common.files'))).toBe(true);
	});
});

describe('the data editor', { timeout: 60_000 }, () => {
	const param = (p: string) => new URLSearchParams(location.search).get(p);
	/** Opens the orders example in `panes` and waits for its text in the editor. */
	const openOrders = async (panes: string) => {
		await openApp({ example: 'orders', layout: 'side', panes });
		await expect
			.poll(() => shownEditor()?.state.doc.toString() ?? '')
			.toContain('"Ann Berg"');
		return shownEditor()!;
	};
	/** Puts the cursor in `view` on `needle` and presses Alt+Enter there. */
	const jumpFrom = (view: EditorView, needle: string) => {
		view.dispatch({
			selection: { anchor: view.state.doc.toString().indexOf(needle) + 1 }
		});
		view.contentDOM.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'Enter',
				altKey: true,
				bubbles: true
			})
		);
	};

	describe('jumps', () => {
		it('keep the pane they came from; Back puts the panes back, Forward jumps again', async () => {
			const view = await openOrders('structure,editor');
			jumpFrom(view, '"Ann Berg"');
			await expect.poll(() => param('panes')).toBe('preview,editor');
			expect(param('at')).toBe('$[0].customer');
			history.back();
			await expect.poll(() => param('panes')).toBe('structure,editor');
			expect(param('at')).toBeNull();
			history.forward();
			await expect.poll(() => param('panes')).toBe('preview,editor');
		});

		it("from the preview: Back puts the editor's selection back", async () => {
			const view = await openOrders('preview,editor');
			view.dispatch({ selection: { anchor: 5 } });
			const cell = await expect
				.poll(() =>
					document.querySelector('.au-td[data-path="[1,\\"city\\"]"]')
				)
				.toBeTruthy();
			void cell;
			document
				.querySelector('.au-td[data-path="[1,\\"city\\"]"]')!
				.dispatchEvent(
					new MouseEvent('click', { altKey: true, bubbles: true })
				);
			await expect.poll(() => view.state.selection.main.anchor).not.toBe(5);
			history.back();
			await expect.poll(() => view.state.selection.main.anchor).toBe(5);
		});

		it('from the keyboard: Alt+Enter on the table’s cursor cell jumps as Alt+click does', async () => {
			await openOrders('preview,editor');
			const grid = await expect
				.poll(() => document.querySelector<HTMLElement>('.au-table[tabindex]'))
				.toBeTruthy();
			void grid;
			document.querySelector<HTMLElement>('.au-table[tabindex]')!.focus();
			// The second item's third column: its customer.
			await userEvent.keyboard(
				'{ArrowDown}{ArrowDown}{ArrowRight}{ArrowRight}{ArrowRight}'
			);
			await userEvent.keyboard('{Alt>}{Enter}{/Alt}');
			await expect.poll(() => param('at')).toBe('$[1].customer');
			const view = shownEditor()!;
			const { from, to } = view.state.selection.main;
			expect(view.state.sliceDoc(from, to)).toContain('Jan Horvat');
		});

		it('from files compared open the file the value came from, the value selected, as VS Code does', async () => {
			await openApp({ layout: 'side', panes: 'preview,editor' });
			openFiles({
				'orders.json': '[{"id": 1, "name": "Ann"}]',
				'shop.json': '{"title": "Shop", "owner": "Konec"}'
			});
			const owner = () =>
				document.querySelector('[data-path=\'["shop","owner"]\']');
			await expect.poll(owner).toBeTruthy();
			owner()!.dispatchEvent(
				new MouseEvent('click', { altKey: true, bubbles: true })
			);
			await expect.poll(printedName).toBe('shop');
			await expect
				.poll(() => {
					const view = shownEditor();
					const { from, to } = view?.state.selection.main ?? {};
					return view?.state.sliceDoc(from, to);
				})
				.toBe('"owner": "Konec"');
		});

		it('from files compared to a file: Back shows them compared again, a view choice not saved kept', async () => {
			await openApp({ layout: 'side', panes: 'preview,editor' });
			openFiles({
				'orders.json': '[{"id": 2, "name": "Bo"}, {"id": 1, "name": "Ann"}]',
				'shop.json': '{"title": "Shop", "owner": "Konec"}'
			});
			await expect.poll(printedName).toMatch(/orders/);
			const comparison = printedName();
			await sortByName();
			const saveView = () =>
				page
					.getByRole('button', { name: t('app.saveViewUnsaved'), exact: true })
					.query();
			await expect.poll(saveView).toBeTruthy();

			document
				.querySelector('[data-path=\'["shop","owner"]\']')!
				.dispatchEvent(
					new MouseEvent('click', { altKey: true, bubbles: true })
				);
			await expect.poll(printedName).toBe('shop');

			history.back();
			await expect.poll(printedName).toBe(comparison);
			await expect
				.poll(() => nameHeading()?.getAttribute('aria-sort'))
				.toBe('ascending');
			expect(saveView()).toBeTruthy();
		});

		it('are named in the address, so a copied link opens at the value', async () => {
			await openApp({
				example: 'orders',
				layout: 'side',
				panes: 'preview,editor',
				at: '$[1].city'
			});
			await expect
				.poll(
					() => document.querySelector<HTMLElement>('.au-flash')?.dataset.path
				)
				.toBe('[1,"city"]');
			const view = shownEditor()!;
			const { from, to } = view.state.selection.main;
			expect(view.state.sliceDoc(from, to)).toMatch(/^"city": "/);
			expect(param('at')).toBe('$[1].city');
		});

		it('in a row from one pane share one step', async () => {
			const view = await openOrders('preview,editor');
			jumpFrom(view, '"Ann Berg"');
			await expect.poll(() => param('at')).toBe('$[0].customer');
			jumpFrom(view, '"Vienna"');
			await expect.poll(() => param('at')).toBe('$[0].city');
			// One Back returns to where the row of jumps began.
			history.back();
			await expect.poll(() => param('at')).toBeNull();
			expect(param('example')).toBe('orders');
		});
	});

	it('Alt+click in a CSV shows that cell in the preview, not only its row', async () => {
		await openApp({
			example: 'csv-export',
			layout: 'stacked',
			panes: 'preview,editor'
		});
		await expect
			.poll(() => shownEditor()?.state.doc.length ?? 0)
			.toBeGreaterThan(0);
		const view = shownEditor()!;
		const box = view.coordsAtPos(
			view.state.doc.toString().indexOf('Cleo') + 1
		)!;
		view.contentDOM.dispatchEvent(
			new MouseEvent('mousedown', {
				clientX: box.left,
				clientY: box.top + 2,
				altKey: true,
				bubbles: true
			})
		);
		await expect
			.poll(
				() => document.querySelector<HTMLElement>('.au-flash')?.dataset.path
			)
			.toBe('[1,"Customer"]');
	});

	it('marks a key written twice where it is written, and explains a value on hover', async () => {
		await openApp({
			example: 'repeated-keys',
			layout: 'stacked',
			panes: 'preview,editor'
		});
		await expect
			.poll(() =>
				[...document.querySelectorAll('.cm-lintRange-warning')].map(
					(e) => e.textContent
				)
			)
			.toEqual(['port: 6432', 'timeoutSeconds: 120']);
		const view = shownEditor()!;
		const at = view.state.doc.toString().indexOf('120');
		const box = view.coordsAtPos(at + 1)!;
		view.contentDOM.dispatchEvent(
			new MouseEvent('mousemove', {
				clientX: box.left,
				clientY: box.top + 2,
				bubbles: true
			})
		);
		await expect
			.poll(
				() => document.querySelector('.cm-tooltip-hover')?.textContent ?? ''
			)
			.toContain(
				t('editor.readAs', {
					kind: t('value.fieldKind', { kind: 'duration' }),
					value: ''
				})
			);
	});
});

describe('an empty file', { timeout: 60_000 }, () => {
	it('opens in the editor in the preview’s place, which comes back with the next file', async () => {
		await openApp({ panes: 'none,preview' });
		const panes = () => new URLSearchParams(location.search).get('panes') ?? '';
		const shown = () =>
			[...document.querySelectorAll('.main > section.pane')]
				.filter((s) => s.checkVisibility())
				.map((s) => s.getAttribute('aria-label'));
		// Files, where the first visit opens, may show beside the document: the document's pane is the point.
		const document_ = () => shown().filter((s) => s !== t('common.files'));
		openFiles({ 'a.json': '{"x":1}' });
		await expect.poll(printedName).toBe('a');
		await expect.poll(document_).toEqual([t('app.preview')]);
		// The address names the layout only once the remembered folders have listed; until then it
		// holds the one the visit came with, though Files shows already.
		const onScreen = () =>
			`${shown().includes('Files') ? 'files' : 'none'},preview`;
		await expect.poll(() => panes() === onScreen()).toBe(true);
		const kept = panes();
		openFiles({ 'empty.csv': '' });
		await expect.poll(printedName).toBe('empty');
		await expect.poll(document_).toEqual([t('app.editors')]);
		// The reader's layout is theirs still: only what shows changed.
		expect(panes()).toBe(kept);
		openFiles({ 'b.json': '{"x":2}' });
		await expect.poll(printedName).toBe('b');
		await expect.poll(document_).toEqual([t('app.preview')]);
		// An empty markdown file is written in the preview: it stays, saying how to start.
		openFiles({ 'notes.md': '' });
		await expect.poll(printedName).toBe('notes');
		await expect.poll(document_).toEqual([t('app.preview')]);
		await expect
			.element(page.getByText(t('value.markdownEmpty')))
			.toBeVisible();
	});
});

/** Waits until `orders.json` (`Vienna` among its values) shows and the home page remembers `names`. */
async function expectRemembered(names: string[], message: string) {
	await expect.element(page.getByText('Vienna', { exact: true })).toBeVisible();
	// Each wait shorter than the test, so a step that never happens names itself.
	await expect
		.poll(async () => (await listEntries()).map((e) => e.name), {
			timeout: 5000,
			message
		})
		.toEqual(names);
}

describe('files the system opens with the installed app', () => {
	/** Opens the app under a fake launch queue; returns what hands it the files the system opens it with. */
	async function openAppToLaunch() {
		let consumer: ((p: LaunchParams) => void) | undefined;
		// Chromium's own is a getter on the prototype: this one, on the window, stands over it.
		const queue: LaunchQueue = { setConsumer: (c) => (consumer = c) };
		Object.defineProperty(window, 'launchQueue', {
			value: queue,
			configurable: true
		});
		onTestFinished(() => {
			Reflect.deleteProperty(window, 'launchQueue');
		});
		await openApp();
		await expect.poll(() => consumer).toBeTruthy();
		return (files: FileSystemHandle[]) => consumer!({ files });
	}

	it('opens each launch’s file, the first and one sent later, remembered as a file picked is', async () => {
		const dir = await freshFolder('launch-spec');
		const orders = await writeFile(
			dir,
			'orders.json',
			'[{"id":1,"city":"Brno"},{"id":2,"city":"Vienna"}]'
		);
		const people = await writeFile(
			dir,
			'people.csv',
			'name,age\nAnn,41\nBob,37\n'
		);
		const launch = await openAppToLaunch();
		// A folder can't come this way from the system; one that did is left out.
		launch([orders, dir]);
		await expectRemembered(
			['orders.json'],
			'the launched file is remembered on the home page'
		);
		// Opened again while the app is open: the same window takes it.
		launch([people]);
		await expect
			.element(page.getByText('Ann', { exact: true }), { timeout: 5000 })
			.toBeVisible();
		expect(page.getByText('Vienna', { exact: true }).query()).toBeNull();
	});

	it('opens a launched file kept before whose kept handle lost its permission, kept again', async () => {
		const dir = await freshFolder('launch-kept-spec');
		const kept = await writeFile(dir, 'people.csv', 'name,age\nAnn,41\n');
		await putEntry({
			id: 'kept',
			kind: 'file',
			name: 'people.csv',
			handle: kept,
			openedAt: 1
		});
		// The browser lets the page read the handle the system launched it with, not the one it kept.
		const launched = await dir.getFileHandle('people.csv');
		const query = FileSystemHandle.prototype.queryPermission;
		vi.spyOn(FileSystemHandle.prototype, 'queryPermission').mockImplementation(
			function (this: FileSystemHandle, d) {
				return this === launched
					? query.call(this, d)
					: Promise.resolve('prompt');
			}
		);
		onTestFinished(() => {
			vi.restoreAllMocks();
		});
		const launch = await openAppToLaunch();
		launch([launched]);
		await expect
			.element(page.getByText('Ann', { exact: true }), { timeout: 5000 })
			.toBeVisible();
		// Opened as the kept file, so saving writes back to it; not only read once.
		await expect
			.poll(() => localStorage.getItem('arbitrary-ui:current'))
			.toBe('{"id":"kept"}');
	});
});

describe('a visit at an address that names nothing', () => {
	const LAST = { 'arbitrary-ui:current': '{"id":"f","path":"cities.json"}' };
	const BARE = { layout: 'side', panes: 'files,preview' };
	const brno = () => page.getByText('Brno').query();
	/** Waits until the visit is back: the remembered folder listed on Home. */
	const listed = () =>
		expect.element(page.getByRole('link', { name: 'page-spec' })).toBeVisible();

	it('reopens the remembered file shown last, where the browser still lets the page read it', async () => {
		await rememberFolder({ 'cities.json': '[{"city":"Brno"}]' });
		await openApp(BARE, LAST);
		await expect.element(page.getByText('Brno')).toBeVisible();
	});

	it('offers it on Home where the browser asks first, showing nothing of it until the click', async () => {
		await rememberFolder({ 'cities.json': '[{"city":"Brno"}]' });
		vi.spyOn(FileSystemHandle.prototype, 'queryPermission').mockResolvedValue(
			'prompt'
		);
		const asked = vi
			.spyOn(FileSystemHandle.prototype, 'requestPermission')
			.mockResolvedValue('granted');
		onTestFinished(() => {
			vi.restoreAllMocks();
		});
		await openApp(BARE, LAST);
		const reopen = page.getByRole('button', {
			name: t('app.reopenLastButton', { name: 'cities.json' })
		});
		await expect.element(reopen).toBeVisible();
		expect(brno()).toBeNull();
		vi.mocked(FileSystemHandle.prototype.queryPermission).mockRestore();
		await reopen.click();
		await expect.element(page.getByText('Brno')).toBeVisible();
		expect(asked).toHaveBeenCalled();
		await expect.element(reopen).not.toBeInTheDocument();
	});

	it('stays on Home on a refresh there, and Home clicked opens nothing either', async () => {
		await rememberFolder({ 'cities.json': '[{"city":"Brno"}]' });
		sessionStorage.setItem('arbitrary-ui:tab-shows', 'home');
		await openApp(BARE, LAST);
		await listed();
		await expect.element(page.getByText(t('app.empty'))).toBeVisible();
		await page.getByRole('link', { name: 'Arbitrary UI' }).click();
		await expect.element(page.getByText(t('app.empty'))).toBeVisible();
		expect(brno()).toBeNull();
		// Still remembered, for the next visit in a new tab.
		expect(localStorage.getItem('arbitrary-ui:current')).toBe(
			LAST['arbitrary-ui:current']
		);
	});

	it('reopens it in a new tab after this one was left on Home', async () => {
		await rememberFolder({ 'cities.json': '[{"city":"Brno"}]' });
		// A tab on Home with nothing open beside it, as a refresh there leaves it.
		sessionStorage.setItem('arbitrary-ui:tab-shows', 'home');
		await openApp(BARE, LAST);
		await listed();
		await expect
			.poll(() => sessionStorage.getItem('arbitrary-ui:tab-shows'))
			.toBe('home');
		expect(brno()).toBeNull();
		const kept = { ...localStorage };
		cleanup();
		sessionStorage.clear();
		await openApp(BARE, kept);
		await expect.element(page.getByText('Brno')).toBeVisible();
	});

	it('shows Home, saying nothing, when the file was forgotten since', async () => {
		await rememberFolder({ 'cities.json': '[{"city":"Brno"}]' });
		await openApp(BARE, {
			'arbitrary-ui:current': '{"id":"gone","path":"cities.json"}'
		});
		await listed();
		await expect.element(page.getByText(t('app.empty'))).toBeVisible();
		expect(document.querySelector('dialog[open]')).toBeNull();
		expect(document.querySelector('.banner.error')).toBeNull();
	});

	const CITIES = '[{"city":"Ostrava"}]';
	/** Says the pane showing the pasted cities is in view. */
	const ostrava = () => expect.element(page.getByText('Ostrava'));
	/** Waits until the tab remembers that it shows `shows`, as a refresh reads it. */
	const tabShows = (shows: string) =>
		expect
			.poll(() => sessionStorage.getItem('arbitrary-ui:tab-shows'))
			.toBe(shows);
	/** Pastes `text` on a first visit at `width`, and waits until the refresh would find it. */
	async function pasteAt(width: number, text = CITIES) {
		await openApp({}, {}, width);
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
		pasteText(text);
	}
	const goHome = () => document.querySelector<HTMLElement>('#home')!.click();

	it.each([400, 1300])(
		'shows a pasted text again on a refresh, in a window %i px wide',
		async (width) => {
			await pasteAt(width);
			await ostrava().toBeVisible();
			await tabShows('document');
			await expect
				.poll(() => localStorage.getItem('arbitrary-ui:own-text'))
				.toContain('Ostrava');
			await refreshApp(width);
			await ostrava().toBeVisible();
		}
	);

	it('stays on Home on a phone’s refresh there, the pasted text behind it', async () => {
		await pasteAt(400);
		await ostrava().toBeVisible();
		goHome();
		await tabShows('home');
		await refreshApp(400);
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
		await ostrava().not.toBeVisible();
	});

	it('shows Home on a phone’s refresh after a pasted token, of which nothing is left', async () => {
		await pasteAt(400, 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhIn0.c2ln');
		await tabShows('document');
		await refreshApp(400);
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
	});

	it('keeps the editor on a wide window’s refresh, not Files in its place', async () => {
		await pasteAt(1300);
		await ostrava().toBeVisible();
		await userEvent.keyboard('{Alt>}2{/Alt}');
		await expect.poll(() => shownEditor()).toBeTruthy();
		await tabShows('document');
		const panes = localStorage.getItem('arbitrary-ui:panes');
		await refreshApp(1300);
		await ostrava().toBeVisible();
		await expect.poll(() => shownEditor()).toBeTruthy();
		expect(localStorage.getItem('arbitrary-ui:panes')).toBe(panes);
	});

	it('offers the file a phone showed on Home, where the browser asks before reading it again', async () => {
		// A file picked by itself, which the address doesn't name.
		const dir = await freshFolder('refresh-spec');
		await putEntry({
			id: 'picked',
			kind: 'file',
			name: 'cities.json',
			handle: await writeFile(dir, 'cities.json', '[{"city":"Brno"}]'),
			openedAt: 1
		});
		await openApp({}, { 'arbitrary-ui:current': '{"id":"picked"}' }, 400);
		await expect.element(page.getByText('Brno')).toBeVisible();
		await tabShows('document');
		vi.spyOn(FileSystemHandle.prototype, 'queryPermission').mockResolvedValue(
			'prompt'
		);
		onTestFinished(() => void vi.restoreAllMocks());
		await refreshApp(400);
		await expect
			.element(
				page.getByRole('button', {
					name: t('app.reopenLastButton', { name: 'cities.json' })
				})
			)
			.toBeVisible();
	});
});

describe(
	'what the reader does while the remembered folders still list',
	{ timeout: 60_000 },
	() => {
		const LINK = { folder: 'page-spec', file: 'linked.json' };
		const LAST = {
			'arbitrary-ui:own-text': '{"text":""}',
			'arbitrary-ui:current': '{"id":"f","path":"linked.json"}'
		};
		const shows = () =>
			document.querySelector(`section.pane[aria-label="${t('app.preview')}"]`)
				?.textContent ?? '';
		const kept = () => localStorage.getItem(KEPT_TEXT) ?? '';
		const waits = () => page.getByText(t('app.restoring')).query();

		/** Remembers a folder with linked.json, and one on a drive that answers only once the test lets it. */
		async function slowly() {
			await rememberFolder({ 'linked.json': '[{"city":"Brno"}]' });
			const top = await freshFolder('slow-drive');
			await putEntry({
				id: 's',
				kind: 'folder',
				name: 'slow-drive',
				handle: top,
				openedAt: 2
			});
			const answers = Promise.withResolvers<void>();
			const ask = FileSystemHandle.prototype.queryPermission;
			vi.spyOn(
				FileSystemHandle.prototype,
				'queryPermission'
			).mockImplementation(async function (this: FileSystemHandle, o) {
				if (this.name === 'slow-drive') await answers.promise;
				return ask.call(this, o);
			});
			onTestFinished(() => {
				answers.resolve();
				vi.restoreAllMocks();
			});
			return async () => {
				answers.resolve();
				await expect.poll(waits).toBeNull();
				// What the visit still had on its way would show by then.
				await new Promise((r) => setTimeout(r, 300));
			};
		}

		const picks = () => openFiles({ 'mine.json': '[{"city":"Ostrava"}]' });
		const pastes = () => pasteText('[{"city":"Ostrava"}]');
		it.each([
			['a file picked', 'a link to a file', LINK, NOTHING_KEPT, picks],
			['a pasted text', 'a link to a file', LINK, NOTHING_KEPT, pastes],
			[
				'a pasted text',
				'a link to a file that is gone',
				{ ...LINK, file: 'gone.json' },
				NOTHING_KEPT,
				pastes
			],
			['a file picked', 'the file open last time', {}, LAST, picks],
			['a pasted text', 'the file open last time', {}, LAST, pastes]
		] as const)('%s stays, over %s', async (_, _over, query, start, does) => {
			const answer = await slowly();
			await openApp(query, start);
			does();
			await expect.poll(shows).toContain('Ostrava');
			await answer();
			expect(shows()).toContain('Ostrava');
			expect(kept()).toContain('Ostrava');
		});

		it('a text typed after Skip stays, and is kept for the next visit', async () => {
			const answer = await slowly();
			await openApp(
				{ ...LINK, layout: 'side', panes: 'preview,editor' },
				NOTHING_KEPT
			);
			await page
				.getByRole('button', { name: t('app.restoringSkip') })
				.click({ timeout: 10_000 });
			await expect.poll(() => shownEditor()).toBeTruthy();
			shownEditor()!.dispatch({
				changes: { from: 0, insert: '[{"city":"Ostrava"}]' }
			});
			await expect.poll(kept).toContain('Ostrava');
			await answer();
			expect(shows()).toContain('Ostrava');
			expect(kept()).toContain('Ostrava');
		});

		it('a text pasted on a phone stays in view, where the browser asks before the last file opens', async () => {
			const answer = await slowly();
			const ask = vi.mocked(FileSystemHandle.prototype.queryPermission);
			const slow = ask.getMockImplementation()!;
			ask.mockImplementation(async function (this: FileSystemHandle, o) {
				await slow.call(this, o);
				return 'prompt';
			});
			sessionStorage.setItem('arbitrary-ui:tab-shows', 'document');
			await openApp({}, LAST, 400);
			pastes();
			await expect.element(page.getByText('Ostrava')).toBeVisible();
			await answer();
			await expect.element(page.getByText('Ostrava')).toBeVisible();
		});

		it('Files says which folder a link waits for', async () => {
			await rememberFolder({ 'sales/orders.json': '1' });
			const answers = Promise.withResolvers<void>();
			const get = FileSystemDirectoryHandle.prototype.getDirectoryHandle;
			vi.spyOn(
				FileSystemDirectoryHandle.prototype,
				'getDirectoryHandle'
			).mockImplementation(async function (
				this: FileSystemDirectoryHandle,
				name,
				o
			) {
				if (name === 'sales') await answers.promise;
				return get.call(this, name, o);
			});
			onTestFinished(() => {
				answers.resolve();
				vi.restoreAllMocks();
			});
			await openApp(
				{
					folder: 'page-spec',
					dir: 'sales',
					layout: 'side',
					panes: 'files,preview'
				},
				NOTHING_KEPT
			);
			const said = page.getByText(
				t('app.restoringFolder', { name: 'sales', count: 0, n: '0' })
			);
			await expect.element(said).toBeVisible();
			answers.resolve();
			await expect
				.element(page.getByRole('link', { name: 'orders.json' }))
				.toBeVisible();
			expect(said.query()).toBeNull();
		});

		it('the last example keeps its name through a link that is reloaded and can’t open', async () => {
			await openApp({ example: 'orders' });
			await expect.poll(printedName).toBe(ORDERS);
			await expect.poll(kept).not.toBe('');
			const last = { ...localStorage };
			cleanup();
			const gone = { folder: 'nowhere', file: 'x.json' };
			await openApp(gone, last);
			const reloaded = { ...localStorage };
			cleanup();
			await openApp(gone, reloaded);
			await expect.poll(printedName).toBe(ORDERS);
		});
	}
);

describe('files picked, one of them gone before it is read', () => {
	it('opens the others and names it', async () => {
		const dir = await freshFolder('gone-spec');
		await writeFiles(dir, { 'notes.txt': 'Ring twice', 'gone.txt': 'x' });
		const handles = await Promise.all(
			['notes.txt', 'gone.txt'].map((name) => dir.getFileHandle(name))
		);
		await dir.removeEntry('gone.txt');
		vi.spyOn(
			window as unknown as { showOpenFilePicker: () => Promise<unknown> },
			'showOpenFilePicker'
		).mockResolvedValue(handles);
		onTestFinished(() => void vi.restoreAllMocks());
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		await page.getByRole('link', { name: t('app.openFiles') }).click();
		await expect.element(page.getByText('Ring twice')).toBeVisible();
		await expect.element(page.getByText(/gone\.txt/)).toBeVisible();
	});
});

describe('files handed over from the landing page', () => {
	it('opens a picked file, remembered as a file picked here is', async () => {
		const dir = await freshFolder('handover-spec');
		const orders = await writeFile(
			dir,
			'orders.json',
			'[{"id":1,"city":"Brno"},{"id":2,"city":"Vienna"}]'
		);
		handOver({
			kind: 'handles',
			handles: [Promise.resolve(orders)],
			files: [await orders.getFile()]
		});
		await openApp();
		await expectRemembered(
			['orders.json'],
			'the handed-over file is remembered on the home page'
		);
		// Taken once: the app opened again starts on its home page.
		expect(takeHandedOver()).toBeUndefined();
	});

	it('opens a file the browser only lets it read', async () => {
		handOver({
			kind: 'files',
			files: [new File(['name,age\nAnn,41\n'], 'people.csv')]
		});
		await openApp();
		await expect.element(page.getByText('Ann', { exact: true })).toBeVisible();
	});
});

describe('what opens replaces what showed', { timeout: 60_000 }, () => {
	it('a file read from its bytes after another: its own document, though neither has text', async () => {
		install(decks);
		try {
			await openApp({ example: 'orders' });
			await expect.poll(printedName).toBe(ORDERS);
			const deck = () =>
				document
					.querySelector(`section.pane[aria-label="${t('app.preview')}"]`)
					?.textContent?.match(/\w+\.deck/)?.[0];
			openFiles({ 'first.deck': 'abc' });
			await expect.poll(deck).toBe('first.deck');
			openFiles({ 'second.deck': 'abcdef' });
			await expect.poll(deck).toBe('second.deck');
		} finally {
			uninstall('decks');
		}
	});

	it('a file read in part, read whole: the rest shows, and the strip goes', async () => {
		install(decks);
		try {
			await openApp({ example: 'orders' });
			await expect.poll(printedName).toBe(ORDERS);
			openFiles({ 'big.deck': 'abcdef' });
			const readAll = page.getByRole('button', { name: t('app.readAll') });
			await expect.element(readAll).toBeVisible();
			await readAll.click();
			const preview = () =>
				document.querySelector(`section.pane[aria-label="${t('app.preview')}"]`)
					?.textContent ?? '';
			// The whole deck counts its bytes; the part didn't.
			await expect.poll(preview).toMatch(/Bytes\s*6/);
			await expect.element(readAll).not.toBeInTheDocument();
		} finally {
			uninstall('decks');
		}
	});

	it('a markdown file with its aui file: read as markdown, its blocks grouped, and Group in a column menu groups another', async () => {
		await openApp({ example: 'orders' });
		await expect.poll(printedName).toBe(ORDERS);
		const csv = 'product,units\nPen,2\nPen,3\nInk,1\n';
		openFiles({
			'sales.md': `# Sales\n\n\`\`\`csv #grouped\n${csv}\`\`\`\n\n\`\`\`csv #plain\n${csv}\`\`\`\n`,
			'sales.aui.json': '{"$.blocks.grouped": {"groupBy": "product"}}'
		});
		const grouped = () => document.querySelectorAll('.au-grouped').length;
		// Its blocks exist only once it's read as markdown, by its name.
		await expect.poll(grouped).toBe(1);
		const heading = [...document.querySelectorAll('th')].findLast(
			(th) => th.textContent?.trim() === 'Product'
		)!;
		rightClick(heading);
		await expect.element(page.getByRole('menu')).toBeVisible();
		[...document.querySelectorAll<HTMLElement>('[role^=menuitem]')]
			.find((b) => b.textContent?.trim() === t('menu.group'))!
			.click();
		await expect.poll(grouped).toBe(2);
	});

	it('a file read from its bytes with its aui file: its document shows, and stays a part until asked for all', async () => {
		install(decks);
		try {
			await openApp({ example: 'orders' });
			await expect.poll(printedName).toBe(ORDERS);
			const preview = () =>
				document.querySelector(`section.pane[aria-label="${t('app.preview')}"]`)
					?.textContent ?? '';
			openFiles({ 'first.deck': 'abc', 'first.aui.json': '{}' });
			await expect.poll(preview).toMatch(/Bytes\s*3/);
			openFiles({ 'big.deck': 'abcdef', 'big.aui.json': '{}' });
			await expect
				.element(page.getByRole('button', { name: t('app.readAll') }))
				.toBeVisible();
		} finally {
			uninstall('decks');
		}
	});

	it('an example after files opened together: its name, and no word about a file skipped among them', async () => {
		await openApp({ example: 'orders' });
		await expect.poll(printedName).toBe(ORDERS);
		openFiles({
			'a.json': '{"x":1}',
			'b.json': '{"x":2}',
			'bad.json': '{'
		});
		await expect.poll(printedName).toBe('a and 2 more files');
		await expect.element(skipped()).toBeVisible();
		goBackTo({ example: 'orders' });
		await expect.poll(printedName).toBe(ORDERS);
		await expect.element(skipped()).not.toBeInTheDocument();
	});

	it('an example after another: its text read under its own name, no error even for a frame', async () => {
		await openApp({ example: 'charts' });
		await expect.poll(printedName).not.toBe('Arbitrary UI');
		// An error strip that comes and goes within a frame is gone before a poll looks: watch for it.
		const errors: string[] = [];
		const SAYS_UNREADABLE = '.banner.error, .au-csv-as-cells';
		const watch = new MutationObserver((ms) => {
			const added = ms.flatMap((m) => [...m.addedNodes]);
			for (const n of added.filter((a) => a instanceof Element))
				for (const el of [n, ...n.querySelectorAll(SAYS_UNREADABLE)])
					if (el.matches(SAYS_UNREADABLE))
						errors.push(el.textContent?.trim() ?? '');
		});
		watch.observe(document.body, { subtree: true, childList: true });
		try {
			// Markdown, then JSON, then CSV, then JSON: each read once, as what it is.
			goBackTo({ example: 'orders' });
			await expect.poll(printedName).toBe(ORDERS);
			goBackTo({ example: 'csv-export' });
			await expect.poll(printedName).toBe('CSV export');
			goBackTo({ example: 'orders' });
			await expect.poll(printedName).toBe(ORDERS);
		} finally {
			watch.disconnect();
		}
		expect(errors).toEqual([]);
	});

	it('a file too complex for its parser, after another: shown as its text, saying so, nothing of the one before', async () => {
		await openApp({ example: 'problem-child' });
		await expect.element(page.getByText('Tweet ID')).toBeVisible();
		goBackTo({ example: 'aliases-that-expand-to-billions' });
		await expect
			.poll(() => document.querySelector('.au-too-complex'))
			.not.toBeNull();
		expect(document.querySelector('.banner.error')).toBeNull();
		expect(page.getByText('Tweet ID').query()).toBeNull();
	});

	it('a file that doesn’t read, after another: says why, and shows nothing of the one before', async () => {
		await rememberFolder({
			'cities.json': '[{"city":"Brno"}]',
			'broken.json': '{"a": '
		});
		await openApp({ folder: 'page-spec', file: 'cities.json' });
		await expect.element(page.getByText('Brno')).toBeVisible();
		goBackTo({ folder: 'page-spec', file: 'broken.json' });
		await expect.poll(printedName).toBe('broken.json');
		await expect
			.poll(() => document.querySelector('.banner.error'))
			.not.toBeNull();
		expect(page.getByText('Brno').query()).toBeNull();
	});

	it('saving a character the file’s encoding lacks: a CSV asks first, JSON takes its escape', async () => {
		await rememberFolder({ 'a.json': '[]', 'b.csv': '' });
		const root = await navigator.storage.getDirectory();
		const dir = await root.getDirectoryHandle('page-spec');
		const file = async (name: string) =>
			(await dir.getFileHandle(name)).getFile();
		const latin = (text: string) =>
			Uint8Array.from(text, (c) => c.charCodeAt(0));
		const put = async (name: string, text: string) => {
			const w = await (await dir.getFileHandle(name)).createWritable();
			await w.write(latin(text));
			await w.close();
		};
		const names = 'Zoë Müller,Bjørn,François,Peña,naïve café,Düsseldorf';
		const csv = `name\n${names.replaceAll(',', '\n')}\n`;
		await put('b.csv', csv);
		const json = JSON.stringify(names.split(',').map((name) => ({ name })));
		await put('a.json', json);
		const bytes = async (name: string) =>
			new Uint8Array(await (await file(name)).arrayBuffer());
		const save = () =>
			document.body.dispatchEvent(
				new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true })
			);
		const editor = () =>
			[...document.querySelectorAll<HTMLElement>('.cm-editor')]
				.map((el) => EditorView.findFromDOM(el)!)
				.find((v) => v.state.doc.toString().includes('Bj'))!;
		const append = (after: string, insert: string) =>
			editor().dispatch({
				changes: {
					from: editor().state.doc.toString().indexOf(after) + after.length,
					insert
				},
				userEvent: 'input.type'
			});
		const dialog = () => document.querySelector('dialog[open]');
		const answer = (name: string) =>
			page.getByRole('button', { name, exact: true }).click();

		await openApp({
			folder: 'page-spec',
			file: 'b.csv',
			layout: 'side',
			panes: 'editor,preview'
		});
		await expect.poll(() => !!editor()).toBe(true);
		append('Bjørn', ' ř');
		save();
		await expect
			.poll(() => dialog()?.textContent)
			.toContain('has no “ř” (U+0159)');
		await answer(t('encoding.unfitBack'));
		await expect.poll(dialog).toBeNull();
		expect(await bytes('b.csv')).toEqual(latin(csv));
		// The character that doesn't fit is selected, the edit still there.
		await expect
			.poll(() => {
				const { from, to } = editor().state.selection.main;
				return editor().state.sliceDoc(from, to);
			})
			.toBe('ř');
		save();
		await expect.poll(dialog).not.toBeNull();
		await answer(t('encoding.unfitSave'));
		const utf8 = `\ufeff${csv.replace('Bjørn', 'Bjørn ř')}`;
		await expect
			.poll(async () =>
				new TextDecoder('utf-8', { ignoreBOM: true }).decode(
					await bytes('b.csv')
				)
			)
			.toBe(utf8);
		// UTF-8 from here on: nothing to ask.
		append('Bjørn ř', ' č');
		save();
		await expect
			.poll(async () => (await file('b.csv')).size)
			.toBe(new TextEncoder().encode(utf8).length + 3);
		expect(dialog()).toBeNull();

		goBackTo({ folder: 'page-spec', file: 'a.json' });
		await expect
			.poll(() => editor()?.state.doc.toString().startsWith('['))
			.toBe(true);
		append('François', ' я');
		save();
		await expect
			.poll(() => document.querySelector('.banner.note')?.textContent ?? '')
			.toMatch(/Saved “я” as \\u044f: \S+ has no such character\./);
		expect(editor().state.doc.toString()).toContain('François \\u044f');
		expect(await bytes('a.json')).toEqual(
			latin(json.replace('François', 'François \\u044f'))
		);
	});

	it('a file in a remembered folder, then files picked: the folder’s file is no longer the open one', async () => {
		await rememberFolder({ 'cities.json': '[{"city":"Brno"}]' });
		await openApp({ folder: 'page-spec', file: 'cities.json' });
		await expect.poll(printedName).toBe('cities.json');
		await expect.poll(() => location.search).toContain('file=cities.json');
		openFiles({ 'a.json': '{"x":1}' });
		await expect.poll(printedName).toBe('a');
		await expect.poll(() => location.search).not.toContain('file=');
		expect(localStorage.getItem('arbitrary-ui:current')).toBeNull();
	});

	it('an example, then files picked: the editor keeps the tab it shows, empty where they have no such file', async () => {
		/** Names the editor's tab on show by what it holds: data, aui, css or schema. */
		const selectedTab = () =>
			document
				.querySelector('[role=tab][aria-selected=true]')
				?.id.split('-tab-')[1];
		/** Returns the text of the editor in the tab on show. */
		const editorText = () => {
			const tab = document.querySelector('[role=tab][aria-selected=true]');
			const panel = document.getElementById(
				tab?.getAttribute('aria-controls') ?? ''
			);
			return panel?.querySelector('.cm-content')?.textContent.trim();
		};
		await openApp(
			{ example: 'orders', layout: 'side', panes: 'editor,preview' },
			{ 'arbitrary-ui:tab': 'aui' }
		);
		await expect.poll(printedName).toBe('Orders');
		expect(selectedTab()).toBe('aui');
		await expect.poll(editorText).not.toBe('');
		openFiles({ 'a.json': '{"x":1}' });
		await expect.poll(printedName).toBe('a');
		expect(selectedTab()).toBe('aui');
		await expect.poll(editorText).toBe('');
	});

	it('what the browser extension hands over, after files picked: named by none of them', async () => {
		// A real window stands in for the extension's page: the app takes a handoff only from its opener.
		const frame = document.body.appendChild(document.createElement('iframe'));
		const opener = frame.contentWindow!;
		Object.defineProperty(window, 'opener', {
			value: opener,
			configurable: true
		});
		await openApp({ from: 'extension' });
		openFiles({ 'a.json': '{"x":1}', 'b.json': '{"x":2}' });
		await expect.poll(printedName).toBe('a + b');
		dispatchEvent(
			new MessageEvent('message', {
				origin: 'chrome-extension://test',
				source: opener,
				data: {
					type: 'arbitrary-ui:open',
					text: '{"site":"handed-over"}',
					source: 'https://example.com/api'
				}
			})
		);
		await expect.element(page.getByText('handed-over')).toBeVisible();
		expect(printedName()).toBe('Arbitrary UI');
		frame.remove();
	});
});

describe('a folder', { timeout: 60_000 }, () => {
	const FILES = {
		'cities.json': '[{"city":"Brno"}]',
		'notes/plan.json': '{"step":"pack"}'
	};

	/**
	 * Opens the app at `query` with no document beside Files (an empty editor, not the first visit's
	 * example), the browser keeping `kept` too.
	 */
	const openFolderApp = (
		query: Record<string, string> = {},
		kept: Record<string, string> = {}
	) => openApp(query, { ...NOTHING_KEPT, ...kept });

	it('opens from the home page as a table of its files, the path above it, its name in the address', async () => {
		await rememberFolder(FILES);
		await openFolderApp();
		await page.getByRole('link', { name: 'page-spec' }).click();
		await expect
			.element(page.getByRole('link', { name: 'cities.json' }))
			.toBeVisible();
		await expect.poll(trailNames).toEqual([t('app.home'), 'page-spec']);
		await expect.poll(() => location.search).toContain('folder=page-spec');
	});

	it('opens a file clicked as the document beside it, the folder staying; Shift-click opens it in the folder’s place', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const city = page.getByRole('link', { name: 'cities.json' });
		await city.click();
		await expect.element(page.getByText('Brno')).toBeVisible();
		await expect.poll(printedName).toBe('cities.json');
		await expect
			.poll(trailNames)
			.toEqual([t('app.home'), 'page-spec', 'cities.json']);
		// Both named by the address: the folder in Files, and its file open.
		await expect
			.poll(() => location.search)
			.toMatch(/folder=page-spec&dir&file=cities.json/);
		expect(document.querySelector('.files-pane')).not.toBeNull();
		await city.click({ modifiers: ['Shift'] });
		await expect.poll(() => document.querySelector('.files-pane')).toBeNull();
		await expect.element(page.getByText('Brno')).toBeVisible();
	});

	it('searches, from the status bar, the pane last clicked: the folder in Files, or the file open beside it, named in the box', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		await expect
			.element(page.getByPlaceholder('Search page-spec…'))
			.toBeVisible();
		await page.getByRole('link', { name: 'cities.json' }).click();
		const brno = page.getByText('Brno');
		await expect.element(brno).toBeVisible();
		// Files has no search of its own: the status bar's is the one.
		const pane = document.querySelector('.files-pane')!;
		expect(pane.querySelector('[aria-label="Search the document"]')).toBeNull();
		await brno.click();
		const box = page.getByPlaceholder('Search cities.json…');
		await expect.element(box).toBeVisible();
		await box.fill('Brno');
		const hits = () =>
			[...document.querySelectorAll('.au-find-panel .au-find-hit')].map(
				(h) => h.textContent ?? ''
			);
		await expect.poll(hits).toHaveLength(1);
		expect(hits()[0]).toContain('Brno');
		// Back in the folder's pane, the words typed search it instead: a click on an empty spot,
		// since a click on a name (Ctrl or not) opens the file.
		await userEvent.click(pane, {
			position: { x: pane.clientWidth - 8, y: pane.clientHeight - 8 }
		});
		await expect
			.element(page.getByPlaceholder('Search page-spec…'))
			.toHaveValue('Brno');
	});

	it('as icons, opens a subfolder in place, and the path above goes back up', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec', mode: 'small' });
		await page.getByRole('link', { name: 'notes' }).click();
		await expect
			.element(page.getByRole('link', { name: 'plan.json' }))
			.toBeVisible();
		await expect
			.poll(trailNames)
			.toEqual([t('app.home'), 'page-spec', 'notes']);
		await page.getByRole('button', { name: 'page-spec' }).click();
		await expect
			.element(page.getByRole('link', { name: 'cities.json' }))
			.toBeVisible();
	});

	it('makes a file and a folder in the folder on show, asking their names: the folder, empty, a row of its own', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		await page.getByRole('button', { name: t('folders.newFile') }).click();
		const file = await nameDialog(t('folders.createFile'));
		await file.field.fill('made.json');
		await file.use.click();
		await expect
			.element(page.getByRole('link', { name: 'made.json' }))
			.toBeVisible();
		await page.getByRole('button', { name: t('folders.newFolder') }).click();
		await nameDialog(t('folders.createFolder'));
		await userEvent.keyboard('drafts{Enter}');
		// A folder line like the others', with nothing to open.
		await expect
			.poll(() =>
				[...document.querySelectorAll('tr.au-group .group-label')].map((l) =>
					l.textContent?.trim()
				)
			)
			.toContain('drafts');
	});

	it('says under the field a new file’s name that is taken or not allowed; Escape makes nothing and gives the focus back', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const button = page.getByRole('button', { name: t('folders.newFile') });
		await button.click();
		const { field, problem } = await nameDialog(t('folders.createFile'));
		await userEvent.keyboard('cities.json{Enter}');
		await expect
			.poll(problem)
			.toBe(t('folders.nameTaken', { name: 'cities.json' }));
		await expect.element(field).toHaveValue('cities.json');
		await expect.element(field).toHaveFocus();
		await field.fill('a/b');
		await expect.poll(problem).toBe('');
		await userEvent.keyboard('{Enter}');
		await expect.poll(problem).toBe(t('folders.nameInvalid'));
		await field.fill('new.json');
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.querySelector('dialog')).toBeNull();
		await expect.element(button).toHaveFocus();
		const top = await (
			await navigator.storage.getDirectory()
		).getDirectoryHandle('page-spec');
		await expect(top.getFileHandle('new.json')).rejects.toThrow();
	});

	it('listed again as the window gets the focus back: nothing moves where nothing changed, and a file saved meanwhile shows', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const table = () => document.querySelector('.preview-scroll.listing')!;
		// The pointer onto the list's heading: one an earlier test left over New file… shows its tooltip here.
		await userEvent.hover(page.getByRole('heading').first());
		// Sizes and dates are read after the rows show.
		await expect.poll(() => table().textContent).toMatch(/\d B/);
		const rows = table().parentElement!;
		let changes = 0;
		const watch = new MutationObserver((m) => (changes += m.length));
		watch.observe(rows, {
			childList: true,
			subtree: true,
			characterData: true,
			attributes: true
		});
		onTestFinished(() => watch.disconnect());
		// The first listing is over once nothing has moved for a while.
		await expect
			.poll(
				async () => {
					changes = 0;
					await new Promise((done) => setTimeout(done, 300));
					return changes;
				},
				{ timeout: 5000 }
			)
			.toBe(0);
		dispatchEvent(new Event('focus'));
		await new Promise((done) => setTimeout(done, 500));
		expect(changes).toBe(0);
		const top = await (
			await navigator.storage.getDirectory()
		).getDirectoryHandle('page-spec');
		await writeFile(top, 'saved-elsewhere.json', '{}');
		dispatchEvent(new Event('focus'));
		await expect
			.element(page.getByRole('link', { name: 'saved-elsewhere.json' }))
			.toBeVisible();
	});

	it('renames a file in a subfolder in place, its name a field, where the file is', async () => {
		// notes holds one file: still a table, its row a menu.
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec', dir: 'notes' });
		const plan = page.getByRole('link', { name: 'plan.json' });
		await expect.element(plan).toBeVisible();
		plan
			.element()
			.dispatchEvent(
				new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
			);
		await page.getByRole('menuitem', { name: t('folders.rename') }).click();
		const field = page.getByRole('textbox', {
			name: t('folders.renameTo', { name: 'plan.json' })
		});
		await expect.element(field).toHaveFocus();
		// The name without its extension is picked: typing keeps .json.
		await userEvent.keyboard('steps{Enter}');
		await expect
			.element(page.getByRole('link', { name: 'steps.json' }))
			.toBeVisible();
		const notes = await (
			await navigator.storage.getDirectory()
		)
			.getDirectoryHandle('page-spec')
			.then((d) => d.getDirectoryHandle('notes'));
		await expect(notes.getFileHandle('steps.json')).resolves.toBeTruthy();
	});

	it('says under the field a name that is taken, and keeps it open; Escape leaves the name', async () => {
		await rememberFolder({ ...FILES, 'notes/old.json': '[]' });
		await openFolderApp({ folder: 'page-spec', dir: 'notes' });
		const link = page.getByRole('link', { name: 'plan.json' });
		await expect.element(link).toBeVisible();
		link.element().focus();
		await userEvent.keyboard('{F2}old{Enter}');
		await expect
			.element(
				page.getByText(t('folders.nameTaken', { name: 'old.json' }), {
					exact: false
				})
			)
			.toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect
			.element(page.getByRole('link', { name: 'plan.json' }))
			.toBeVisible();
	});

	it('takes a file manager’s keys: F2 renames, Delete deletes after asking, Backspace goes up', async () => {
		await rememberFolder({ ...FILES, 'notes/old.json': '[]' });
		await openFolderApp({ folder: 'page-spec', dir: 'notes' });
		const focusOn = async (name: string) => {
			const link = page.getByRole('link', { name });
			await expect.element(link).toBeVisible();
			link.element().focus();
		};
		await focusOn('plan.json');
		await userEvent.keyboard('{F2}steps{Enter}');
		await expect
			.element(page.getByRole('link', { name: 'steps.json' }))
			.toBeVisible();
		await focusOn('old.json');
		await userEvent.keyboard('{Delete}');
		const dialog = await deleteDialog();
		expect(dialog.text()).toContain(
			t('folders.deleteConfirm', { name: 'old.json', kind: 'file' })
		);
		// Cancel has the focus: Enter alone deletes nothing.
		await expect.poll(dialog.focused).toBe(t('common.cancel'));
		await dialog.button(t('folders.deleteNow')).click();
		await expect
			.element(page.getByRole('link', { name: 'old.json' }))
			.not.toBeInTheDocument();
		await focusOn('steps.json');
		await userEvent.keyboard('{Backspace}');
		await expect.poll(trailNames).toEqual([t('app.home'), 'page-spec']);
	});

	it('deletes the files picked together, asking once', async () => {
		await rememberFolder({ ...FILES, 'notes/old.json': '[]' });
		await openFolderApp({ folder: 'page-spec', dir: 'notes' });
		await fromMore(t('table.selectItems'));
		await userEvent.keyboard('{ArrowDown} {Shift>}{ArrowDown}{/Shift}');
		await page.getByRole('button', { name: t('folders.delete') }).click();
		const dialog = await deleteDialog();
		expect(dialog.text()).toContain(
			t('folders.deleteConfirmPicked', { count: 2, n: '2' })
		);
		await dialog.button(t('folders.deleteNow')).click();
		await expect
			.element(page.getByRole('link', { name: 'plan.json' }))
			.not.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'old.json' }))
			.not.toBeInTheDocument();
	});

	it('is no text in the editor, and keeps a column sorted for the next time it shows', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		// The File heading's sort button; "Files" is the subfolders' count.
		const sortByFile = page.getByRole('button', {
			name: t('common.file'),
			exact: true
		});
		const sorted = () =>
			sortByFile.query()?.closest('th')?.getAttribute('aria-sort');
		await sortByFile.click();
		await expect.poll(sorted).toBe('ascending');
		await expect
			.poll(() => localStorage.getItem('arbitrary-ui:folder-aui:f:'))
			.toContain('sort');
		await page.getByRole('button', { name: t('app.home') }).click();
		await page.getByRole('link', { name: 'page-spec' }).click();
		await expect.poll(sorted).toBe('ascending');
		expect(localStorage.getItem(KEPT_TEXT) ?? '').not.toContain('cities.json');
		await expect
			.element(page.elementLocator(document.getElementById('export')!))
			.toBeDisabled();
	});

	it('the status bar fills the window with the pane last clicked in; Esc shows the rest again', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		await page.getByRole('link', { name: 'cities.json' }).click();
		const brno = page.getByText('Brno');
		await expect.element(brno).toBeVisible();
		// The panes carry no button of their own in their corner (a table keeps its own): the status bar's is the one.
		expect(
			document.querySelectorAll('.main .au-doc-tools [aria-label="Maximize"]')
		).toHaveLength(0);
		await brno.click();
		const header = () => document.querySelector<HTMLElement>('header.header')!;
		await page.getByRole('button', { name: t('app.fillPane') }).click();
		await expect.poll(() => header().hidden).toBe(true);
		await expect.poll(() => document.querySelector('.files-pane')).toBeNull();
		await expect.element(brno).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => header().hidden).toBe(false);
		await expect
			.poll(() => document.querySelector('.files-pane'))
			.not.toBeNull();
	});

	it('is the page with nothing open, then a panel beside the file: put away with its ×, back from the rail', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const filesToggle = page
			.getByRole('navigation', { name: t('app.panels') })
			.getByRole('button', { name: t('common.files'), exact: true });
		await expect.element(filesToggle).toHaveAttribute('aria-pressed', 'true');
		await page.getByRole('link', { name: 'cities.json' }).click();
		await expect.element(page.getByText('Brno')).toBeVisible();
		await page
			.getByRole('button', {
				name: t('app.closePane', { name: t('common.files') })
			})
			.click();
		await expect.poll(() => document.querySelector('.files-pane')).toBeNull();
		await filesToggle.click();
		await expect
			.poll(() => document.querySelector('.files-pane'))
			.not.toBeNull();
		await expect
			.element(page.getByRole('link', { name: 'cities.json' }))
			.toBeVisible();
	});

	it('offers no tools for reading data: no formulas, summaries or code, the ways it shows as icons', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const files = () => document.querySelector('.files-pane')!;
		await expect
			.element(page.getByRole('button', { name: t('table.tree'), exact: true }))
			.toBeVisible();
		expect(files().querySelector('.tool.formulas')).toBeNull();
		await page
			.elementLocator(files())
			.getByRole('button', { name: t('table.more') })
			.click();
		const items = () =>
			[...document.querySelectorAll('[role=menu] [role^=menuitem]')].map((i) =>
				i.textContent.trim()
			);
		await expect.poll(items).toContain(t('table.selectItems'));
		expect(items().join()).not.toContain(t('table.summarizeColumns'));
		expect(items().join()).not.toContain(t('menu.showAsCode'));
	});

	it('shows its ways on the panel’s strip beside a file, in its table’s toolbar as the page', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const modesIn = (where: string) =>
			!!document.querySelector(`.files-pane ${where} .folder-modes`);
		await expect.poll(() => modesIn('.au-table-toolbar')).toBe(true);
		expect(modesIn('.panel-strip')).toBe(false);
		await page.getByRole('link', { name: 'cities.json' }).click();
		await expect.poll(() => modesIn('.panel-strip')).toBe(true);
		expect(modesIn('.au-table-toolbar')).toBe(false);
	});

	it('shows the way picked under it, kept in the address', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const tree = page.getByRole('button', {
			name: t('table.tree'),
			exact: true
		});
		await tree.click();
		await expect.poll(() => location.search).toContain('mode=tree');
		await expect.element(tree).toHaveAttribute('aria-pressed', 'true');
	});

	it('as a tree, lists the files of every folder below but what .gitignore leaves out, which one level still shows', async () => {
		await rememberFolder({
			...FILES,
			'.gitignore': 'node_modules/\n',
			'node_modules/lib/index.json': '{}',
			'notes/deep/later.json': '[]'
		});
		await openFolderApp({ folder: 'page-spec', mode: 'small' });
		await expect
			.element(page.getByRole('link', { name: 'node_modules' }))
			.toBeVisible();
		await page
			.getByRole('button', { name: t('table.tree'), exact: true })
			.click();
		const table = () => document.querySelector('.au-table')?.textContent ?? '';
		// `notes` holds plan.json and, a folder further down, later.json.
		await expect
			.poll(table)
			.toMatch(
				new RegExp(`notes\\s*${t('count.items', { count: 2, n: '2' })}`)
			);
		expect(table()).not.toContain('node_modules');
	});

	it('as a tree, going to a match in the status bar opens the folders above it', async () => {
		await rememberFolder({
			...FILES,
			'notes/later.json': '[]',
			'notes/deep/deep-test.json': '{}',
			'notes/deep/other.json': '{}'
		});
		await openFolderApp({ folder: 'page-spec' });
		await page
			.getByRole('button', { name: t('table.tree'), exact: true })
			.click();
		await expect.poll(() => document.querySelector('tr.au-group')).toBeTruthy();
		const box = page.getByPlaceholder('Search page-spec…');
		await box.fill('deep-test');
		await userEvent.keyboard('{Enter}');
		await expect
			.element(page.getByRole('link', { name: 'deep-test.json' }))
			.toBeVisible();
		await expect
			.poll(
				() => document.querySelector('.au-flash')?.closest('tr')?.textContent
			)
			.toContain('deep-test.json');
	});

	/**
	 * Opens the folder as a tree, `notes` holding two files (plan.json, 15 bytes, and later.json, 2):
	 * a folder of one shows as one line with its file, no group. Returns how to find a folder's line.
	 */
	async function openTree() {
		await rememberFolder({ ...FILES, 'notes/later.json': '[]' });
		await openFolderApp({ folder: 'page-spec' });
		await page
			.getByRole('button', { name: t('table.tree'), exact: true })
			.click();
		return (name: string) =>
			[...document.querySelectorAll('tr.au-group')].find(
				(tr) => tr.querySelector('.group-label')?.textContent?.trim() === name
			);
	}

	it('beside an open file, the top bar marks the folder Files shows on its path; Files has a path of its own only off it', async () => {
		const line = await openTree();
		await page.getByRole('link', { name: 'cities.json' }).click();
		await expect
			.poll(trailNames)
			.toEqual([t('app.home'), 'page-spec', 'cities.json']);
		const here = () =>
			[...document.querySelectorAll('#trail .here')].map((b) =>
				b.textContent.trim()
			);
		await expect.poll(here).toEqual(['page-spec']);
		expect(document.querySelector('.files-path')).toBeNull();
		await expect.poll(() => line('notes')).toBeTruthy();
		rightClick(line('notes')!);
		await page.getByRole('menuitem', { name: t('common.open') }).click();
		await expect
			.poll(() => document.querySelector('.files-path')?.textContent)
			.toContain('notes');
		expect(here()).toEqual([]);
	});

	it('as a tree, a folder’s line says how big it is, and the footer how big all of it is', async () => {
		const line = await openTree();
		const notesSize = () =>
			line('notes')
				?.querySelector('.au-subtotal[data-key="size"]')
				?.textContent?.trim();
		await expect.poll(notesSize).toBe('17 B');
		await expect
			.poll(
				() => document.querySelector('.au-tf[data-key="size"]')?.textContent
			)
			.toContain('34 B');
	});

	it('as a tree, a folder’s line has a menu: open it, make, rename, delete, copy its path, open or close all below', async () => {
		const line = await openTree();
		await expect.poll(() => line('notes')).toBeTruthy();
		rightClick(line('notes')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()).toEqual([
			t('common.open'),
			t('folders.newFile'),
			t('folders.newFolder'),
			t('folders.rename'),
			t('folders.delete'),
			t('common.copyPath'),
			'—',
			t('common.expandAll'),
			t('common.collapseAll')
		]);
		const copied = watchCopies();
		try {
			await page.getByRole('menuitem', { name: t('common.copyPath') }).click();
			await expect.poll(copied.lastText).toBe('notes');

			rightClick(line('notes')!);
			await page
				.getByRole('menuitem', { name: t('folders.newFolder') })
				.click();
			await nameDialog(t('folders.createFolder'));
			await userEvent.keyboard('drafts{Enter}');
			const top = await (
				await navigator.storage.getDirectory()
			).getDirectoryHandle('page-spec');
			const notes = await top.getDirectoryHandle('notes');
			await expect
				.poll(() =>
					notes.getDirectoryHandle('drafts').then(
						() => true,
						() => false
					)
				)
				.toBe(true);

			rightClick(line('notes')!);
			await page.getByRole('menuitem', { name: t('folders.rename') }).click();
			const { field } = await nameDialog(t('folders.renameNow'));
			await expect.element(field).toHaveValue('notes');
			// The whole name starts picked: typing takes its place.
			await userEvent.keyboard('plans{Enter}');
			await expect.poll(() => line('plans')).toBeTruthy();

			rightClick(line('plans')!);
			await page.getByRole('menuitem', { name: t('common.open') }).click();
			await expect
				.poll(trailNames)
				.toEqual([t('app.home'), 'page-spec', 'plans']);
		} finally {
			copied.restore();
		}
	});

	it('a file’s row has its own commands, each with its icon, and nothing of the column’s menu', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		const row = (name: string) =>
			page.getByRole('link', { name, exact: true }).element().closest('td')!;
		await expect
			.element(page.getByRole('link', { name: 'cities.json' }))
			.toBeVisible();
		rightClick(row('cities.json'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()).toEqual([
			// A click opens it beside Files, as Enter does; a Shift-click in Files' place.
			`${t('common.open')} Enter`,
			`${t('folders.openHere')} Shift+Enter`,
			`${t('folders.rename')} F2`,
			t('folders.duplicate'),
			`${t('folders.delete')} Delete`,
			t('common.copyPath')
		]);
		expect(
			document.querySelectorAll('[role=menu] [role^=menuitem] .item-icon')
		).toHaveLength(6);
	});

	it('reads the columns that start hidden once shown: a kind of file’s own; the tree leaves out what .gitignore names', async () => {
		install(decks);
		try {
			await rememberFolder({
				'.gitignore': 'build/\n*.log\n',
				'talk.deck': 'abcde\nthe rest',
				'debug.log': '',
				'build/out.json': '{}'
			});
			await openFolderApp(
				{ folder: 'page-spec' },
				{
					'arbitrary-ui:folder-aui:f:': JSON.stringify({
						slides: { hidden: false }
					})
				}
			);
			const row = (name: string) =>
				[...document.querySelectorAll('.au-table tbody tr')].find((tr) =>
					tr.textContent?.includes(name)
				)?.textContent ?? '';
			await expect.poll(() => row('talk.deck')).toMatch(/14 B\s*5/);
			// The tree lists the folder first and leaves out what .gitignore names once it has read it.
			await expect.poll(() => row('debug.log')).toBe('');
			expect(row('out.json')).toBe('');
		} finally {
			uninstall('decks');
		}
	});

	it('reads none of a kind of file’s own columns while they stay hidden', async () => {
		install(decks);
		const read = vi.spyOn(decks.files![0].columns!, 'read');
		try {
			await rememberFolder({ 'talk.deck': 'abcde' });
			await openFolderApp({ folder: 'page-spec' });
			// Its size shows: what the table reads of the files is read.
			await expect
				.poll(() => document.querySelector('.au-table tbody')?.textContent)
				.toMatch(/5 B/);
			expect(read).not.toHaveBeenCalled();
		} finally {
			read.mockRestore();
			uninstall('decks');
		}
	});

	it('two folders of the same name are two tiles, each opening its own files', async () => {
		await rememberFolder({ 'one.json': '[1]' });
		await rememberFolder(
			{ 'two.json': '[2]' },
			{
				dir: 'page-spec-2',
				id: 'g',
				name: 'page-spec'
			}
		);
		// A folder named as an app tile is that folder, not the examples.
		await rememberFolder(
			{ 'three.json': '[3]' },
			{
				dir: 'page-spec-3',
				id: 'h',
				name: 'Examples'
			}
		);
		await openFolderApp();
		const tiles = page.getByRole('link', { name: 'page-spec', exact: true });
		await expect.poll(() => tiles.elements().length).toBe(2);
		await tiles.nth(1).click();
		await expect
			.element(page.getByRole('link', { name: 'two.json' }))
			.toBeVisible();
		await page.getByRole('button', { name: t('app.home') }).click();
		// The folder comes first, the app's own tiles on their line after it.
		await page
			.getByRole('link', { name: t('folders.examples'), exact: true })
			.first()
			.click();
		await expect
			.element(page.getByRole('link', { name: 'three.json' }))
			.toBeVisible();
	});

	it('a tile whose folder is gone says so in a note that goes by itself, not a banner that stays', async () => {
		await rememberFolder(FILES);
		const root = await navigator.storage.getDirectory();
		await root.removeEntry('page-spec', { recursive: true });
		await openFolderApp();
		await page.getByRole('link', { name: 'page-spec' }).click();
		await expect
			.poll(() => document.querySelector('.au-toast')?.textContent ?? '')
			.toContain(t('app.openedGone', { kind: 'folder', name: 'page-spec' }));
		// In a warning's colors, as a banner of it was.
		expect(
			document.querySelector('.au-toast')?.classList.contains('warn')
		).toBe(true);
		expect(
			document.querySelector('.banner:not(.au-license-notice)')
		).toBeNull();
	});

	it('names a mask that hides nothing above the document, and none that does', async () => {
		await openFolderApp();
		openFiles({
			'one.json': '[{"email":"ada@secret.cz"},{"email":"bob@secret.cz"}]',
			'one.aui.json':
				'{ "emial": { "mask": "redact" }, "email": { "mask": "redact" } }'
		});
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-mask-unused')].map((e) =>
					e.textContent?.trim()
				)
			)
			.toEqual([
				t('aui.maskUnusedHint', { pattern: 'emial', suggestion: 'email' })
			]);
	});

	it.each([
		['closed', false],
		['open', true]
	])(
		'finds no masked value with the editor %s, in a file or a comparison, and says so',
		async (_, open) => {
			await openFolderApp();
			const masks = '{ "email": { "mask": "redact" } }';
			const person = (id: number) =>
				JSON.stringify([{ id, name: 'Ada', email: 'ada@secret.cz' }]);
			const input = () =>
				document.querySelector<HTMLInputElement>('.au-status-find input')!;
			const find = async (text: string) => {
				await expect.poll(input).toBeTruthy();
				await userEvent.fill(input(), text);
			};
			const status = () =>
				document.querySelector('.au-find-status')?.textContent?.trim();
			const said = () => document.querySelector('.au-find-note')?.textContent;
			const nothing = async () => {
				await find('ada@secret.cz');
				await expect.poll(status).toBe(t('find.noMatches'));
				expect(said()).toBe(t('find.masked'));
				await find('Ada');
				await expect.poll(status).not.toBe(t('find.noMatches'));
				expect(said()).toBe(t('find.masked'));
			};
			openFiles({ 'one.json': person(1), 'one.aui.json': masks });
			await expect.poll(printedName).toBe('one');
			await nothing();
			const editor = () =>
				[...document.querySelectorAll('.cm-editor')].some((e) =>
					e.checkVisibility()
				);
			if (open && !editor())
				await page
					.getByRole('navigation', { name: t('app.panels') })
					.getByRole('button', { name: t('app.paneEditor'), exact: true })
					.click();
			await expect.poll(editor).toBe(open);
			await nothing();
			openFiles({
				'one.json': person(1),
				'two.json': person(2),
				'one.aui.json': masks
			});
			await expect.poll(printedName).not.toBe('one');
			await nothing();
		}
	);

	it.each([
		['Home', {}],
		['a folder of files', { folder: 'page-spec' }]
	])('a broken file opened from %s is named there, with why', async (_, at) => {
		await rememberFolder(FILES);
		await openFolderApp(at);
		await expect
			.element(
				page.getByRole('link', { name: /page-spec|cities.json/ }).first()
			)
			.toBeVisible();
		openFiles({ 'half.json': '{"rows": [1, 2' });
		await expect
			.element(page.getByText(/^Skipped half\.json: \S/))
			.toBeVisible();
		await page.getByRole('button', { name: t('app.dismiss') }).click();
		await expect.element(skipped()).not.toBeInTheDocument();
		// The next one that reads opens, with nothing said of the one before.
		openFiles({ 'half.json': '{"rows": [1, 2' });
		await expect.element(skipped()).toBeVisible();
		openFiles({ 'whole.json': '[{"city":"Ostrava"}]' });
		await expect.element(page.getByText('Ostrava')).toBeVisible();
		await expect.element(skipped()).not.toBeInTheDocument();
	});

	it('a second paste offers to compare it with the first', async () => {
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		const [works, fails] = ['orders', 'stock'].map((aud) =>
			madeUpToken({ aud })
		);
		pasteText(works);
		await expect.element(page.getByText('orders')).toBeVisible();
		const offer = page.getByText(t('app.pastedBefore'));
		expect(offer.query()).toBeNull();
		pasteText(fails);
		await expect.element(offer).toBeVisible();
		await page
			.getByRole('button', { name: t('folders.compare'), exact: true })
			.click();
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-table thead th')].map((th) =>
					th.textContent.trim()
				)
			)
			.toEqual(['Key', 'Pasted 1', 'Pasted 2']);
		await expect
			.element(page.getByText(t('document.tokensUnchecked')))
			.toBeVisible();
		expect(offer.query()).toBeNull();
	});

	it('the sides of a comparison take the reader’s names, and open alone', async () => {
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		await comparePasted();
		const field = await renamingSide('Pasted 1');
		await userEvent.fill(field, 'Pasted 2');
		await userEvent.keyboard('{Enter}');
		await expect
			.element(page.getByText(t('folders.nameTaken', { name: 'Pasted 2' })))
			.toBeVisible();
		await userEvent.fill(field, 'works');
		await userEvent.keyboard('{Enter}');
		const headings = () =>
			[...document.querySelectorAll('.au-table thead th')].map((th) =>
				th.textContent.trim()
			);
		await expect.poll(headings).toEqual(['Key', 'works', 'Pasted 2']);

		await userEvent.keyboard('{Control>}s{/Control}');
		await expect
			.element(page.getByText(t('app.comparisonNotSaved')))
			.toBeVisible();

		await sideButton('works').click();
		await page.getByRole('menuitem', { name: t('app.openAlone') }).click();
		await expect.poll(headings).toEqual([]);
		await expect.element(page.getByText('Brno')).toBeVisible();
		expect(page.getByText('Zlín').query()).toBeNull();
		history.back();
		await expect.poll(headings).toEqual(['Key', 'works', 'Pasted 2']);
	});

	it('renaming a side keeps what was typed over the comparison, and Undo goes back over it', async () => {
		await openApp({ layout: 'side', panes: 'editor,preview' }, NOTHING_KEPT);
		await comparePasted();
		const text = () => shownEditor()?.state.doc.toString();
		// The editors' key: pasting shows the preview beside Files.
		await userEvent.keyboard('{Alt>}2{/Alt}');
		await expect.poll(text).toContain('"Pasted 2"');
		const made = text()!;
		shownEditor()!.dispatch({
			changes: { from: made.indexOf('Brno'), insert: 'by hand, ' }
		});
		const typed = text()!;
		await expect.element(page.getByText('by hand, Brno')).toBeVisible();

		await userEvent.fill(await renamingSide('Pasted 1'), 'works');
		await userEvent.keyboard('{Enter}');
		await expect.poll(text).toBe(typed.replace('"Pasted 1"', '"works"'));
		await expect.element(page.getByText('by hand, Brno')).toBeVisible();

		undo(shownEditor()!);
		expect(text()).toBe(typed);
		undo(shownEditor()!);
		expect(text()).toBe(made);
	});

	describe('Compare with…', () => {
		// Files' own table has headings too.
		const headings = () =>
			[...document.querySelectorAll('section:not(.files-pane) thead th')].map(
				(th) => th.textContent.trim()
			);
		const button = () =>
			page.getByRole('button', { name: t('app.compareWith'), exact: true });
		const asks = () => page.getByText(t('app.compareWithWhat'));
		/** Opens a.json from its folder and has it wait for the other side. */
		async function waits() {
			await rememberFolder({
				'a.json': '{"city":"Brno"}',
				'b.json': '{"city":"Zlín"}'
			});
			await openApp({ folder: 'page-spec' }, NOTHING_KEPT);
			await page.getByRole('link', { name: 'a.json' }).click();
			await expect.element(page.getByText('Brno')).toBeVisible();
			await button().click();
			await expect.element(asks()).toBeVisible();
		}

		it('takes a text pasted, then has nothing more to compare', async () => {
			await waits();
			expect(document.activeElement?.textContent).toBe(t('app.paste'));
			pasteText('{"city":"Praha"}');
			await expect.poll(headings).toEqual(['Key', 'a.json', 'Pasted']);
			expect(asks().query()).toBeNull();
			await expect.element(button()).toHaveAttribute('aria-disabled', 'true');
		});

		it('takes the text on the clipboard from its Paste button', async () => {
			await waits();
			const read = vi
				.spyOn(navigator.clipboard, 'readText')
				.mockResolvedValue('{"city":"Praha"}');
			onTestFinished(() => read.mockRestore());
			await page
				.getByRole('button', { name: t('app.paste'), exact: true })
				.click();
			await expect.poll(headings).toEqual(['Key', 'a.json', 'Pasted']);
		});

		it('takes a file clicked in Files, as Compare there shows the two', async () => {
			await waits();
			await page.getByRole('link', { name: 'b.json' }).click();
			await expect.poll(headings).toEqual(['Key', 'a', 'b']);
		});

		it('ends with Cancel and with Esc, the document staying', async () => {
			await waits();
			await page
				.getByRole('button', { name: t('common.cancel'), exact: true })
				.click();
			await expect.poll(() => asks().query()).toBeNull();
			await button().click();
			await expect.element(asks()).toBeVisible();
			await userEvent.keyboard('{Escape}');
			await expect.poll(() => asks().query()).toBeNull();
			await expect.element(page.getByText('Brno')).toBeVisible();
		});

		it('is in the view menu on a phone', async () => {
			await openApp({}, NOTHING_KEPT);
			await page.viewport(390, 844);
			pasteText('{"city":"Brno"}');
			await expect.element(page.getByText('Brno')).toBeVisible();
			await expect.poll(() => button().query()).toBeNull();
			await page.getByRole('button', { name: t('app.viewMenu') }).click();
			await page.getByRole('menuitem', { name: t('app.compareWith') }).click();
			await expect.element(asks()).toBeVisible();
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
			pasteText('{"city":"Praha"}');
			await expect.poll(headings).toEqual(['Key', 'Pasted 1', 'Pasted 2']);
		});
	});

	describe('a file picked or dropped by hand, on a phone', () => {
		const [works, fails] = ['orders', 'stock'].map((aud) =>
			madeUpToken({ aud })
		);
		const headings = () =>
			[...document.querySelectorAll('section:not(.files-pane) thead th')].map(
				(th) => th.textContent.trim()
			);

		/** Writes `files` to disk and has the file picker answer with them. */
		async function picks(files: Record<string, string>, at = 'picked-spec') {
			const dir = await freshFolder(at);
			const handles = [];
			for (const [name, text] of Object.entries(files))
				handles.push(await writeFile(dir, name, text));
			const picker = vi
				.spyOn(window, 'showOpenFilePicker')
				.mockResolvedValue(handles);
			onTestFinished(() => picker.mockRestore());
			return handles;
		}

		/** Opens the app as a phone shows it, on Home. */
		async function openPhone() {
			await touchScreen();
			await openApp({}, NOTHING_KEPT);
			await page.viewport(390, 844);
		}

		const openTile = () =>
			page.getByRole('link', { name: t('app.openFiles') }).click();

		it('opens a .txt, and a lone aui file as its data', async () => {
			await openPhone();
			await picks({ 'note.txt': 'Held at the border' });
			await openTile();
			await expect.element(page.getByText('Held at the border')).toBeVisible();
			await picks({ 'orders.aui.json': '{"total":{"label":"Grand total"}}' });
			openFiles({});
			await page.getByRole('link', { name: 'Arbitrary UI' }).click();
			await openTile();
			await expect.element(page.getByText('Grand total')).toBeVisible();
		});

		it('takes a .txt as the other side of Compare with…', async () => {
			await openPhone();
			pasteText(works);
			await expect.element(page.getByText('orders')).toBeVisible();
			await page.getByRole('button', { name: t('app.viewMenu') }).click();
			await page.getByRole('menuitem', { name: t('app.compareWith') }).click();
			await picks({ 'token-b.txt': fails });
			await page
				.getByRole('button', { name: t('app.openFiles'), exact: true })
				.click();
			await expect.poll(headings).toEqual(['Key', 'Pasted', 'token-b.txt']);
		});

		it('says why the CSS of the data shown can’t be its other side', async () => {
			await openPhone();
			await picks({ 'orders.json': '{"city":"Brno"}' });
			await openTile();
			await expect.element(page.getByText('Brno')).toBeVisible();
			await page.getByRole('button', { name: t('app.viewMenu') }).click();
			await page.getByRole('menuitem', { name: t('app.compareWith') }).click();
			// Its own folder: the data shown stays on disk.
			await picks({ 'orders.css': 'body {}' }, 'picked-too');
			await page
				.getByRole('button', { name: t('app.openFiles'), exact: true })
				.click();
			await expect.element(page.getByText(t('app.notCompared'))).toBeVisible();
		});

		it('a side keeps the name given to it, opened alone and compared again', async () => {
			await openPhone();
			await comparePasted();
			await userEvent.fill(await renamingSide('Pasted 1'), 'works');
			await userEvent.keyboard('{Enter}');
			await expect.poll(headings).toEqual(['Key', 'works', 'Pasted 2']);
			await sideButton('works').click();
			await page.getByRole('menuitem', { name: t('app.openAlone') }).click();
			await expect.poll(headings).toEqual([]);
			await page.getByRole('button', { name: t('app.viewMenu') }).click();
			await page.getByRole('menuitem', { name: t('app.compareWith') }).click();
			pasteText('{"city":"Praha"}');
			await expect.poll(headings).toEqual(['Key', 'works', 'Pasted']);
		});

		it('opens a .txt dropped with a folder', async () => {
			await openPhone();
			const dir = await freshFolder('dropped-spec');
			const folder = await dir.getDirectoryHandle('sub', { create: true });
			const note = await writeFile(dir, 'note.txt', 'Held at the border');
			const data = new DataTransfer();
			data.items.add(await note.getFile());
			const items = [folder, note].map((h) => ({
				kind: 'file',
				getAsFileSystemHandle: () => Promise.resolve(h)
			}));
			const drop = new Event('drop', { bubbles: true, cancelable: true });
			Object.defineProperty(drop, 'dataTransfer', {
				value: { types: ['Files'], items, files: data.files }
			});
			dispatchEvent(drop);
			await expect.element(page.getByText('Held at the border')).toBeVisible();
		});
	});

	it('Back to a comparison, canceled over unsaved changes, leaves the editor written in', async () => {
		await rememberFolder({ 'a.json': '{"price":10}' });
		await openApp(
			{ folder: 'page-spec', layout: 'side', panes: 'files,preview' },
			NOTHING_KEPT
		);
		await page.getByRole('link', { name: 'a.json' }).click();
		await page
			.getByRole('button', { name: t('app.compareWith'), exact: true })
			.click();
		pasteText('{"price":20}');
		await sideButton('a.json').click();
		await page.getByRole('menuitem', { name: t('app.openAlone') }).click();
		await userEvent.keyboard('{Alt>}2{/Alt}');
		// The whole text: the comparison, on show until the file is read, holds the 10 too.
		await expect
			.poll(() => shownEditor()?.state.doc.toString())
			.toBe('{"price":10}');
		const view = shownEditor()!;
		view.dispatch({
			changes: { from: 0, to: view.state.doc.length, insert: '{"price":11}' }
		});
		await expect.element(page.getByText('11', { exact: true })).toBeVisible();
		// Named once the step that Back undoes is in the history.
		await expect.poll(() => location.search).toContain('file=a.json');
		history.back();
		await page
			.getByRole('dialog')
			.getByRole('button', { name: t('common.cancel'), exact: true })
			.click();
		// Time for the panes to move, were they to.
		await new Promise((r) => setTimeout(r, 500));
		expect(shownEditor()?.state.doc.toString()).toBe('{"price":11}');
	});

	it('a file opened while Paste waits for the clipboard stays', async () => {
		const clipboard = Promise.withResolvers<string>();
		const read = vi
			.spyOn(navigator.clipboard, 'readText')
			.mockReturnValue(clipboard.promise);
		onTestFinished(() => read.mockRestore());
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		await page.getByRole('link', { name: t('app.paste') }).click();
		openFiles({ 'x.json': '{"city":"Brno"}' });
		await expect.element(page.getByText('Brno')).toBeVisible();
		clipboard.resolve('{"city":"Ostrava"}');
		await new Promise((r) => setTimeout(r, 300));
		expect(page.getByText('Ostrava').query()).toBeNull();
	});

	it('a text pasted on the last visit is offered too', async () => {
		await openApp(
			{ layout: 'side', panes: 'files,preview' },
			{ [KEPT_TEXT]: '{"text":"{\\"city\\":\\"Brno\\"}"}' }
		);
		await expect.element(page.getByText('Brno')).toBeVisible();
		pasteText('{"city":"Ostrava"}');
		await expect.element(page.getByText(t('app.pastedBefore'))).toBeVisible();
	});

	it('the home page tips how to open data and has no search; data pasted on the page opens', async () => {
		await openFolderApp();
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
		await expect.element(page.getByText(t('app.homeTipPaste'))).toBeVisible();
		expect(document.querySelector('.au-status-find')).toBeNull();
		pasteText('[{"city":"Ostrava"}]');
		await expect.element(page.getByText('Ostrava')).toBeVisible();
		// What an editor took, or refused as too large, isn't a new document.
		pasteText('[{"city":"Brno"}]', true);
		pasteText('[{"city":"Zlín"}]');
		await expect.element(page.getByText('Zlín')).toBeVisible();
		expect(page.getByText('Brno').query()).toBeNull();
	});

	it('on a touch screen, the app’s own buttons are large enough for a thumb, nothing past 390px', async () => {
		await touchScreen();
		await openFolderApp();
		await page.viewport(390, 844);
		pasteText('[{"city":"Ostrava","people":1},{"city":"Brno","people":2}]');
		await expect.element(page.getByText('Ostrava')).toBeVisible();
		// One an earlier test left would lie over the bar at the bottom.
		for (const toast of document.querySelectorAll('.au-toast')) toast.remove();
		for (const [selector, width, height = 44] of [
			// In the screen's corner, whose edges end its reach.
			['#home', 42, 40],
			// The header's groups are joined, with no room to part them: as wide as drawn. A button of
			// the pane right under one takes a few pixels of its height.
			['.tools .header-button', 24, 40],
			['.tools .segment', 44],
			['.rail .toggle', 44],
			['.au-status-find .flag', 32],
			['.au-status-bar > .icon-button', 38]
		] as const) {
			const found = [...document.querySelectorAll(selector)].filter(
				(el) => el.getBoundingClientRect().width
			);
			expect(found.length, selector).toBeGreaterThan(0);
			for (const el of found) {
				const size = tapSize(el);
				expect(size.width, `${selector}: width`).toBeGreaterThanOrEqual(
					width - 1
				);
				expect(size.height, `${selector}: height`).toBeGreaterThanOrEqual(
					height - 1
				);
			}
		}
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
	});

	it('on a touch screen, no button reaches past the screen’s edges, on Home, in the panels or searching', async () => {
		await touchScreen();
		await openFolderApp();
		await page.viewport(390, 844);
		/** Checks what shows now, once its buttons are laid out. */
		const fits = async (where: string) => {
			await expect
				.poll(
					() => [
						...pastScreenEdges(),
						...[document.documentElement.scrollWidth].filter((w) => w > 390)
					],
					{ message: where }
				)
				.toEqual([]);
		};
		const press = (name: string) =>
			page.getByRole('button', { name, exact: true }).click();
		await expect
			.element(page.getByRole('link', { name: t('app.openFiles') }))
			.toBeVisible();
		await fits('Home');
		pasteText('[{"city":"Ostrava","people":1},{"city":"Brno","people":2}]');
		await expect.element(page.getByText('Ostrava')).toBeVisible();
		for (const panel of [
			'common.files',
			'app.paneOutline',
			'app.paneEditor'
		] as const) {
			await press(t(panel));
			await expect
				.element(
					page.getByRole('button', {
						name: t('app.closePane', { name: t(panel) })
					})
				)
				.toBeVisible();
			await fits(panel);
		}
		await press(t('app.paneEditor'));
		const find = () =>
			document.querySelector<HTMLInputElement>('.au-status-find input')!;
		await userEvent.fill(find(), 'r');
		await expect
			.element(page.getByRole('button', { name: t('find.hideResults') }))
			.toBeVisible();
		await fits('a search typed, its matches listed');
	});

	it('on a touch screen, a filter’s list of values doesn’t scroll sideways', async () => {
		await touchScreen();
		await openFolderApp();
		await page.viewport(390, 844);
		// Few values that repeat show as chips, which can be colored too.
		pasteText(
			JSON.stringify(
				Array.from({ length: 12 }, (_, i) => ({
					customer: `Customer ${i}`,
					status: ['paid', 'open'][i % 2]
				}))
			)
		);
		await expect.element(page.getByText('Customer 3')).toBeVisible();
		for (const column of ['Customer', 'Status']) {
			await page
				.getByRole('button', { name: t('filter.title', { column }) })
				.click();
			const list = () => document.querySelector('.au-filter ul');
			await expect.poll(list).toBeTruthy();
			expect(list()!.querySelector('.rename'), column).toBeTruthy();
			expect(list()!.scrollWidth, column).toBeLessThanOrEqual(
				list()!.clientWidth
			);
			await userEvent.keyboard('{Escape}');
			await expect.poll(list).toBeNull();
		}
	});

	it('on a phone, two tokens compared show both sides whole, their dates on two lines', async () => {
		await touchScreen();
		await openFolderApp();
		await page.viewport(390, 844);
		const claims = (aud: string, exp: number) => ({
			sub: 'ann.novakova@example.com',
			aud,
			exp,
			roles: ['warehouse-manager', 'stock-auditor']
		});
		pasteText(madeUpToken(claims('orders', 1798107200)));
		await expect.element(page.getByText('orders')).toBeVisible();
		pasteText(madeUpToken(claims('stock', 1798020800)));
		await page
			.getByRole('button', { name: t('folders.compare'), exact: true })
			.click();
		const table = () =>
			document.querySelector<HTMLElement>('section:not(.files-pane) .au-table');
		await expect.poll(() => table()?.querySelector('.au-date')).toBeTruthy();
		const box = table()!.closest('.au-table-box')!;
		await expect
			.poll(() => box.scrollWidth - box.clientWidth)
			.toBeLessThanOrEqual(0);
		// A key under its group steps in little: the room is the values'.
		const nested = [...table()!.querySelectorAll('tr.au-row > td')].find(
			(td) => td.textContent?.trim() === 'aud'
		)!;
		expect(parseFloat(getComputedStyle(nested).paddingLeft)).toBe(42);
		// Nothing a cell holds is cut: each value ends within it.
		for (const cell of table()!.querySelectorAll('tr.au-row > td')) {
			const end = cell.getBoundingClientRect().right;
			for (const value of cell.querySelectorAll('.au-date, .au-chip'))
				expect(
					value.getBoundingClientRect().right,
					value.textContent
				).toBeLessThanOrEqual(end);
		}
	});

	it('on a phone, the menu a long press opens says what a column or a field means, in full', async () => {
		await touchScreen();
		const meaning =
			'When the order was placed, in the time of the warehouse that took it in, not in the customer’s.';
		await rememberFolder({
			'orders.json':
				'[{"placed":"2026-01-01","city":"Brno"},{"placed":"2026-01-02","city":"Praha"}]',
			'orders.aui.json': JSON.stringify({ placed: { description: meaning } })
		});
		await openApp({ folder: 'page-spec' }, NOTHING_KEPT);
		await page.viewport(390, 844);
		/** Opens the menu a finger held on `el` does, and gives what it says the thing means. */
		async function held(el: Element) {
			await userEvent.keyboard('{Escape}');
			await expect.poll(() => document.querySelector('.au-menu')).toBeNull();
			const { left, top } = el.getBoundingClientRect();
			el.dispatchEvent(
				new MouseEvent('contextmenu', {
					bubbles: true,
					cancelable: true,
					clientX: left + 4,
					clientY: top + 4
				})
			);
			await expect.poll(() => document.querySelector('.au-menu')).toBeTruthy();
			return document.querySelector<HTMLElement>('.au-menu .about');
		}
		const heading = (name: string) =>
			[...document.querySelectorAll('.au-th')].find(
				(th) => th.textContent?.trim() === name
			)!;
		await page.getByRole('link', { name: 'orders.json' }).click();
		await expect.element(page.getByText('Brno')).toBeVisible();
		const about = await held(heading('Placed'));
		expect(about?.textContent).toBe(meaning);
		// In full, wrapped, within the screen.
		expect(about!.getBoundingClientRect().height).toBeGreaterThan(30);
		expect(about!.scrollWidth).toBeLessThanOrEqual(about!.clientWidth);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
		// A column the data says nothing of: its menu as it was.
		expect(await held(heading('City'))).toBeNull();
		await userEvent.keyboard('{Escape}');

		// A token's claims: its schema says what each means.
		pasteText(madeUpToken({ sub: 'ann', exp: 1798107200 }));
		await expect.element(page.getByText('ann', { exact: true })).toBeVisible();
		const claim = () =>
			[...document.querySelectorAll('.au-field > dt')].find(
				(dt) => dt.getAttribute('data-key') === 'exp'
			)!;
		await expect.poll(claim).toBeTruthy();
		const claimed = (await held(claim()))!;
		expect(claimed.textContent).toContain('token');
		// Under the name, which it doesn't squeeze.
		const name = document.querySelector('.au-menu .title-text')!;
		expect(claimed.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			name.getBoundingClientRect().bottom
		);
		expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
	});

	it('on a phone, the editor of a folder’s file keeps its buttons on the screen, its tabs scrolling', async () => {
		await touchScreen();
		await rememberFolder({ 'orders.json': '[{"city":"Brno"}]' });
		await openApp({ folder: 'page-spec' }, NOTHING_KEPT);
		await page.viewport(390, 844);
		await page.getByRole('link', { name: 'orders.json' }).click();
		const editor = t('app.paneEditor');
		await page.getByRole('button', { name: editor, exact: true }).click();
		const close = page.getByRole('button', {
			name: t('app.closePane', { name: editor })
		});
		await expect.element(close).toBeVisible();
		await expect
			.poll(() => close.element().getBoundingClientRect().right)
			.toBeLessThanOrEqual(390);
		expect(pastScreenEdges()).toEqual([]);
		const list = document.querySelector('.editor-tabs [role=tablist]')!;
		const tab = () => list.querySelector('[aria-selected=true]')!;
		/** Tells whether the open tab shows whole. */
		const inView = () => {
			const [t, l] = [tab(), list].map((e) => e.getBoundingClientRect());
			return t.left >= l.left - 1 && t.right <= l.right + 1;
		};
		// The last one, reached by scrolling.
		await page.viewport(360, 844);
		await page.getByRole('tab', { name: t('common.schema') }).click();
		await expect.poll(inView).toBe(true);
		expect(list.scrollLeft).toBeGreaterThan(0);
		// By a finger too, not only by the page.
		expect(getComputedStyle(list).overflowX).toBe('auto');
		for (const button of document.querySelectorAll(
			'.editor-tabs .actions button'
		))
			expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(360);
		// Opened with room, it stays in view as the screen narrows.
		await page.viewport(740, 844);
		await expect.poll(() => list.scrollLeft).toBe(0);
		await page.viewport(360, 844);
		await expect.poll(inView).toBe(true);
	});

	describe('Paste on Home', () => {
		/** Opens Home, with a clipboard that answers as `read` does. */
		async function openWith(read: () => Promise<string>) {
			const clipboard = vi
				.spyOn(navigator.clipboard, 'readText')
				.mockImplementation(read);
			onTestFinished(() => clipboard.mockRestore());
			await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
			await page.getByRole('link', { name: t('app.paste') }).click();
			return clipboard;
		}
		const refused = () =>
			Promise.reject(
				new DOMException('Read permission denied.', 'NotAllowedError')
			);
		const field = () => page.getByRole('textbox', { name: t('app.pasteHere') });
		/** Pastes into the dialog's field, as a long press there does. */
		async function pasteInField(text: string) {
			await expect.element(field()).toHaveFocus();
			const data = new DataTransfer();
			data.setData('text/plain', text);
			field()
				.element()
				.dispatchEvent(
					new ClipboardEvent('paste', {
						clipboardData: data,
						bubbles: true,
						cancelable: true
					})
				);
		}

		it('opens the text on the clipboard', async () => {
			await openWith(async () => '[{"city":"Ostrava"}]');
			await expect.element(page.getByText('Ostrava')).toBeVisible();
			expect(document.querySelector('dialog')).toBeNull();
		});

		it('reads again once allowed, where the browser’s question took the focus', async () => {
			const allowed = vi
				.spyOn(navigator.permissions, 'query')
				.mockResolvedValue({ state: 'granted' } as PermissionStatus);
			const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			onTestFinished(() => {
				allowed.mockRestore();
				focused.mockRestore();
			});
			// As Chrome on Android: the read is refused until the page has its focus back.
			const clipboard = await openWith(() =>
				document.hasFocus()
					? Promise.resolve('[{"city":"Ostrava"}]')
					: refused()
			);
			await expect.poll(() => clipboard.mock.calls.length).toBe(1);
			focused.mockReturnValue(true);
			dispatchEvent(new FocusEvent('focus'));
			await expect.element(page.getByText('Ostrava')).toBeVisible();
			expect(document.querySelector('dialog')).toBeNull();
		});

		it('shows a field where the browser refuses, and opens what is pasted there once', async () => {
			await openWith(refused);
			const opened = vi.spyOn(OpenDocument.prototype, 'openText');
			onTestFinished(() => opened.mockRestore());
			await pasteInField('[{"city":"Ostrava"}]');
			await expect.element(page.getByText('Ostrava')).toBeVisible();
			await expect.element(field()).not.toBeInTheDocument();
			expect(opened).toHaveBeenCalledOnce();
		});

		it('opens nothing where the field is cancelled', async () => {
			await openWith(refused);
			await page.getByRole('button', { name: t('common.cancel') }).click();
			await expect.element(field()).not.toBeInTheDocument();
			await expect
				.element(page.getByRole('link', { name: t('app.paste') }))
				.toBeVisible();
			expect(page.getByText(t('app.pasteEmpty')).query()).toBeNull();
		});

		it('says so where the clipboard holds no text', async () => {
			await openWith(async () => '');
			await expect.element(page.getByText(t('app.pasteEmpty'))).toBeVisible();
		});

		it.each(['the clipboard', 'the field'])(
			'keeps nothing of a token from %s',
			async (from) => {
				const token = madeUpToken({ sub: 'ann-example' });
				await openWith(
					from === 'the field' ? refused : () => Promise.resolve(token)
				);
				if (from === 'the field') await pasteInField(token);
				await expect.element(page.getByText('ann-example')).toBeVisible();
				await expect.poll(() => localStorage.getItem(KEPT_TEXT)).toBeNull();
				expect(
					JSON.stringify({ ...localStorage, ...sessionStorage })
				).not.toContain(token.split('.')[1]);
			}
		);
	});

	it('on a touch screen, the home page names no dropping and no Ctrl+V', async () => {
		await touchScreen();
		await openFolderApp();
		await expect
			.element(page.getByText(t('app.homeTipDrop')))
			.not.toBeVisible();
		await expect
			.element(page.getByText(t('app.homeTipPaste')))
			.not.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: t('app.paste') }))
			.toBeVisible();
	});

	it('offers no picking on the home page; a tile is forgotten from its menu and stays on disk', async () => {
		await rememberFolder({ 'one.json': '[1]' });
		await openFolderApp();
		await expect
			.element(page.getByRole('link', { name: 'page-spec' }))
			.toBeInTheDocument();
		expect(
			page.getByRole('button', { name: t('table.selectItems') }).query()
		).toBeNull();
		await forgetTile('page-spec');
		await expect
			.element(page.getByRole('link', { name: 'page-spec' }))
			.not.toBeInTheDocument();
		expect(await listEntries()).toEqual([]);
	});

	it('forgetting the folder of the open file closes it, so it doesn’t come back on the next visit', async () => {
		await rememberFolder({
			'cities.json': '[{"city":"Brno"}]',
			'cities.aui.json': '{"city": {"label": "Town"}}',
			'cities.css': '.town {}'
		});
		await openApp({ folder: 'page-spec', file: 'cities.json' });
		await expect.element(page.getByText('Brno')).toBeVisible();
		await page.getByRole('button', { name: t('app.home') }).click();
		await forgetTile('page-spec');
		await expect.poll(() => page.getByText('Brno').query()).toBeNull();
		// Nothing of it is in page storage: its text, options and CSS.
		await expect.poll(keptOfFile).toEqual([]);
	});

	it('checks a JSON file against the schema beside it', async () => {
		await rememberFolder({
			'cities.json': '[{"city":"Brno"},{"city":7}]',
			'cities.schema.json':
				'{"items":{"properties":{"city":{"type":"string"}}}}'
		});
		await openApp({ folder: 'page-spec', file: 'cities.json' });
		await expect.element(page.getByText('Brno')).toBeVisible();
		await expect
			.poll(() => document.querySelector('.au-invalid')?.textContent)
			.toContain('7');
		expect(document.querySelector('.au-schema-unchecked')).toBeNull();
	});

	it('checks a CSV against the schema its folder’s aui.json names, and follows that file', async () => {
		const naming = (schema: string) =>
			JSON.stringify({
				$: { files: [{ $: { match: 'cities-*.csv', schema } }] }
			});
		await rememberFolder({
			'cities-06.csv': 'city,people\nBrno,400\nOslo,-7\n',
			'aui.json': naming('towns.schema.json'),
			'towns.schema.json': '{"items":{"properties":{"people":{"minimum":0}}}}'
		});
		await openApp({ folder: 'page-spec', file: 'cities-06.csv' });
		const flagged = () => document.querySelector('.au-invalid')?.textContent;
		await expect.poll(flagged).toContain('7');
		expect(document.querySelector('.au-schema-left')).toBeNull();

		const root = await navigator.storage.getDirectory();
		const dir = await root.getDirectoryHandle('page-spec');
		await writeFiles(dir, { 'aui.json': naming('gone.json') });
		dispatchEvent(new Event('focus'));
		await expect
			.poll(() => document.querySelector('.au-schema-left')?.textContent)
			.toContain(t('schemaNote.unread', { schema: 'gone.json' }));
		expect(flagged()).toBeUndefined();
	});

	/** Lists the page storage keys that hold anything of cities.json: its text, options or CSS. */
	const keptOfFile = () =>
		Object.keys(localStorage).filter((k) =>
			/Brno|Town|\.town/.test(localStorage.getItem(k) ?? '')
		);

	it('keeps nothing of a remembered file open, so a refresh on Home shows none of it', async () => {
		await rememberFolder({
			'cities.json': '[{"city":"Brno"}]',
			'cities.aui.json': '{"city": {"label": "Town"}}',
			'cities.css': '.town {}'
		});
		await openApp({ folder: 'page-spec', file: 'cities.json' });
		await expect.element(page.getByText('Town')).toBeVisible();
		await expect
			.poll(() => localStorage.getItem('arbitrary-ui:current'))
			.toBeTruthy();
		expect(keptOfFile()).toEqual([]);
		// A refresh on Home, which reopens nothing: the file isn't shown from a copy either.
		const kept = { ...localStorage };
		cleanup();
		sessionStorage.setItem('arbitrary-ui:tab-shows', 'home');
		await openApp({ layout: 'side', panes: 'files,preview' }, kept);
		await expect
			.element(page.getByRole('link', { name: 'page-spec' }))
			.toBeVisible();
		expect(page.getByText('Brno').query()).toBeNull();
	});

	it('drops the text older versions kept, which may be a remembered file’s', async () => {
		await openApp(
			{ layout: 'side', panes: 'files,preview' },
			{
				'arbitrary-ui:text': '# Cited sources',
				'arbitrary-ui:edited-from': 'report.md'
			}
		);
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
		expect(page.getByText('Cited sources').query()).toBeNull();
		expect(localStorage.getItem('arbitrary-ui:text')).toBeNull();
		expect(localStorage.getItem('arbitrary-ui:edited-from')).toBeNull();
	});

	it('keeps nothing of a token, nor what was kept before it', async () => {
		const token = madeUpToken({ sub: 'ann-example' });
		await openApp(
			{ layout: 'side', panes: 'files,preview' },
			{ [KEPT_TEXT]: JSON.stringify({ text: '# Plan' }) }
		);
		openFiles({ 'access.jwt': token });
		await expect.element(page.getByText('ann-example')).toBeVisible();
		await expect.poll(() => localStorage.getItem(KEPT_TEXT)).toBeNull();
		expect(JSON.stringify({ ...localStorage })).not.toContain(
			token.split('.')[1]
		);
	});

	it('keeps nothing of tokens compared', async () => {
		const [works, fails] = ['works', 'fails'].map((sub) =>
			madeUpToken({ sub })
		);
		await openApp({ layout: 'side', panes: 'files,preview' });
		openFiles({ 'works.jwt': works, 'fails.jwt': fails });
		await expect.element(page.getByText('works').first()).toBeVisible();
		// Longer than the pause after which what the reader wrote is kept.
		await new Promise((r) => setTimeout(r, 400));
		const kept = JSON.stringify({ ...localStorage });
		for (const token of [works, fails])
			expect(kept).not.toContain(token.split('.')[1]);
		expect(localStorage.getItem(KEPT_WRITTEN)).toBeNull();
	});

	it('drops tokens compared that an older version kept', async () => {
		await openApp(
			{ layout: 'side', panes: 'files,preview' },
			{
				[KEPT_TEXT]: JSON.stringify({
					text: JSON.stringify({ fails: madeUpToken(), works: madeUpToken() })
				}),
				[KEPT_WRITTEN]: JSON.stringify({
					written: { aui: '{"$":{"view":"diff"}}' },
					auiAround: { compared: [{ key: 'fails' }, { key: 'works' }] }
				})
			}
		);
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
		expect(localStorage.getItem(KEPT_TEXT)).not.toContain('eyJ');
	});

	it('keeps a login response typed over files compared', async () => {
		const typed = JSON.stringify({ access_token: madeUpToken(), note: 'mine' });
		await openApp(
			{ layout: 'side', panes: 'files,preview' },
			{
				[KEPT_TEXT]: JSON.stringify({ text: typed }),
				[KEPT_WRITTEN]: JSON.stringify({
					written: {},
					auiAround: { compared: [{ key: 'x' }, { key: 'y' }] }
				})
			}
		);
		await expect.element(page.getByText('mine')).toBeVisible();
	});

	it('drops a token an older version kept', async () => {
		await openApp(
			{ layout: 'side', panes: 'files,preview' },
			{ [KEPT_TEXT]: JSON.stringify({ text: madeUpToken() }) }
		);
		await expect.element(page.getByText(t('app.homeTipDrop'))).toBeVisible();
		expect(localStorage.getItem(KEPT_TEXT)).not.toContain('eyJ');
	});

	it('keeps a file opened once with its name, so the next visit reads it as that file', async () => {
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		openFiles({ 'notes.md': '# Plan\n\n- one\n' });
		await expect
			.element(page.getByRole('heading', { name: 'Plan' }))
			.toBeVisible();
		await expect
			.poll(() => localStorage.getItem(KEPT_TEXT))
			.toBe('{"text":"# Plan\\n\\n- one\\n","name":"notes.md"}');
		const kept = { ...localStorage };
		cleanup();
		await openApp({ layout: 'side', panes: 'files,preview' }, kept);
		await expect
			.element(page.getByRole('heading', { name: 'Plan' }))
			.toBeVisible();
	});

	it('the examples open from the home page as a folder too, the first opening beside them when nothing is open', async () => {
		await openFolderApp();
		await page.getByRole('link', { name: t('folders.examples') }).click();
		await expect
			.poll(() => trailNames().slice(0, 2))
			.toEqual([t('app.home'), t('folders.examples')]);
		await expect
			.element(page.getByRole('heading', { name: 'Welcome to Arbitrary UI' }))
			.toBeVisible();
	});
});

describe('docking a pane from the keyboard', () => {
	const param = (p: string) => new URLSearchParams(location.search).get(p);
	const onSplitter = () => document.activeElement?.getAttribute('role');

	it('moves the pane last worked in to the side its arrow points, the splitter keeping the keys', async () => {
		// A view transition in the test's frame closes vitest's connection to the browser; the app
		// itself glides fine. Asking for less motion docks without one.
		const media = window.matchMedia.bind(window);
		const spy = vi
			.spyOn(window, 'matchMedia')
			.mockImplementation((q) =>
				q.includes('prefers-reduced-motion')
					? ({ matches: true } as MediaQueryList)
					: media(q)
			);
		onTestFinished(() => spy.mockRestore());
		await openApp({
			example: 'orders',
			layout: 'stacked',
			panes: 'preview,editor'
		});
		await userEvent.keyboard('{Alt>}r{/Alt}');
		await expect.poll(onSplitter).toBe('separator');
		// The editor, under the preview, goes to the left of it.
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => param('panes')).toBe('editor,preview');
		expect(param('layout')).toBe('side');
		await expect.poll(onSplitter).toBe('separator');
		// Still the one moved: Down takes it under the preview again.
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(() => param('layout')).toBe('stacked');
		expect(param('panes')).toBe('preview,editor');
	});
});

describe('values changed in the preview', () => {
	const STOCK = 'sku,price\nA-1,10.50\nB-2,20.00\n';
	const held = async (name: string) => {
		const dir = await (
			await navigator.storage.getDirectory()
		).getDirectoryHandle('page-spec');
		return (await (await dir.getFileHandle(name)).getFile()).text();
	};
	const onDisk = () => held('stock.csv');
	const price = (row: number) =>
		document.querySelectorAll<HTMLElement>(
			'.au-table tbody td[data-key="price"]'
		)[row];

	/** Has the browser refuse to save stock.csv, as Chrome does in a hidden home folder; finds the message about it. */
	function refuseSaving() {
		const refused = vi
			.spyOn(FileSystemFileHandle.prototype, 'createWritable')
			.mockRejectedValue(new DOMException('no', 'SecurityError'));
		onTestFinished(() => refused.mockRestore());
		// One stays for a while after the test that made it.
		for (const old of document.querySelectorAll('.au-toast')) old.remove();
		return page.getByText(t('files.editBlocked', { name: 'stock.csv' }));
	}

	/** Opens stock.csv from its folder, its table shown; gives the field a price opens as. */
	async function openStock() {
		await rememberFolder({ 'stock.csv': STOCK });
		await openApp({ folder: 'page-spec' }, NOTHING_KEPT);
		await page.getByRole('link', { name: 'stock.csv' }).click();
		await expect.element(page.getByText('B-2')).toBeVisible();
		return page.getByRole('textbox', {
			name: t('table.editCell', { column: 'Price' })
		});
	}

	/** Answers the question about stock.csv's unsaved changes with the button `name`. */
	const answer = (name: string) =>
		page
			.getByRole('dialog', {
				name: t('app.saveFirstTitle', { file: 'stock.csv' })
			})
			.getByRole('button', { name, exact: true })
			.click();

	/** Turns Edit on and writes `value` over the first price, in the field openStock gives. */
	async function changeFirst(
		field: Awaited<ReturnType<typeof openStock>>,
		value: string
	) {
		await page
			.getByRole('button', { name: t('document.edit'), exact: true })
			.click();
		price(0).click();
		await userEvent.fill(field, value);
		await userEvent.keyboard('{Enter}');
	}

	/** Answers the question with Save: the first price is in the file, and the city that was to open shows. */
	async function savesFirst() {
		await answer(t('common.save'));
		await expect.element(page.getByText('Brno')).toBeVisible();
		expect(await onDisk()).toBe(STOCK.replace('10.50', '11.25'));
	}

	it('change the text, unsaved until Save writes the file; Ctrl+Z takes the last one back', async () => {
		const field = await openStock();
		await changeFirst(field, '11.255');
		await expect
			.element(
				page.getByRole('button', { name: t('common.save'), exact: true })
			)
			.toBeEnabled();
		expect(await onDisk()).toBe(STOCK);
		// The next change goes by the text as changed, one character longer: read at once, or it
		// would be refused as typed over.
		await userEvent.keyboard('{Enter}');
		await userEvent.fill(field, '21.00');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => price(1)?.textContent?.trim()).toBe('21.00');
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => price(1)?.textContent?.trim()).toBe('20.00');
		await userEvent.keyboard('{Control>}s{/Control}');
		await expect.poll(onDisk).toBe(STOCK.replace('10.50', '11.255'));
	});

	it('are saved before files compared from Files are read', async () => {
		await rememberFolder({
			'stock.csv': STOCK,
			'then.csv': STOCK.replace('10.50', '9.00')
		});
		await openApp(
			{ folder: 'page-spec', layout: 'side', panes: 'files,preview' },
			NOTHING_KEPT
		);
		await page.getByRole('link', { name: 'stock.csv' }).click();
		await expect.element(page.getByText('B-2').first()).toBeVisible();
		await changeFirst(
			page.getByRole('textbox', {
				name: t('table.editCell', { column: 'Price' })
			}),
			'11.25'
		);
		const files = document.querySelector('.files-pane')!;
		await fromMore(t('table.selectItems'), files);
		await userEvent.keyboard('{ArrowDown} {Shift>}{ArrowDown}{/Shift}');
		await page
			.getByRole('button', { name: t('folders.compare'), exact: true })
			.click();
		await answer(t('common.save'));
		await expect.poll(onDisk).toBe(STOCK.replace('10.50', '11.25'));
		const shown = () =>
			document.querySelector('section:not(.files-pane) .au-table')?.textContent;
		await expect.poll(shown).toContain('9.00');
		expect(shown()).toContain('11.25');
	});

	it('are asked about before a pasted text takes the file’s place', async () => {
		await changeFirst(await openStock(), '11.25');
		await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
		pasteText('[{"city":"Brno"}]');
		await answer(t('common.cancel'));
		await expect.element(page.getByText('B-2')).toBeVisible();
		expect(await onDisk()).toBe(STOCK);
		pasteText('[{"city":"Brno"}]');
		await savesFirst();
	});

	it('are asked about before Forget, Start over, and by the browser before a reload', async () => {
		await changeFirst(await openStock(), '11.25');
		await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
		const leaving = new Event('beforeunload', { cancelable: true });
		dispatchEvent(leaving);
		expect(leaving.defaultPrevented).toBe(true);

		await page.getByRole('button', { name: t('common.settings') }).click();
		const startOver = { name: t('settings.startOver'), exact: true };
		await page.getByRole('button', startOver).click();
		await page
			.getByRole('dialog', startOver)
			.getByRole('button', startOver)
			.click();
		await answer(t('common.cancel'));
		// Nothing is forgotten yet.
		expect((await listEntries()).map((e) => e.name)).toEqual(['page-spec']);

		await page.getByRole('button', { name: t('common.settings') }).click();
		await forgetTile('page-spec');
		await answer(t('common.cancel'));
		expect(await listEntries()).toHaveLength(1);
		await expect.element(page.getByText('B-2')).toBeVisible();
		await forgetTile('page-spec');
		await answer(t('common.save'));
		await expect.poll(listEntries).toEqual([]);
		expect(await onDisk()).toBe(STOCK.replace('10.50', '11.25'));
		await expect.poll(() => page.getByText('B-2').query()).toBeNull();
	});

	describe('typed in a field still open', () => {
		/** Tells whether the browser would ask before the tab closes or reloads. */
		const asksToClose = () => {
			const leaving = new Event('beforeunload', { cancelable: true });
			dispatchEvent(leaving);
			return leaving.defaultPrevented;
		};
		const editOn = () =>
			page
				.getByRole('button', { name: t('document.edit'), exact: true })
				.click();

		/** Opens the file `name` holding `text`, Edit on already. */
		async function openEditing(name: string, text: string, width?: number) {
			await rememberFolder({ [name]: text });
			await openApp(
				{ folder: 'page-spec', file: name },
				{ ...NOTHING_KEPT, [EDITING_KEY]: 'on' },
				width
			);
		}

		/** Opens the field of the first price, with `typed` in it. */
		async function typeFirst(typed: string) {
			const field = await openStock();
			await editOn();
			price(0).click();
			await userEvent.fill(field, typed);
			return field;
		}

		it('have the browser ask before the tab closes, once something is changed there', async () => {
			const field = await typeFirst('10.50');
			expect(asksToClose()).toBe(false);
			await userEvent.fill(field, '11.25');
			expect(asksToClose()).toBe(true);
			await userEvent.keyboard('{Escape}');
			expect(asksToClose()).toBe(false);
		});

		it.each([
			[
				'a column’s new name',
				t('table.renameColumn'),
				t('table.renameColumnField', { column: 'Price' })
			],
			[
				'a new column’s name',
				t('table.addColumnAfter'),
				t('table.addColumnAfterField', { column: 'Price' })
			]
		])('have the browser ask: %s', async (_, command, label) => {
			await openStock();
			await editOn();
			await rightClick(price(0));
			await page.getByRole('menuitemradio', { name: command }).click();
			const field = page.getByRole('textbox', { name: label });
			await expect.element(field).toHaveFocus();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('Cost');
			expect(asksToClose()).toBe(true);
		});

		it('have the browser ask: a new item’s first value', async () => {
			await openStock();
			await editOn();
			await page.getByRole('button', { name: t('table.addItem') }).click();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('C-3');
			expect(asksToClose()).toBe(true);
		});

		it.each([
			['a paragraph', 'Some words.'],
			['a heading', 'Trip'],
			['a list', 'Milk'],
			['front matter', 'Oslo']
		])('have the browser ask: %s', async (_, text) => {
			await openEditing(
				'notes.md',
				'---\ncity: Oslo\n---\n\n# Trip\n\nSome words.\n\n- Milk\n- Bread\n'
			);
			const shown = page
				.elementLocator(document.body)
				.getByText(text, { exact: true });
			await shown.first().click();
			await expect
				.poll(() => document.activeElement?.closest('.au-prose-field'))
				.toBeTruthy();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('x');
			expect(asksToClose()).toBe(true);
		});

		it('have the browser ask: a value outside a table', async () => {
			await openEditing('trip.json', '{"city":"Oslo","days":3}');
			await page.getByText('Oslo', { exact: true }).click();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('Brno');
			expect(asksToClose()).toBe(true);
		});

		it('is written and asked about before a pasted text takes the file’s place', async () => {
			await typeFirst('11.25');
			pasteText('[{"city":"Brno"}]');
			await answer(t('common.cancel'));
			await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
			expect(await onDisk()).toBe(STOCK);
			pasteText('[{"city":"Brno"}]');
			await savesFirst();
		});

		it('is asked about before files picked open', async () => {
			await typeFirst('11.25');
			openFiles({ 'other.csv': 'city\nBrno\nOslo\n' });
			await savesFirst();
		});

		it('is a side of the comparison Compare with… makes', async () => {
			const field = await openStock();
			await editOn();
			await page
				.getByRole('button', { name: t('app.compareWith'), exact: true })
				.click();
			price(0).click();
			await userEvent.fill(field, '11.25');
			pasteText(STOCK.replace('20.00', '9.00'));
			await answer(t('common.save'));
			const shown = () => document.querySelector('.au-table')?.textContent;
			await expect.poll(shown).toContain('9.00');
			expect(shown()).toContain('11.25');
		});

		describe('is saved by Ctrl+S', () => {
			const save = () => userEvent.keyboard('{Control>}s{/Control}');
			const inField = () =>
				!!document.activeElement?.closest('.au-prose-field');
			/** Opens notes.md holding `text`, the field of the element that reads `click` open. */
			async function typeIn(text: string, click: string) {
				await openEditing('notes.md', text);
				await page.getByText(click, { exact: true }).click();
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard('{Control>}{End}{/Control}');
			}
			const notes = () => held('notes.md');

			it('from a cell, which closes, the keyboard on it; the browser’s own Save stays shut', async () => {
				const field = await typeFirst('11.25');
				const kept = vi.fn((e: KeyboardEvent) => e.defaultPrevented);
				addEventListener('keydown', kept);
				onTestFinished(() => removeEventListener('keydown', kept));
				await save();
				await expect.poll(onDisk).toBe(STOCK.replace('10.50', '11.25'));
				expect(field.query()).toBeNull();
				expect(kept.mock.results.at(-1)?.value).toBe(true);
				expect(asksToClose()).toBe(false);
				await userEvent.keyboard('{ArrowDown}{Enter}');
				await expect.element(field).toHaveValue('20.00');
			});

			it.each([
				['a paragraph', 'Some words.\n\nMore.\n', 'Some words.', '', ''],
				['a list', '- Milk\n- Bread\n', 'Bread', '', ''],
				[
					'a list, with Windows line ends',
					'- Milk\r\n- Bread\r\n',
					'Bread',
					'',
					''
				]
			])('from %s, typed on after it', async (_, text, click) => {
				await typeIn(text, click);
				await userEvent.keyboard(' One');
				await save();
				await expect.poll(notes).toBe(text.replace(click, `${click} One`));
				expect(asksToClose()).toBe(false);
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard(' two');
				await save();
				await expect.poll(notes).toBe(text.replace(click, `${click} One two`));
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard('{Backspace}{Escape}');
				await save();
				await expect.poll(notes).toBe(text.replace(click, `${click} One tw`));
			});

			it('from text that became two paragraphs, typed on in the second', async () => {
				await typeIn('Some words.\n\nMore.\n', 'Some words.');
				await userEvent.keyboard('{Enter}{Enter}Next');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext\n\nMore.\n');
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard(' one');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext one\n\nMore.\n');
			});

			it('from a new element, typed on after it', async () => {
				await openEditing('notes.md', 'Some words.\n');
				await expect.element(page.getByText('Some words.')).toBeVisible();
				document
					.querySelectorAll<HTMLElement>('.au-prose-insert button')[1]
					.click();
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard('Next');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext\n');
				await userEvent.keyboard(' one');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext one\n');
			});

			it('from front matter, typed on after it', async () => {
				await typeIn('---\ncity: Oslo\n---\n\nSome words.\n', 'Oslo');
				await userEvent.keyboard('{End} N');
				await save();
				await expect.poll(notes).toContain('city: Oslo N\n---');
				await userEvent.keyboard('O');
				await save();
				await expect.poll(notes).toContain('city: Oslo NO\n---');
				await expect
					.poll(() => page.getByText(t('value.markdownEditChanged')).query())
					.toBeNull();
			});

			it('not where the file can’t take it: the field stays, saying why, and nothing is saved', async () => {
				await typeIn('Some words.\n\nMore.\n', 'Some words.');
				await userEvent.keyboard('{Enter}```{Enter}');
				await save();
				await expect
					.element(page.getByText(t('value.markdownEditFence')))
					.toBeVisible();
				expect(await notes()).toBe('Some words.\n\nMore.\n');
				expect(asksToClose()).toBe(true);
			});
		});

		it('is asked about before Back shows another file', async () => {
			await typeFirst('11.25');
			await writeFile(
				await (
					await navigator.storage.getDirectory()
				).getDirectoryHandle('page-spec'),
				'other.csv',
				'city\nBrno\nOslo\n'
			);
			goBackTo({ folder: 'page-spec', file: 'other.csv' });
			await answer(t('app.saveFirstNot'));
			await expect.element(page.getByText('Brno')).toBeVisible();
			expect(await onDisk()).toBe(STOCK);
		});

		it('is asked about where the file can’t take it, its field staying open', async () => {
			await openEditing('stock.md', 'Some words.\n\nMore.\n');
			await page.getByText('Some words.', { exact: true }).click();
			await expect
				.poll(() => document.activeElement?.closest('.au-prose-field'))
				.toBeTruthy();
			await userEvent.keyboard('{Control>}{Home}{/Control}```{Enter}');
			pasteText('[{"city":"Brno"}]');
			const asks = page.getByRole('dialog', {
				name: t('app.saveFirstTitle', { file: 'stock.md' })
			});
			await asks
				.getByRole('button', { name: t('common.save'), exact: true })
				.click();
			await expect.element(asks).not.toBeInTheDocument();
			expect(page.getByText('Brno').query()).toBeNull();
			expect(asksToClose()).toBe(true);
		});

		it('is written where Back only takes its pane off a phone', async () => {
			await openEditing('stock.csv', STOCK, 390);
			await expect.poll(() => price(0)).toBeTruthy();
			price(0).click();
			await userEvent.keyboard('11.25');
			goBackTo({ folder: 'page-spec' });
			await expect
				.element(page.getByRole('link', { name: 'stock.csv' }))
				.toBeVisible();
			expect(asksToClose()).toBe(true);
			await page.getByRole('link', { name: 'stock.csv' }).click();
			await expect.poll(() => price(0)?.textContent.trim()).toBe('11.25');
		});
	});

	it('stay where a text is pasted on a cell the keyboard is on, with a word on how', async () => {
		await changeFirst(await openStock(), '11.25');
		await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', '1\t2');
		document.activeElement!.dispatchEvent(
			new ClipboardEvent('paste', {
				clipboardData,
				bubbles: true,
				cancelable: true
			})
		);
		await expect
			.element(page.getByText(t('app.pasteWhileEditing')))
			.toBeVisible();
		await expect.element(page.getByText('B-2')).toBeVisible();
	});

	it('leave the page where it is on a phone, as Save comes up', async () => {
		await rememberFolder({ 'stock.csv': STOCK });
		await openApp(
			{ folder: 'page-spec', file: 'stock.csv' },
			{ ...NOTHING_KEPT, [EDITING_KEY]: 'on' },
			390
		);
		await expect.poll(() => price(0)).toBeTruthy();
		const top = () => price(1).getBoundingClientRect().top;
		const was = top();
		price(0).click();
		await userEvent.keyboard('11.25{Enter}');
		await expect
			.element(
				page.getByRole('button', { name: t('common.save'), exact: true })
			)
			.toBeVisible();
		expect(top()).toBe(was);
	});

	it('start only with Edit on, which says so for a file the browser won’t save', async () => {
		const field = await openStock();
		const said = refuseSaving();
		await page.elementLocator(price(0)).dblClick();
		await new Promise((r) => setTimeout(r, 100));
		expect(field.query()).toBeNull();
		expect(said.query()).toBeNull();
		await page
			.getByRole('button', {
				name: t('document.edit'),
				exact: true
			})
			.click();
		await expect.element(said).toBeVisible();
	});

	it('keep to one mode over files, visits and tabs; the pencil dims where nothing can be changed', async () => {
		await openApp({}, NOTHING_KEPT);
		const edit = page.getByRole('button', {
			name: t('document.edit'),
			exact: true
		});
		const tip = () => (edit.element() as HTMLElement).dataset.tooltip;
		const isOn = () => edit.query()?.getAttribute('aria-pressed');
		openFiles({ 'a.json': '[{"x":1}]' });
		await expect.element(edit).toBeVisible();
		await edit.click();
		await expect.poll(isOn).toBe('true');
		openFiles({ 'a.json': '[{"x":1}]', 'b.json': '[{"x":2}]' });
		await expect
			.poll(tip)
			.toBe(t('document.editBlockedOn', { why: 'comparison' }));
		openFiles({ 'c.yaml': 'x: 3\n' });
		await expect.poll(tip).toBe(t('document.editBlockedOn', { why: 'format' }));
		openFiles({ 'd.json': '[{"x":4}]' });
		await expect.poll(tip).toBe(t('document.editTitle'));
		await expect.poll(() => document.querySelector('.au-editing')).toBeTruthy();
		expect(localStorage.getItem(EDITING_KEY)).toBe('on');

		// Another tab turns it off.
		localStorage.setItem(EDITING_KEY, 'off');
		dispatchEvent(new StorageEvent('storage', { key: EDITING_KEY }));
		await expect.poll(isOn).toBe('false');
		await expect.poll(() => document.querySelector('.au-editing')).toBeNull();
	});

	it('go on where the last visit left them, and say at the first change that the browser won’t save', async () => {
		await rememberFolder({ 'stock.csv': STOCK });
		await openApp(
			{ folder: 'page-spec', file: 'stock.csv' },
			{ ...NOTHING_KEPT, [EDITING_KEY]: 'on' }
		);
		const said = refuseSaving();
		await expect.poll(() => price(0)).toBeTruthy();
		price(0).click();
		await expect
			.element(
				page.getByRole('textbox', {
					name: t('table.editCell', { column: 'Price' })
				})
			)
			.toHaveFocus();
		expect(said.query()).toBeNull();
		await userEvent.keyboard('16.50{Enter}');
		await expect.poll(() => price(0)?.textContent?.trim()).toBe('16.50');
		await expect.element(said).toBeVisible();
	});
});

describe('files beside the data that another program writes meanwhile', () => {
	const ORDERS = '[{"id":2,"name":"Bo"},{"id":1,"name":"Ann"}]';
	const folder = async () =>
		(await navigator.storage.getDirectory()).getDirectoryHandle('page-spec');
	const onDisk = async (name: string) =>
		JSON.parse(
			await (
				await (await (await folder()).getFileHandle(name)).getFile()
			).text()
		) as unknown;

	/** Finds the editor of the tab on show. */
	const editor = () => {
		const tab = document.querySelector('[role=tab][aria-selected=true]');
		return EditorView.findFromDOM(
			document
				.getElementById(tab?.getAttribute('aria-controls') ?? '')!
				.querySelector<HTMLElement>('.cm-editor')!
		)!;
	};

	/** Keeps the options' tab as the one the editor shows. */
	const OPTIONS_TAB = { ...NOTHING_KEPT, 'arbitrary-ui:tab': 'aui' };

	/** Opens orders.json among `files`, sorts it by name, has `write` change the folder, and saves the view. */
	async function saveSortOver(
		files: Record<string, string>,
		write: Record<string, string>
	) {
		await rememberFolder({ 'orders.json': ORDERS, ...files });
		await openApp({ folder: 'page-spec', file: 'orders.json' }, NOTHING_KEPT);
		await sortByName();
		const save = page.getByRole('button', {
			name: t('app.saveViewUnsaved'),
			exact: true
		});
		await expect.element(save).toBeVisible();
		await writeFiles(await folder(), write);
		await save.click();
	}

	it('Save view keeps what was written into the aui file since it was read', async () => {
		await saveSortOver(
			{ 'orders.aui.json': '{"id": {"label": "No."}}' },
			{
				'orders.aui.json':
					'{"id": {"label": "No."}, "status": {"label": "State"}}'
			}
		);
		await expect
			.poll(() => onDisk('orders.aui.json'))
			.toEqual({
				id: { label: 'No.' },
				status: { label: 'State' },
				$: { sort: [{ by: 'name', dir: 'asc' }] }
			});
	});

	it('Save view keeps what was written into the folder’s aui.json, and finds its entry where it moved to', async () => {
		const orders = (dir: string) => ({
			$: {
				match: 'orders*',
				sort: [{ by: dir === 'desc' ? 'id' : 'name', dir }]
			}
		});
		const refunds = { $: { match: 'refunds*' }, id: { label: 'Refund' } };
		await saveSortOver(
			{ 'aui.json': JSON.stringify({ $: { files: [orders('desc')] } }) },
			{
				'aui.json': JSON.stringify({ $: { files: [refunds, orders('desc')] } })
			}
		);
		await expect
			.poll(() => onDisk('aui.json'))
			.toEqual({ $: { files: [refunds, orders('asc')] } });
	});

	it('text typed in the options tab isn’t written over what changed on disk: the reader picks which stays', async () => {
		await rememberFolder({
			'orders.json': ORDERS,
			'orders.aui.json': '{}'
		});
		await openApp(
			{ folder: 'page-spec', file: 'orders.json', panes: 'preview,editor' },
			OPTIONS_TAB
		);
		const type = (text: string) =>
			editor().dispatch({
				changes: { from: 0, to: editor().state.doc.length, insert: text }
			});
		await expect.poll(() => editor().state.doc.toString()).toBe('{}');
		const theirs = '{"id": {"label": "Theirs"}}';
		await writeFiles(await folder(), { 'orders.aui.json': theirs });
		type('{"id": {"label": "Mine"}}');
		const said = page.getByText(
			t('app.conflictBeside', { name: 'orders.aui.json' })
		);
		await expect.element(said).toBeVisible();
		expect(await onDisk('orders.aui.json')).toEqual(JSON.parse(theirs));
		await page.getByRole('button', { name: t('app.loadFromDisk') }).click();
		await expect.poll(() => editor().state.doc.toString()).toBe(theirs);
		expect(said.query()).toBeNull();

		await writeFiles(await folder(), { 'orders.aui.json': '{}' });
		type('{"id": {"label": "Mine"}}');
		await page.getByRole('button', { name: t('app.keepMine') }).click();
		await expect
			.poll(() => onDisk('orders.aui.json'))
			.toEqual({ id: { label: 'Mine' } });
		expect(said.query()).toBeNull();
	});

	it('options typed just before another file opens are written', async () => {
		await rememberFolder({
			'orders.json': ORDERS,
			'orders.aui.json': '{}',
			'other.json': '[{"id":9}]'
		});
		await openApp(
			{ folder: 'page-spec', file: 'orders.json', panes: 'preview,editor' },
			OPTIONS_TAB
		);
		await expect.poll(() => editor().state.doc.toString()).toBe('{}');
		editor().dispatch({
			changes: { from: 0, to: 2, insert: '{"id": {"label": "Typed"}}' }
		});
		goBackTo({ folder: 'page-spec', file: 'other.json' });
		await expect.poll(printedName).toBe('other.json');
		await expect
			.poll(() => onDisk('orders.aui.json'))
			.toEqual({ id: { label: 'Typed' } });
	});
});

describe('“Show them” for images from the web', { timeout: 60_000 }, () => {
	const md = (name: string) =>
		`# ${name}\n\n![${name}](https://img.example.invalid/${name}.png)\n`;
	const offer = () => document.querySelector('.au-web-images');
	const loads = () => !!document.querySelector('.au-root img[src^="https:"]');
	/** Waits for the document headed `name`, then tells whether its image asks or loads. */
	async function answered(name: string) {
		await expect
			.poll(() => document.querySelector('.au-root h1')?.textContent)
			.toContain(name);
		await expect.poll(() => !!offer() || loads()).toBe(true);
		return loads() ? 'loads' : 'asks';
	}
	const showThem = () =>
		page
			.getByRole('button', { name: t('webMedia.imagesShow', { count: 1 }) })
			.click();
	it('holds for a folder’s file, also after going back to it, and the next file asks', async () => {
		await rememberFolder({ 'one.md': md('one'), 'two.md': md('two') });
		await openApp({ folder: 'page-spec', file: 'one.md' }, NOTHING_KEPT);
		expect(await answered('one')).toBe('asks');
		await showThem();
		expect(await answered('one')).toBe('loads');
		goBackTo({ folder: 'page-spec', file: 'two.md' });
		expect(await answered('two')).toBe('asks');
		goBackTo({ folder: 'page-spec', file: 'one.md' });
		expect(await answered('one')).toBe('loads');
	});

	it('ends with files picked and with text pasted', async () => {
		await openApp({}, NOTHING_KEPT);
		openFiles({ 'one.md': md('one') });
		expect(await answered('one')).toBe('asks');
		await showThem();
		expect(await answered('one')).toBe('loads');
		openFiles({ 'two.md': md('two') });
		expect(await answered('two')).toBe('asks');
		await showThem();
		expect(await answered('two')).toBe('loads');
		const pasted = (name: string) =>
			JSON.stringify([
				{ name, photo: `https://img.example.invalid/${name}.png` }
			]);
		for (const name of ['three', 'four']) {
			pasteText(pasted(name));
			await expect
				.poll(() => document.querySelector('.au-root')?.textContent)
				.toContain(name);
			await expect.poll(() => !!offer()).toBe(true);
			expect(loads()).toBe(false);
			await showThem();
			// Not the image itself: in a cell, one that fails to load turns back into a link, at once here.
			await expect.poll(() => !!offer()).toBe(false);
		}
	});
});

describe('an export clicked as the text is typed', { timeout: 60_000 }, () => {
	it('goes by the text as it is, not as last read', async () => {
		await openApp({
			example: 'orders',
			layout: 'side',
			panes: 'editor,preview'
		});
		await expect
			.poll(() => shownEditor()?.state.doc.toString() ?? '')
			.toContain('"Ann Berg"');
		shownEditor()!.dispatch({ changes: { from: 0, insert: 'x' } });
		// Before the pause in typing that reads it.
		document.querySelector<HTMLButtonElement>('.export-now')!.click();
		await expect
			.poll(() => document.querySelector('.au-toast')?.textContent)
			.toBe(t('app.exportInvalid', { file: 'orders.json', line: 1 }));
	});
});

describe.each([
	['a phone upright', 432, 842, true],
	['a phone in landscape', 842, 432, true],
	['a computer', 1400, 1000, false]
])('a file opened by its address, on %s', (_, width, height, finger) => {
	/** Opens the app as a link to `file` does, the browser keeping `kept`. */
	async function follow(file: string, kept: Record<string, string> = {}) {
		if (finger) await touchScreen();
		await rememberFolder({
			'sales/orders.json': '[{"city":"Brno"}]',
			'sales/stock.json': '[1]'
		});
		history.replaceState(
			null,
			'',
			`${new URL(testAddress).pathname}?folder=page-spec&file=${file}`
		);
		localStorage.clear();
		for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
		await page.viewport(width, height);
		await render(Page);
	}

	/** Records every message about an empty document, and every name the document goes by, as they show. */
	function watched() {
		const seen = new Set<string>();
		const look = () => {
			const page = document.body.textContent;
			for (const key of [
				'app.empty',
				'app.noDocument',
				'value.markdownEmpty'
			] as const)
				if (page.includes(t(key))) seen.add(key);
			if (printedName() && printedName() !== 'Arbitrary UI')
				seen.add(printedName());
		};
		const observer = new MutationObserver(look);
		observer.observe(document.body, {
			subtree: true,
			childList: true,
			characterData: true
		});
		onTestFinished(() => observer.disconnect());
		return () => [...seen];
	}

	it('shows nothing wrong on the way: no message about it, no other document', async () => {
		const seen = watched();
		// A first visit, which else opens on an example.
		await follow('sales/orders.json');
		await expect.element(page.getByText('Brno')).toBeVisible();
		expect(seen()).toEqual(['orders.json']);
	});

	it('shows what the visit would have where the file isn’t there, what was kept still kept', async () => {
		await follow('sales/gone.json', {
			[KEPT_TEXT]: '{"text":"{\\"city\\":\\"Praha\\"}"}'
		});
		// A wide window opens on Files, as any visit there does.
		if (width < 768)
			await expect.element(page.getByText('Praha')).toBeVisible();
		else
			await expect
				.element(page.getByRole('link', { name: t('app.openFiles') }))
				.toBeVisible();
		expect(localStorage.getItem(KEPT_TEXT)).toContain('Praha');
	});

	it('has Files show its folder once looked at', async () => {
		await follow('sales/orders.json', NOTHING_KEPT);
		await expect.element(page.getByText('Brno')).toBeVisible();
		// Where Files stands beside the file, it is in view already: its table may still be drawing.
		const stock = page.getByRole('link', { name: 'stock.json' });
		if (!document.querySelector('.files-pane'))
			await page
				.getByRole('button', { name: t('common.files'), exact: true })
				.click();
		await expect.element(stock).toBeVisible();
	});
});

describe.each([
	['upright', 432, 842],
	['in landscape', 842, 432]
])('how to install the app, said on Home on a phone %s', (_, width, height) => {
	const tips = [
		'app.homeTipInstall',
		'app.homeTipInstallMenu',
		'app.homeTipInstallShare',
		'app.homeTipInstallDock'
	] as const;

	/** Opens Home, `vendor` standing for who made the browser. */
	async function home(vendor: string, touches = 5) {
		await touchScreen();
		for (const [key, value] of [
			['vendor', vendor],
			['maxTouchPoints', touches]
		] as const) {
			const spy = vi.spyOn(navigator, key, 'get').mockReturnValue(value);
			onTestFinished(() => spy.mockRestore());
		}
		await openApp({}, NOTHING_KEPT);
		await page.viewport(width, height);
		await expect
			.element(page.getByRole('link', { name: t('app.openFiles') }))
			.toBeVisible();
	}

	/** Lists the install tips Home shows. */
	const said = () =>
		tips.filter((key) => page.getByText(t(key), { exact: true }).query());

	it('is nothing until the browser offers it, then its menu', async () => {
		onTestFinished(() => void dispatchEvent(new Event('appinstalled')));
		await home('Google Inc.');
		expect(said()).toEqual([]);
		dispatchEvent(new Event('beforeinstallprompt'));
		await expect.poll(said).toEqual(['app.homeTipInstallMenu']);
	});

	it('is Share on an iPhone, which never offers', async () => {
		await home('Apple Computer, Inc.');
		await expect.poll(said).toEqual(['app.homeTipInstallShare']);
	});
});

describe('how to install the app, said on a computer’s Home', () => {
	it('is the address bar once the browser offers it', async () => {
		onTestFinished(() => void dispatchEvent(new Event('appinstalled')));
		await openApp({}, NOTHING_KEPT);
		dispatchEvent(new Event('beforeinstallprompt'));
		await expect
			.element(page.getByText(t('app.homeTipInstall'), { exact: true }))
			.toBeVisible();
	});
});

describe('the phone turned', () => {
	/** Opens the app on a phone's screen, upright, with a table of orders pasted. */
	async function orders() {
		// A note an earlier test left open says so as its page goes.
		for (const toast of document.querySelectorAll('.au-toast')) toast.remove();
		await touchScreen();
		await openApp({}, NOTHING_KEPT);
		await page.viewport(432, 842);
		pasteText(
			JSON.stringify(
				Array.from({ length: 12 }, (_, i) => ({
					id: i + 1,
					city: ['Brno', 'Praha', 'Zlín'][i % 3]
				}))
			)
		);
		await expect.element(page.getByText('Praha').first()).toBeVisible();
	}

	const turn = async (width = 842, height = 432) => {
		await page.viewport(width, height);
		// The window's resize, and the layout it changes.
		await new Promise((r) => setTimeout(r, 300));
	};

	const popup = () => document.querySelector<HTMLElement>('.popup');

	/** Checks the popup open lies within the screen. */
	function onScreen() {
		const r = popup()!.getBoundingClientRect();
		expect(r.left).toBeGreaterThanOrEqual(0);
		expect(r.top).toBeGreaterThanOrEqual(0);
		expect(r.right).toBeLessThanOrEqual(innerWidth);
		expect(r.bottom).toBeLessThanOrEqual(innerHeight);
	}

	/** Opens the note on the first item's city, and types in it. */
	async function writeNote(text: string) {
		const cell = document.querySelector('td[data-key="city"]')!;
		const { left, top } = cell.getBoundingClientRect();
		cell.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: left + 4,
				clientY: top + 4
			})
		);
		await page
			.getByRole('menuitemradio', { name: t('notes.onThisValue') })
			.click();
		const field = () =>
			page
				.getByRole('textbox', {
					name: t('notes.onValue', { field: 'City', item: '1' }),
					exact: true
				})
				.query() as HTMLTextAreaElement | null;
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field()!, text);
		return field;
	}

	const noted = () => document.querySelector('.au-note-mark');

	it('keeps a note being written and its text, turned and turned back', async () => {
		await orders();
		const field = await writeNote('Call before noon');
		await turn();
		expect(field()?.value).toBe('Call before noon');
		onScreen();
		await turn(432, 842);
		expect(field()?.value).toBe('Call before noon');
		onScreen();
		// Another app for a moment.
		dispatchEvent(new Event('blur'));
		expect(field()?.value).toBe('Call before noon');
		expect(noted()).toBeNull();
	});

	it('keeps what was typed in a note left by a press outside it', async () => {
		await orders();
		const field = await writeNote('Call before noon');
		document.body.dispatchEvent(new PointerEvent('pointerdown'));
		await expect.poll(field).toBeNull();
		await expect.poll(noted).toBeTruthy();
	});

	it('offers to copy a note another document took the page from', async () => {
		await orders();
		const field = await writeNote('Call before noon');
		const copies = watchCopies();
		pasteText('{"other":"document"}');
		await expect.poll(field).toBeNull();
		await expect.element(page.getByText(t('notes.lost'))).toBeVisible();
		await page.getByRole('button', { name: t('table.editLostCopy') }).click();
		await expect.poll(copies.lastText).toBe('Call before noon');
		copies.restore();
	});

	it('keeps a filter’s typed text, and doesn’t apply a half-made one', async () => {
		await orders();
		await page
			.getByRole('button', { name: t('filter.title', { column: 'City' }) })
			.click();
		const cities = new Set(
			[...document.querySelectorAll('td[data-key="city"]')].map(
				(td) => td.textContent
			)
		).size;
		const terms = () =>
			page
				.getByRole('searchbox', {
					name: t('filter.searchValues', { count: cities, n: String(cities) })
				})
				.query() as HTMLInputElement | null;
		await expect.poll(terms).toBeTruthy();
		await userEvent.fill(terms()!, 'bra');
		await turn();
		expect(terms()?.value).toBe('bra');
		onScreen();
		await userEvent.fill(terms()!, '');
		await page.getByRole('checkbox', { name: /Brno/ }).click();
		await turn(432, 842);
		expect(document.querySelector('.au-filter')).toBeTruthy();
		onScreen();
		// Not applied: every item is still there.
		expect(document.querySelectorAll('td[data-key="city"]')).toHaveLength(12);
	});
});

describe.each([
	['upright', 432, 842],
	['in landscape', 842, 432]
])('the app’s search on a phone %s', (_, width, height) => {
	it('keeps its field on the screen while the page scrolls to what it finds', async () => {
		await touchScreen();
		await openApp({}, NOTHING_KEPT);
		await page.viewport(width, height);
		pasteText(
			JSON.stringify(
				Array.from({ length: 25 }, (_, i) => ({
					id: i + 1,
					city: i === 21 ? 'Lisbon' : 'Vienna'
				}))
			)
		);
		await expect.element(page.getByText('Vienna').first()).toBeVisible();
		const field = document.querySelector<HTMLInputElement>(
			'.au-status-find input'
		)!;
		field.focus();
		const shows = await keyboardShows();
		// As a phone shows the field its keyboard is for.
		field.scrollIntoView({ block: 'nearest' });
		expect(shows(field)).toBe(true);
		// Scroll anchoring would move the field off a phone's screen as the list opens. The spec's page is in
		// a frame, whose anchoring can't move the visual viewport, so this holds the rule, not the effect.
		expect(getComputedStyle(document.documentElement).overflowAnchor).toBe(
			'none'
		);
		await userEvent.keyboard('lisbon');
		const box = () =>
			[...document.querySelectorAll('.au-table-box')].find((b) =>
				b.textContent.includes('Lisbon')
			)!;
		// The table has scrolled to the match.
		await expect.poll(() => box().scrollTop).toBeGreaterThan(0);
		await new Promise((r) => setTimeout(r, 500));
		expect(shows(field)).toBe(true);
		const match = [...box().querySelectorAll('td')].find(
			(td) => td.textContent.trim() === 'Lisbon'
		)!;
		expect(shows(match)).toBe(true);
	});
});

describe.each([
	['upright', 432, 842],
	['in landscape', 842, 432]
])('the search line on a phone %s', (_, width, height) => {
	it('fits the screen while it searches, Stop and all', async () => {
		await touchScreen();
		await openApp({}, NOTHING_KEPT);
		await page.viewport(width, height);
		// Values a pattern with a nested repeat takes long to fail on: the search stays under way.
		pasteText(
			JSON.stringify(
				Array.from({ length: 2000 }, (_, id) => ({
					id,
					note: `${'a'.repeat(30)}!`
				}))
			)
		);
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		await page.getByRole('button', { name: t('find.regex') }).click();
		await userEvent.fill(
			document.querySelector<HTMLInputElement>('.au-status-find input')!,
			'(a+)+$'
		);
		await expect.element(page.getByText(t('find.stop'))).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
		for (const button of document.querySelectorAll('.au-status-bar button')) {
			const { left, right } = button.getBoundingClientRect();
			expect(left).toBeGreaterThanOrEqual(0);
			expect(right).toBeLessThanOrEqual(width);
		}
		await page.getByText(t('find.stop')).click();
	});
});
