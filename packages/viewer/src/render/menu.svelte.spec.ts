import { mount, unmount } from 'svelte';
import GoToMenu from './diagram/GoToMenu.svelte';
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import contacts from '@arbitrary-ui/examples/blocks/how-values-show/rare.json';
import jsonLines from '@arbitrary-ui/examples/logs-and-formats/json-lines.log?raw';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { touchScreen } from './touch-testing';
import apiV1 from '@arbitrary-ui/examples/comparisons/api-versions/orders-api.v1.json';
import apiV2 from '@arbitrary-ui/examples/comparisons/api-versions/orders-api.v2.json';
import environments from '@arbitrary-ui/examples/fixtures/environment-config.json';
import {
	listOf,
	t,
	useLanguage
} from '@arbitrary-ui/core/i18n/language.svelte';
import {
	bodyRows,
	closeMenu,
	heading,
	auiOf,
	menuLines,
	openColumnsPanel,
	openHeadingMenu as openMenu,
	panelColumns,
	panelShown,
	renderOnce,
	rightClick,
	settled,
	show,
	sidePanel
} from './table-testing';

/** Right-clicks a body cell of the column keyed `key`, on the given row. */
async function openCellMenu(key: string, row = 0) {
	const td = bodyRows()[row].querySelector(`.au-td[data-key="${key}"]`)!;
	rightClick(td);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
	return menuLines();
}

/** Clicks the open menu's choice labeled `label`. */
const choose = (label: string) =>
	page.getByRole('menuitemradio', { name: label, exact: true }).click();

const column = (key: string) =>
	bodyRows().map((r) =>
		r.querySelector(`.au-td[data-key="${key}"]`)?.textContent?.trim()
	);

/** Finds where the text in `el` sits: an empty inline-block as its first child rests on its baseline. */
function baseline(el: Element): number {
	const mark = document.createElement('span');
	mark.style.display = 'inline-block';
	el.prepend(mark);
	const y = mark.getBoundingClientRect().bottom;
	mark.remove();
	return y;
}

