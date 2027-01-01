import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { chordText } from '@arbitrary-ui/viewer/render/key-list';
import { listEntries } from '#web/workspace/store.ts';
import {
	freshFolder,
	writeFile,
	writeFiles
} from '#web/workspace/opfs-testing.ts';
import { undo } from '@codemirror/commands';
import { OpenDocument } from './open-document.svelte';
import { openFiles } from './open-files-testing';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { KEPT_TEXT, KEPT_WRITTEN } from './kept-text';
import { touchScreen } from '@arbitrary-ui/viewer/render/touch-testing';
import { fromMore } from '@arbitrary-ui/viewer/render/table-testing';
import {
	dropOnPage,
	NOTHING_KEPT,
	openApp,
	pasteText,
	shownEditor,
	sideButton,
	comparePasted,
	renamingSide,
	printedName,
	rememberFolder,
	forgetTile,
	trailNames,
	skipped,
	FILES,
	openFolderApp
} from './page-testing';

/*
 * Data pasted or picked by hand in the app: compared, and kept for the next visit or not.
 */

describe('data pasted or picked', { timeout: 60_000 }, () => {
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
			await dropOnPage([folder, note]);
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
		await expect
			.element(
				page.getByText(t('app.homeTipPaste', { key: chordText('Ctrl+V') }))
			)
			.toBeVisible();
		expect(document.querySelector('.au-status-find')).toBeNull();
		pasteText('[{"city":"Ostrava"}]');
		await expect.element(page.getByText('Ostrava')).toBeVisible();
		// What an editor took, or refused as too large, isn't a new document.
		pasteText('[{"city":"Brno"}]', true);
		pasteText('[{"city":"Zlín"}]');
		await expect.element(page.getByText('Zlín')).toBeVisible();
		expect(page.getByText('Brno').query()).toBeNull();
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
			.toBe(
				'{"text":"# Plan\\n\\n- one\\n","name":"notes.md","openedAs":{"shown":"notes.md","title":"notes"}}'
			);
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

	/** Opens a folder of two files, each naming a photo that isn't there. */
	async function openPhotoFolder() {
		await rememberFolder({
			'a.json': photo('a.png'),
			'b.json': photo('b.png')
		});
		await openFolderApp({ folder: 'page-spec' });
		await expect
			.element(page.getByRole('link', { name: 'a.json' }))
			.toBeVisible();
	}
	const photo = (file: string) => `[{"name":"a","photo":"photos/${file}"}]`;
	/** Lists what the images beside the data that aren't shown say when pointed at. */
	const said = () =>
		[...document.querySelectorAll('.au-image-local')].map((e) =>
			e.getAttribute('data-tooltip')
		);

	it('says a path of a text pasted after a folder’s file isn’t in an opened folder', async () => {
		await openPhotoFolder();
		await page.getByRole('link', { name: 'a.json' }).click();
		await expect.poll(printedName).toBe('a.json');
		await page.getByRole('button', { name: t('app.home') }).click();
		pasteText(photo('pasted.png'));
		const file = 'photos/pasted.png';
		await expect.poll(said).toEqual([t('link.noFolder', { file })]);
	});

	it('asks for no folder over files of an opened folder compared', async () => {
		await openPhotoFolder();
		await fromMore(
			t('table.selectItems'),
			document.querySelector('.files-pane')!
		);
		await userEvent.keyboard('{ArrowDown} {Shift>}{ArrowDown}{/Shift}');
		await page
			.getByRole('button', { name: t('folders.compare'), exact: true })
			.click();
		// The comparison shows the image of the changed cell’s new value.
		const path = 'photos/b.png';
		await expect.poll(said).toEqual([t('value.localMissing', { path })]);
	});
});
