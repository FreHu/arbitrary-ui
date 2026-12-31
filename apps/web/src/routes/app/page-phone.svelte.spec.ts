import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { chordText } from '@arbitrary-ui/viewer/render/key-list';
import Page from './+page.svelte';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { KEPT_TEXT } from './kept-text';
import { watchCopies } from '@arbitrary-ui/viewer/render/clipboard-testing';
import {
	tapSize,
	touchScreen,
	pastScreenEdges,
	keyboardShows
} from '@arbitrary-ui/viewer/render/touch-testing';
import {
	testAddress,
	NOTHING_KEPT,
	openApp,
	pasteText,
	printedName,
	rememberFolder,
	openFolderApp
} from './page-testing';

/*
 * The app on a phone, and on a touch screen.
 */

describe('on a touch screen or a phone', { timeout: 60_000 }, () => {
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
			['.tools .button-group > button', 44],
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
		const nested = [...table()!.querySelectorAll('tr.au-row > .au-td')].find(
			(td) => td.textContent?.trim() === 'aud'
		)!;
		expect(parseFloat(getComputedStyle(nested).paddingLeft)).toBe(42);
		// Nothing a cell holds is cut: each value ends within it.
		for (const cell of table()!.querySelectorAll('tr.au-row > .au-td')) {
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

	it('on a touch screen, the home page names no dropping and no Ctrl+V', async () => {
		await touchScreen();
		await openFolderApp();
		await expect
			.element(page.getByText(t('app.homeTipDrop')))
			.not.toBeVisible();
		await expect
			.element(
				page.getByText(t('app.homeTipPaste', { key: chordText('Ctrl+V') }))
			)
			.not.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: t('app.paste') }))
			.toBeVisible();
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
		const cell = document.querySelector('.au-td[data-key="city"]')!;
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
			[...document.querySelectorAll('.au-td[data-key="city"]')].map(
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
		expect(document.querySelectorAll('.au-td[data-key="city"]')).toHaveLength(
			12
		);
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
		const match = [...box().querySelectorAll('.au-td')].find(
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
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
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