describe('the orders table', () => {
	renderOnce(() => show(orders));

	describe('a column of unique values', () => {
		it('says unique text is unique, and offers no Group or Total, which would only count the rows', async () => {
			const lines = await openMenu('Order Number');
			expect(lines[0]).toContain(t('filter.allUnique', { n: '8', count: 8 }));
			expect(lines).not.toContain(`${t('menu.total')}:`);
			expect(lines).not.toContain(`  ${t('menu.group')}`);
			await closeMenu();
		});

		it('a column with a repeat keeps them all', async () => {
			const lines = await openMenu('City');
			expect(lines).toContain(`  ${t('aggregate.count')}`);
			expect(lines).toContain(`  ${t('menu.group')}`);
			expect(lines[0]).not.toContain(
				t('filter.allUnique', { n: '8', count: 8 })
			);
			await closeMenu();
		});
	});

	describe('a menu row of choices', () => {
		it('sets its label on the same line as its buttons’ text, icons or not, in a serif font too', async () => {
			await openMenu('Status');
			const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
			for (const font of ['', 'Georgia, serif']) {
				menu.style.fontFamily = font;
				for (const row of menu.querySelectorAll('[role="group"]')) {
					const label = row.querySelector(':scope > span')!;
					const text = row.querySelector('button span:not([aria-hidden])')!;
					expect(
						[label.textContent, Math.round(baseline(text) - baseline(label))],
						font
					).toEqual([label.textContent, 0]);
				}
			}
			await closeMenu();
		});
	});

	// Snapshots each menu whole, so a change to any entry, tick or order shows in the snapshot's diff.
	describe('the column menu', () => {
		it('a date column: date styles, time since the previous row', async () => {
			expect(await openMenu('Created At')).toMatchSnapshot();
			await closeMenu();
		});

		it('the right-click menu leaves out the columns, selecting and maximizing; the toolbar has them, its columns button opening the side panel’s list', async () => {
			const right = await openMenu('Status');
			expect(right).not.toContain(`» ${t('common.columns')}`);
			expect(right).not.toContain(`${t('common.items')}:`);
			await closeMenu();
			await openColumnsPanel();
			expect(panelColumns()).toContain('Status [x]');
			// Nothing hidden: nothing to show again.
			expect(
				sidePanel()!.querySelector('.show-all'),
				'Show all columns, with none hidden'
			).toBeNull();
			await page
				.getByRole('button', { name: t('table.chooseColumns'), exact: false })
				.click();
			await expect.poll(sidePanel).toBeNull();
		});
	});

	describe('menus', () => {
		it('open in the top layer: above sticky headers and scroll boxes, raising nothing', async () => {
			await openMenu('Customer');
			const menu = document.querySelector('.au-menu')!;
			expect(menu.matches(':popover-open')).toBe(true);
			// Placed where it was opened, and what is drawn there: nothing covers it.
			const r = menu.getBoundingClientRect();
			const th = heading('Customer').getBoundingClientRect();
			// Within the pixel the pointer rounds to.
			expect(Math.abs(r.left - (th.left + 5))).toBeLessThanOrEqual(1);
			expect(r.width).toBeGreaterThan(100);
			const top = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
			expect(menu.contains(top)).toBe(true);
			await closeMenu();
		});
	});

	// Filters the rows: after the menus above, which read the whole table.
	describe('filtering from a cell', () => {
		/** Returns the tooltip of the open menu's choice labeled `label`. */
		const titleOf = (label: string) =>
			[
				...document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')
			].find((b) => b.textContent?.trim() === label)?.dataset.tooltip;

		it('a right-clicked value filters to only it, to every row but it, or clears', async () => {
			const lines = await openCellMenu('city');
			expect(lines.slice(1, 5)).toEqual([
				`${t('menu.filter')}:`,
				`  ${t('menu.filterOnly')}`,
				`  ${t('menu.filterWithout')}`,
				`  ${t('common.clear')} (off)`
			]);
			// The value is named once, in the tooltips.
			expect(titleOf(t('menu.filterOnly'))).toBe(
				t('menu.filterOnlyTitle', { value: 'Vienna' })
			);
			expect(titleOf(t('menu.filterWithout'))).toBe(
				t('menu.filterWithoutTitle', { value: 'Vienna' })
			);
			await choose(t('menu.filterOnly'));
			await expect
				.poll(() => column('city'))
				.toEqual(['Vienna', 'Vienna', 'Vienna']);

			// Leaving out the one value kept would leave nothing: it starts from every value.
			await openCellMenu('city');
			await choose(t('menu.filterWithout'));
			await expect.poll(() => column('city')).toHaveLength(5);
			expect(column('city')).not.toContain('Vienna');

			// A second value left out adds to the first.
			const next = column('city')[0]!;
			await openCellMenu('city');
			await choose(t('menu.filterWithout'));
			await expect
				.poll(() => column('city').some((c) => c === next || c === 'Vienna'))
				.toBe(false);

			expect(await openCellMenu('city')).toContain(`  ${t('common.clear')}`);
			// Sort has a Clear too: the Filter line's.
			await page
				.getByRole('group', { name: t('menu.filter') })
				.getByRole('menuitemradio', { name: t('common.clear') })
				.click();
			await expect.poll(() => column('city')).toHaveLength(8);
		});

		// Needs all eight rows, as the test before leaves them.
		it('a number or a date can be left out too, though its filter is a range', async () => {
			expect((await openCellMenu('items')).slice(1, 5)).toEqual([
				`${t('menu.filter')}:`,
				`  ${t('menu.filterOnly')}`,
				`  ${t('menu.filterWithout')}`,
				`  ${t('common.clear')} (off)`
			]);
			await closeMenu();
			const first = column('createdAt')[0];
			await openCellMenu('createdAt');
			await choose(t('menu.filterWithout'));
			await expect.poll(() => column('createdAt')).toHaveLength(7);
			expect(column('createdAt')).not.toContain(first);
		});

		// Needs City unfiltered, as the tests before leave it.
		it('a heading offers Clear only while its column is filtered', async () => {
			expect((await openMenu('City')).join('\n')).not.toContain(
				`${t('menu.filter')}:`
			);
			await closeMenu();
			await openCellMenu('city');
			await choose(t('menu.filterOnly'));
			const lines = await openMenu('City');
			expect(lines.slice(1, 3)).toEqual([
				`${t('menu.filter')}:`,
				`  ${t('common.clear')}`
			]);
			await closeMenu();
		});
	});
});

