import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { listEntries, putEntry } from '#web/workspace/store.ts';
import {
	freshFolder,
	writeFile,
	writeFiles
} from '#web/workspace/opfs-testing.ts';
import { decks } from '#web/workspace/test-plugin.ts';
import { handOver, takeHandedOver } from '#web/workspace/handover.ts';
import { EditorView } from '@codemirror/view';
import { openFiles } from './open-files-testing';
import { KEPT_TEXT } from './kept-text';
import { rightClick } from '@arbitrary-ui/viewer/render/table-testing';
import {
	NOTHING_KEPT,
	openApp,
	refreshApp,
	goBackTo,
	pasteText,
	shownEditor,
	printedName,
	rememberFolder,
	skipped,
	ORDERS
} from './page-testing';

/*
 * What opens in the app replaces what showed, and nothing of the document before stays behind (its
 * banners, its name, its file), whichever way it was opened.
 */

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

describe('a file opened once, after a reload', () => {
	const named = (name: string) =>
		expect
			.element(page.getByRole('banner').getByText(name, { exact: true }))
			.toBeVisible();

	it('keeps its name in the header and the title, however often', async () => {
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		openFiles({ 'orders.json': '[{"city":"Brno"}]' });
		await named('orders.json');
		for (let i = 0; i < 2; i++) {
			await expect
				.poll(() => localStorage.getItem(KEPT_TEXT))
				.toContain('orders.json');
			await refreshApp(1400);
			await expect.element(page.getByText('Brno')).toBeVisible();
			await named('orders.json');
			await expect.poll(printedName).toBe('orders');
			// The browser's tab names it too, and an editor what it edits.
			await expect
				.poll(() => document.title.trim())
				.toBe('orders.json · Arbitrary UI');
			expect(
				document.querySelector('.cm-content')?.getAttribute('aria-label')
			).toBe(`${t('app.data')} · orders.json`);
		}
		// Another text has no name of it.
		pasteText('[{"city":"Praha"}]');
		await expect.element(page.getByText('Praha')).toBeVisible();
		await expect
			.element(page.getByRole('banner').getByText('orders.json'))
			.not.toBeInTheDocument();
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

		/** Remembers a folder with linked.json, and one on a drive that lists only once the test lets it. */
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
			const values = FileSystemDirectoryHandle.prototype.values;
			vi.spyOn(
				FileSystemDirectoryHandle.prototype,
				'values'
			).mockImplementation(async function* (this: FileSystemDirectoryHandle) {
				if (this.name === 'slow-drive') await answers.promise;
				yield* values.call(this);
				return undefined;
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
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
			onTestFinished(() => void vi.useRealTimers());
			await openApp(
				{ ...LINK, layout: 'side', panes: 'preview,editor' },
				NOTHING_KEPT
			);
			const skip = page.getByRole('button', { name: t('app.restoringSkip') });
			expect(skip.elements()).toHaveLength(0);
			// Skip comes after 3 s: the clock jumps there, and goes on by itself.
			await vi.advanceTimersByTimeAsync(3000);
			vi.useRealTimers();
			await skip.click();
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
			vi.spyOn(
				FileSystemHandle.prototype,
				'queryPermission'
			).mockImplementation(function (this: FileSystemHandle) {
				return Promise.resolve(
					this.name === 'slow-drive' ? 'granted' : 'prompt'
				);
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
