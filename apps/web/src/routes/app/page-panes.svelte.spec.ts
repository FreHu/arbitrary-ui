import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { EditorView } from '@codemirror/view';
import { openFiles } from './open-files-testing';
import {
	NOTHING_KEPT,
	openApp,
	pasteText,
	shownEditor,
	printedName,
	nameHeading,
	sortByName
} from './page-testing';

/*
 * The app page’s panes: the keyboard in them, one filling the window, and the data editor.
 */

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
	it('opens in the preview, named, saying it is empty, with a way to write in it', async () => {
		await openApp({ panes: 'none,preview' });
		const shown = () =>
			[...document.querySelectorAll('.main > section.pane')]
				.filter((s) => s.checkVisibility())
				.map((s) => s.getAttribute('aria-label'));
		// Files, where the first visit opens, may show beside the document: the document's pane is the point.
		const document_ = () => shown().filter((s) => s !== t('common.files'));
		openFiles({ 'a.json': '{"x":1}' });
		await expect.poll(printedName).toBe('a');
		await expect.poll(document_).toEqual([t('app.preview')]);
		openFiles({ 'empty.csv': '' });
		await expect.poll(printedName).toBe('empty');
		await expect.poll(document_).toEqual([t('app.preview')]);
		const says = page.getByText(t('files.empty'));
		await expect.element(says).toBeVisible();
		await expect
			.element(page.getByRole('banner').getByText('empty.csv'))
			.toBeVisible();
		await page.getByRole('button', { name: t('app.openEditor') }).click();
		await expect.poll(document_).toContain(t('app.editors'));
		await expect
			.poll(() => document.activeElement?.classList.contains('cm-content'))
			.toBe(true);
		await userEvent.keyboard('id,city');
		await userEvent.keyboard('{Enter}1,Brno{Enter}2,Plzen');
		// What is typed shows beside the editor, which stays.
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-table .au-td')].map((c) =>
					c.textContent?.trim()
				)
			)
			.toEqual(['1', 'Brno', '2', 'Plzen']);
		await expect.poll(document_).toContain(t('app.editors'));
		await expect.element(says).not.toBeInTheDocument();
		// An empty markdown file is written in the preview: it stays, saying how to start.
		openFiles({ 'notes.md': '' });
		await expect.poll(printedName).toBe('notes');
		await expect.poll(document_).toContain(t('app.preview'));
		await expect
			.element(page.getByText(t('value.markdownEmpty')))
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