// Snapshots each menu whole, so a change to any entry, tick or order shows in the snapshot's diff.
describe('the column menu', () => {
	it('a column the options hide is listed, off, and comes back with a click', async () => {
		await show(orders, auiOf('{ "status": { "hidden": true } }'));
		expect(document.querySelector('th[data-key="status"]')).toBe(null);
		await openColumnsPanel();
		expect(panelColumns()).toContain('Status');
		await panelShown('Status').click();
		await expect
			.poll(() => document.querySelector('th[data-key="status"]'))
			.not.toBe(null);
	});

	it('a column few rows fill starts hidden, unless the options show it', async () => {
		// 60 rows, one with a note: rarer than the 1 in 20 that hides a column.
		const rows = Array.from({ length: 60 }, (_, i) => ({
			id: i,
			...(i === 0 && { note: 'fragile' })
		}));
		await show(rows);
		expect(document.querySelector('th[data-key="note"]')).toBe(null);
		document.body.replaceChildren();
		await show(rows, auiOf('{ "note": { "hidden": false } }'));
		expect(document.querySelector('th[data-key="note"]')).not.toBe(null);
	});

	it("OData's own fields start hidden, the column menu still listing them", async () => {
		const order = (id: number) => ({
			__metadata: { uri: `https://shop.example.com/odata/Orders(${id})` },
			OrderID: id,
			Customer: 'Contoso Ltd',
			Items: { __deferred: { uri: `Orders(${id})/Items` } }
		});
		await show([order(1), order(2)]);
		expect(document.querySelector('th[data-key="Customer"]')).not.toBe(null);
		expect(document.querySelector('th[data-key="__metadata"]')).toBe(null);
		expect(document.querySelector('th[data-key="Items"]')).toBe(null);
		await openColumnsPanel();
		await panelShown('__metadata').click();
		await expect
			.poll(() => document.querySelector('th[data-key="__metadata"]'))
			.not.toBe(null);
	});

	it('the columns button names the hidden columns as their headings read', async () => {
		await show(contacts);
		expect(document.querySelector('th[data-key="fax"]')).toBe(null);
		const button = page.getByRole('button', {
			name: t('table.chooseColumns'),
			exact: false
		});
		await expect
			.element(button)
			.toHaveAttribute(
				'data-tooltip',
				t('table.chooseColumnsHidden', { columns: 'Fax' })
			);
		// The count it shows is in its name too (WCAG 2.5.3, label in name).
		await expect
			.element(button)
			.toHaveAccessibleName(
				t('table.chooseColumnsWithHidden', { count: 1, n: '1' })
			);
		document.body.replaceChildren();
		await show(contacts, auiOf('{ "city": { "hidden": true } }'));
		await expect.element(button).toHaveAttribute(
			'data-tooltip',
			t('table.chooseColumnsHidden', {
				columns: listOf(['City', 'Fax'], 'conjunction')
			})
		);
		document.body.replaceChildren();
		// Nothing hidden: the tooltip would only repeat the button's name.
		await show(contacts, auiOf('{ "fax": { "hidden": false } }'));
		await expect.element(button).not.toHaveAttribute('data-tooltip');
	});

	it('in a log, a field few lines have shows from the start', async () => {
		const parsed = parseResponse(jsonLines, 'json-lines.log');
		await show(parsed.value, {}, undefined, { log: !!parsed.log });
		// Outside a log the same field starts hidden: table-columns.spec.ts (hiddenAtStart).
		expect(document.querySelector('th[data-key="err"]')).not.toBe(null);
	});

	it('a small table, with no toolbar, has selecting, maximizing and the columns in the menu', async () => {
		await show([
			{ name: 'a', n: 1 },
			{ name: 'b', n: 2 }
		]);
		const lines = await openMenu('Name');
		expect(lines).toContain(`  ${t('menu.select')}`);
		expect(lines).toContain(`  ${t('common.maximize')}`);
		expect(lines).toContain(`» ${t('common.columns')}`);
	});

	it('an object column offers its fields as columns', async () => {
		await show(nested);
		expect(await openMenu('Customer')).toMatchSnapshot();
	});

	it('a list column offers its items’ fields, sums and count', async () => {
		await show(nested);
		expect(await openMenu('Line Items')).toMatchSnapshot();
	});

	it('a nested field opens its groups in place, an accordion rather than a submenu', async () => {
		await show([
			{
				seq: 1,
				data: {
					message: {
						role: 'system',
						content: [{ type: 'text', text: 'You are an agent.' }]
					}
				}
			},
			{
				seq: 2,
				data: {
					message: {
						role: 'user',
						content: [{ type: 'text', text: 'Hello.' }]
					}
				}
			}
		]);
		const lines = await openMenu('Data');
		expect(lines.join('\n')).toContain(t('formula.newColumn'));
		await page
			.getByRole('menuitem', { name: t('formula.newColumn'), exact: true })
			.click();
		expect(menuLines()).toContain('Message');
		await page.getByRole('menuitem', { name: 'Message', exact: true }).click();
		expect(menuLines()).toContain('Content');
		await page.getByRole('menuitem', { name: 'Content', exact: true }).click();
		expect(menuLines().join('\n')).toContain('Text');
		// The fields are list addedColumns: their columns will be calculated, as in the header.
		expect(
			document.querySelectorAll(
				`.item-mark[data-tooltip="${t('table.calculated')}"]`
			).length
		).toBeGreaterThan(0);
		expect(
			document.querySelectorAll(
				`.item-mark[data-tooltip="${t('table.fromNestedField')}"]`
			).length
		).toBeGreaterThan(0);
		await page
			.getByRole('menuitemcheckbox', { name: 'Text', exact: true })
			.click();
		await expect
			.poll(() => column('data.message.content[].text'))
			.toEqual(['You are an agent.', 'Hello.']);
		// The icon at the end of the line shifts it into the row detail instead.
		await page
			.getByRole('menuitemcheckbox', {
				name: t('menu.detailField', { field: 'Text' })
			})
			.click();
		// Both targets keep the line checked; the button shows which one it is.
		expect(menuLines().join('\n')).toContain('Text [x]');
		expect(document.querySelector('.row-action.on')).toBeTruthy();
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-detail')]
					.map((el) => el.textContent)
					.join(' | ')
			)
			.toContain('Hello.');
		// Clicking the line itself brings it back as a column.
		await page
			.getByRole('menuitemcheckbox', { name: 'Text', exact: true })
			.click();
		expect(document.querySelector('.row-action.on')).toBeNull();
		await expect
			.poll(() => column('data.message.content[].text'))
			.toEqual(['You are an agent.', 'Hello.']);
	});

	it('a column of keyed tables whose keys hold a dot adds a filled column, the key one group', async () => {
		await show([
			{ team: 'a', scores: { '2.1': { score: 7 }, '2.2': { score: 5 } } },
			{ team: 'b', scores: { '2.1': { score: 8 }, '2.2': { score: 6 } } }
		]);
		await openMenu('Scores');
		await page
			.getByRole('menuitem', { name: t('formula.newColumn'), exact: true })
			.click();
		expect(menuLines()).toContain('2.1');
		await page.getByRole('menuitem', { name: '2.1', exact: true }).click();
		await page
			.getByRole('menuitemcheckbox', { name: 'Score', exact: true })
			.first()
			.click();
		await expect.poll(() => column('scores.2.1.score')).toEqual(['7', '8']);
	});

	it('right-clicking again replaces the menu; none is left behind', async () => {
		// Two API versions compared, as opening both files does: a tree of keys.
		await show({ v1: apiV1, v2: apiV2 }, auiOf('{ "$": { "view": "pivot" } }'));
		const pressThenMenu = (text: string) => {
			const th = heading(text);
			const r = th.getBoundingClientRect();
			const at = {
				bubbles: true,
				cancelable: true,
				clientX: r.left + 5,
				clientY: r.top + 5
			};
			// As a mouse does it: the press closes an open menu, then the menu event opens one.
			th.dispatchEvent(new PointerEvent('pointerdown', { ...at, button: 2 }));
			th.dispatchEvent(new MouseEvent('contextmenu', at));
		};
		for (const text of ['Key', 'v1', 'v2', 'Key']) {
			pressThenMenu(text);
			await expect.element(page.getByRole('menu')).toBeVisible();
		}
		expect(document.querySelectorAll('[role=menu]')).toHaveLength(1);
	});

	it('a comparison’s column offers no graph, histogram or scatter: it holds unrelated fields', async () => {
		await show(environments);
		const lines = (await openMenu('dev')).join('\n');
		await closeMenu();
		expect(lines).toContain(t('menu.group'));
		expect(lines).not.toMatch(/Graph:|Tree:/);
		expect(lines).not.toContain(t('menu.histogram'));
		expect(lines).not.toContain(t('menu.scatter'));
	});

	it('a nested table’s menu shows above the rows opened below it', async () => {
		await show(nested);
		await openMenu('Customer');
		await choose(t('menu.expand'));
		const history = [
			...document.querySelectorAll<HTMLButtonElement>('.au-expand')
		].find((b) => b.closest<HTMLElement>('.au-td')?.dataset.key === 'history');
		expect(history).toBeTruthy();
		history!.click();
		await expect
			.poll(() => document.querySelectorAll('.au-table .au-table').length)
			.toBeGreaterThan(0);
		const inner = document.querySelector('.au-table .au-table')!;
		const th = [...inner.querySelectorAll('th')].find(
			(t) => t.textContent?.trim() === 'At'
		)!;
		rightClick(th);
		await expect.element(page.getByRole('menu')).toBeVisible();
		const m = document.querySelector('.au-menu')!.getBoundingClientRect();
		const top = document.elementFromPoint(
			m.left + m.width / 2,
			m.top + m.height / 2
		);
		expect(top?.closest('.au-menu')).toBeTruthy();
	});

	it('Expand opens a column of lists on every row; then Collapse closes them all', async () => {
		await show(nested);
		const open = () =>
			document.querySelectorAll('.au-expand[aria-expanded="true"]').length;
		await openMenu('Line Items');
		await choose(t('menu.expand'));
		// The first page: 25 rows, each with its line items open.
		await expect.poll(open).toBe(25);
		expect(await openMenu('Line Items')).toContain(
			`  ${t('menu.collapse')} [x]`
		);
		await choose(t('menu.collapse'));
		await expect.poll(open).toBe(0);
	});
});

