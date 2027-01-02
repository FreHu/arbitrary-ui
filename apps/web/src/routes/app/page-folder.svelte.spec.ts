import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { writeFile } from '#web/workspace/opfs-testing.ts';
import { decks } from '#web/workspace/test-plugin.ts';
import { openFiles } from './open-files-testing';
import { KEPT_TEXT } from './kept-text';
import { watchCopies } from '@arbitrary-ui/viewer/render/clipboard-testing';
import {
	fromMore,
	menuLines,
	rightClick
} from '@arbitrary-ui/viewer/render/table-testing';
import {
	printedName,
	rememberFolder,
	deleteDialog,
	trailNames,
	nameDialog,
	FILES,
	openFolderApp
} from './page-testing';

/*
 * A folder in the app: its files listed, as a tree too, and what can be done with them there.
 */

describe('a folder', { timeout: 60_000 }, () => {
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
		expect(pane.querySelector('[aria-label="Find in document"]')).toBeNull();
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

	/** Makes an empty file in the folder on show, from its toolbar. */
	async function makeFile(name: string) {
		await page.getByRole('button', { name: t('folders.newFile') }).click();
		const file = await nameDialog(t('folders.createFile'));
		await file.field.fill(name);
		await file.use.click();
	}

	it('makes a file and a folder in the folder on show, asking their names: the folder, empty, a row of its own', async () => {
		await rememberFolder(FILES);
		await openFolderApp({ folder: 'page-spec' });
		await makeFile('made.json');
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

	it('opens a file made here in the editor, ready to type, and one that was empty already with a word', async () => {
		await rememberFolder({ ...FILES, 'nothing.csv': '' });
		await openFolderApp({ folder: 'page-spec' });
		await page.getByRole('link', { name: 'nothing.csv' }).click();
		await expect.element(page.getByText(t('files.empty'))).toBeVisible();
		expect(
			document.querySelector('.cm-content')?.checkVisibility()
		).toBeFalsy();
		await makeFile('made.json');
		await page.getByRole('link', { name: 'made.json' }).click();
		await expect
			.poll(() => document.activeElement?.classList.contains('cm-content'))
			.toBe(true);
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
			name: t('common.newNameFor', { name: 'plan.json' })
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
			.element(
				page.getByRole('button', { name: t('common.tree'), exact: true })
			)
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
			name: t('common.tree'),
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
			.getByRole('button', { name: t('common.tree'), exact: true })
			.click();
		const table = () => document.querySelector('.au-table')?.textContent ?? '';
		// `notes` holds plan.json and, a folder further down, later.json.
		await expect
			.poll(table)
			.toMatch(
				new RegExp(`notes\\s*${t('common.itemCount', { count: 2, n: '2' })}`)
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
			.getByRole('button', { name: t('common.tree'), exact: true })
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
			.getByRole('button', { name: t('common.tree'), exact: true })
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
			const { field } = await nameDialog(t('common.rename'));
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
			page
				.getByRole('link', { name, exact: true })
				.element()
				.closest('.au-td')!;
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
});