describe('how a column’s values spread', () => {
	it('a row of its own under Total; a percentile without enough values says how many it needs', async () => {
		await show(orders);
		const lines = await openMenu('Amount');
		const spread = lines.indexOf(`${t('menu.statistics')}:`);
		expect(spread).toBeGreaterThan(lines.indexOf(`${t('menu.total')}:`));
		expect(lines.slice(spread + 1, spread + 7)).toEqual(
			(
				[
					'aggregate.median',
					'aggregate.stdev',
					'aggregate.range',
					'aggregate.p90',
					'aggregate.p95',
					'aggregate.p99'
				] as const
			).map((key) => `  ${t(key)}`)
		);
		await choose(t('aggregate.median'));
		const footer = () =>
			document.querySelector<HTMLElement>('td.au-tf[data-key="amount"]');
		await expect.poll(() => footer()?.dataset.aggregate).toBe('median');
		expect(footer()?.textContent).toMatch(/\d/);

		await openMenu('Amount');
		await choose(t('aggregate.p99'));
		await expect.poll(() => footer()?.dataset.aggregate).toBe('p99');
		expect(footer()?.textContent?.trim()).toMatch(/—$/);
		expect(footer()?.dataset.tooltip).toBe(
			t('table.totalNeedsValues', {
				figure: t('aggregate.p99'),
				needed: '100',
				n: String(orders.length),
				count: orders.length
			})
		);
	});

	it('money objects total as amounts, one total per currency', async () => {
		await show([
			{ order: 'A', total: { amount: '24.90', currencyCode: 'EUR' } },
			{ order: 'B', total: { amount: 10, currency: 'EUR' } },
			{ order: 'C', total: { amount: 1000, currency: 'CZK' } }
		]);
		const lines = await openMenu('Total');
		expect(lines).toContain(`  ${t('aggregate.sum')}`);
		expect(lines).toContain(`  ${t('aggregate.median')}`);
		await choose(t('aggregate.sum'));
		const footer = () =>
			document.querySelector<HTMLElement>('td.au-tf[data-key="total"]');
		await expect.poll(() => footer()?.dataset.aggregate).toBe('sum');
		expect(footer()?.textContent?.replace(/\s+/g, ' ')).toContain(
			'CZK 1,000.00 · €34.90'
		);
	});

	it('money objects take the decimals the options set, in cells and totals', async () => {
		await show(
			[
				{ order: 'A', total: { amount: '24.90', currencyCode: 'EUR' } },
				{ order: 'B', total: { amount: 10.2, currency: 'EUR' } }
			],
			{ '$[].total': { decimals: 0, aggregate: 'sum' } }
		);
		const cells = [
			...document.querySelectorAll<HTMLElement>(
				'.au-td[data-key="total"]:not(.au-tf)'
			)
		].map((td) => td.textContent?.trim());
		expect(cells).toEqual(['€25', '€10']);
		const footer = document.querySelector<HTMLElement>(
			'td.au-tf[data-key="total"]'
		);
		expect(footer?.textContent).toContain('€35');
	});

	it('dates offer their median alone under Spread, where a number column’s median is', async () => {
		await show(orders);
		const lines = await openMenu('Created At');
		const spread = lines.indexOf(`${t('menu.statistics')}:`);
		expect(lines[spread + 1]).toBe(`  ${t('aggregate.median')}`);
		expect(lines).not.toContain(`  ${t('aggregate.p99')}`);
		await closeMenu();
	});
});

describe('on a phone', () => {
	it('the checkboxes of Choose columns are 24px under a finger', async () => {
		await touchScreen();
		await show(orders);
		await openColumnsPanel();
		const box = document.querySelector('.au-side-panel input[type=checkbox]')!;
		expect(box.getBoundingClientRect().width).toBe(24);
	});

	it('the menu is a sheet along the bottom edge, from one side of the screen to the other', async () => {
		await show(orders);
		await page.viewport(400, 800);
		// The resize closes an open menu: let it land before opening one.
		await expect.poll(() => innerWidth).toBe(400);
		await settled();
		await openMenu('Customer');
		const r = document.querySelector('.au-menu')!.getBoundingClientRect();
		expect(r.left).toBe(0);
		expect(Math.round(r.right)).toBe(400);
		expect(Math.round(r.bottom)).toBe(800);
	});
});

describe('the menu in another language', () => {
	it('row labels as long as Czech makes them leave room for their buttons, which line up', async () => {
		useLanguage('cs-CZ');
		// A wide font, as the Terminal theme sets: in the default one "Kopírovat" happens to fit.
		const wide = document.createElement('style');
		wide.textContent = '.au-menu { font-family: ui-monospace, monospace }';
		document.head.append(wide);
		try {
			await show(orders);
			await openMenu('Status');
			const groups = [
				...document.querySelectorAll<HTMLElement>('.au-menu [role=group]')
			];
			expect(groups.map((g) => g.getAttribute('aria-label'))).toContain(
				'Kopírovat'
			);
			const starts = groups.map((g) => {
				// The text, not its box: text spills out of a box too narrow for it.
				const range = document.createRange();
				range.selectNodeContents(g.firstElementChild!);
				const label = range.getBoundingClientRect();
				const first = g.querySelector('button')!.getBoundingClientRect();
				expect(label.right).toBeLessThanOrEqual(first.left);
				return Math.round(first.left);
			});
			expect(new Set(starts).size).toBe(1);
		} finally {
			wide.remove();
			useLanguage('en');
		}
	});
});

describe('menus', () => {
	it('a list of plain values has no columns to choose', async () => {
		await show(Array.from({ length: 30 }, (_, i) => `version ${i}`));
		expect(
			page
				.getByRole('button', { name: t('table.chooseColumns'), exact: false })
				.query()
		).toBeNull();
	});
});

describe('the filter popup footer', () => {
	it('offers Group, Total, Chart where they apply, and More opens the column menu', async () => {
		await show(orders);
		const filterButton = (name: string) =>
			[...document.querySelectorAll('th')]
				.find((t) => t.textContent?.includes(name))!
				.querySelector<HTMLButtonElement>('.au-th-filter')!;

		await filterButton('Status').click();
		const dialog = page.getByRole('dialog', {
			name: t('filter.title', { column: 'Status' })
		});
		await expect.element(dialog).toBeVisible();
		await expect
			.element(dialog.getByRole('button', { name: t('menu.group') }))
			.toBeVisible();
		await expect
			.element(dialog.getByRole('button', { name: t('menu.total') }))
			.toBeVisible();
		expect(
			dialog
				.getByRole('button', { name: t('common.chart'), exact: false })
				.query()
		).toBeNull();

		await dialog
			.getByRole('button', { name: t('table.more'), exact: false })
			.click();
		await expect.element(dialog).not.toBeInTheDocument();
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()[0]).toContain('Status');
		// The filter it came from is open already: the menu doesn't offer it again.
		expect(menuLines().join('\n')).not.toMatch(/^\s*Filter/m);
		await closeMenu();

		await filterButton('Amount').click();
		const numDialog = page.getByRole('dialog', {
			name: t('filter.title', { column: 'Amount' })
		});
		await expect.element(numDialog).toBeVisible();
		await expect
			.element(
				numDialog.getByRole('button', { name: t('common.chart'), exact: false })
			)
			.toBeVisible();
		await numDialog.getByRole('button', { name: t('menu.total') }).click();
		await expect.element(numDialog).not.toBeInTheDocument();
		await expect
			.poll(
				() =>
					document.querySelector(
						'td.au-tf[data-key="amount"][data-aggregate="sum"]'
					)?.textContent
			)
			.toBeTruthy();
	});
});

describe('Go to… in a shadow root', () => {
	it('walks its list with the arrows, from the search and round the ends', async () => {
		const host = document.body.appendChild(document.createElement('div'));
		const root = host.attachShadow({ mode: 'open' });
		const target = root.appendChild(document.createElement('div'));
		const menu = mount(GoToMenu, {
			target,
			props: {
				x: 0,
				y: 0,
				targets: ['Order', 'Address', 'Item'].map((name) => ({
					name,
					place: [name],
					count: 1
				})),
				atTop: true,
				format: String,
				onpick: () => {},
				onclose: () => {}
			}
		});
		onTestFinished(async () => {
			await unmount(menu);
			host.remove();
		});
		const on = () => root.activeElement?.textContent?.trim().split(' ')[0];
		await expect.poll(() => root.activeElement?.tagName).toBe('INPUT');
		const walked: (string | undefined)[] = [];
		for (const key of ['Down', 'Down', 'Down', 'Down', 'Up']) {
			await userEvent.keyboard(`{Arrow${key}}`);
			walked.push(on());
		}
		expect(walked).toEqual(['Order', 'Address', 'Item', 'Order', 'Item']);
	});
});
