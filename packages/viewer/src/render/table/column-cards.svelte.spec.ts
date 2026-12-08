import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import {
	fromMore,
	openColumnsPanel,
	panelBelow,
	panelColumns,
	rightClick,
	showReporting,
	sidePanel,
	table
} from '../table-testing';

const chooser = () => page.getByRole('button', { name: /^Choose columns/ });
/** Reads the outer table's headings, not those of tables inside it. */
const headings = () =>
	[...table().querySelectorAll(':scope > thead th[data-key]')].map((th) =>
		th.getAttribute('data-key')
	);
/** Reads each row's details: the keys of the fields under it. */
const detailKeys = () =>
	[...table().querySelectorAll(':scope > tbody > tr.au-detail')].map((tr) =>
		[...tr.querySelectorAll('.details > [data-key]')].map((d) =>
			d.getAttribute('data-key')
		)
	);
/** Finds the toolbar's Rows, Cards or Code button. */
const modeButton = (name: string) =>
	page
		.getByRole('group', { name: t('table.showAs') })
		.getByRole('button', { name, exact: true });

describe('a column shown below its row from the column chooser', () => {
	it('moves out of the columns into each row’s detail, and back', async () => {
		const edits = await showReporting(orders);
		await openColumnsPanel();
		expect(panelColumns()).toContain('Status [x]');
		await panelBelow('Status').click();
		await expect.poll(headings).not.toContain('status');
		expect(detailKeys()[0]).toEqual(['status']);
		// Still shown, so still ticked; the button says where.
		expect(panelColumns()).toContain('Status [x] (below)');
		await expect.poll(edits).toEqual([
			{
				pattern: '$[].status',
				option: 'detail',
				value: true
			}
		]);

		await panelBelow('Status').click();
		await expect.poll(headings).toContain('status');
		expect(detailKeys()).toEqual([]);
		await expect.poll(edits).toEqual([]);
	});

	it('a small table shows its column chooser while it hides a column, so the reader can tell', async () => {
		const few = orders.slice(0, 2);
		await showReporting(few);
		expect(chooser().query()).toBeNull();
		await showReporting(few, '{ "status": { "hidden": true } }');
		await expect.element(chooser()).toBeVisible();
	});

	it('a hidden column comes back below its row, not as a column', async () => {
		await showReporting(orders, '{ "status": { "hidden": true } }');
		await openColumnsPanel();
		expect(panelColumns()).toContain('Status');
		await panelBelow('Status').click();
		await expect.poll(() => detailKeys()[0]).toEqual(['status']);
		expect(headings()).not.toContain('status');
	});
});

describe('cards', () => {
	it('every column below its row, a card per row; Rows, columns again', async () => {
		const edits = await showReporting(orders);
		await expect
			.element(modeButton(t('table.modeTable')))
			.toHaveAttribute('aria-pressed', 'true');
		await modeButton(t('table.modeCards')).click();
		await expect.poll(headings).toEqual([]);
		expect(table().classList).toContain('au-cards');
		const cards = detailKeys();
		expect(cards.length).toBe(table().querySelectorAll('tr.au-row').length);
		expect(cards[0]).toContain('orderNumber');
		expect(cards[0]).toContain('status');
		// Each field named in the card.
		expect(
			table().querySelector('tr.au-detail .detail-label')?.textContent?.trim()
		).toBe('ID');
		await expect
			.element(modeButton(t('table.modeCards')))
			.toHaveAttribute('aria-pressed', 'true');
		// Saved as one option on the table, not as each column's detail.
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'cards',
				value: true
			}
		]);

		await modeButton(t('table.modeTable')).click();
		await expect.poll(headings).toContain('status');
		expect(table().classList).not.toContain('au-cards');
		expect(detailKeys()).toEqual([]);
		await expect.poll(edits).toEqual([]);
	});

	it('a cards option opens it as cards but for a column that says otherwise; turned on, that column joins them', async () => {
		const edits = await showReporting(
			orders,
			'{ "$": { "cards": true }, "status": { "detail": false } }'
		);
		await expect.poll(headings).toEqual(['status']);
		expect(detailKeys()[0]).toContain('orderNumber');
		expect(detailKeys()[0]).not.toContain('status');

		await modeButton(t('table.modeCards')).click();
		await expect.poll(headings).toEqual([]);
		// The option that kept it out comes off the key it is written on.
		await expect.poll(edits).toEqual([
			{
				pattern: 'status',
				option: 'detail',
				value: undefined
			}
		]);
		// Off again: back to how the options opened it.
		await modeButton(t('table.modeTable')).click();
		await expect.poll(headings).toEqual(['status']);
		await expect.poll(edits).toEqual([]);
	});

	it('cards an option made, turned off, come off the table', async () => {
		const edits = await showReporting(orders, '{ "$": { "cards": true } }');
		await expect.poll(headings).toEqual([]);
		await modeButton(t('table.modeTable')).click();
		await expect.poll(() => headings().length).toBeGreaterThan(5);
		expect(detailKeys()).toEqual([]);
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'cards',
				value: undefined
			}
		]);
	});

	it('an object or list goes under its label, indented; a plain value stays beside it', async () => {
		await showReporting(nested, '{ "$": { "cards": true } }');
		await expect
			.poll(() => table().querySelector('.details > .structured'))
			.toBeTruthy();
		const card = table().querySelector('.details')!;
		const box = (key: string, part: string) =>
			card
				.querySelector(`:scope > [data-key="${key}"] > ${part}`)!
				.getBoundingClientRect();
		const label = box('customer', '.detail-label');
		const value = box('customer', '.detail-value');
		expect(value.top).toBeGreaterThanOrEqual(label.bottom - 1);
		expect(value.left).toBeGreaterThan(label.left);
		expect(value.left - label.left).toBeLessThan(40);
		const plainLabel = box('orderNumber', '.detail-label');
		const plainValue = box('orderNumber', '.detail-value');
		expect(Math.abs(plainValue.top - plainLabel.top)).toBeLessThan(4);
		expect(plainValue.left).toBeGreaterThan(plainLabel.right);
	});

	it('JSON written in a cell goes under its label too, whole or cut short, and the cards have no frame around them all', async () => {
		const whole = JSON.stringify({
			by: 'support',
			type: 'refund',
			fact: 'Two lamps were backordered; the customer is refunded for both.'
		});
		const rows = [
			{ id: 1, fact: whole },
			// As an export cuts it, partway through a string.
			{ id: 2, fact: whole.slice(0, 70) }
		];
		await showReporting(rows, '{ "$": { "cards": true } }');
		const facts = () => [
			...table().querySelectorAll('.details > [data-key="fact"]')
		];
		await expect.poll(() => facts().length).toBe(2);
		expect(facts().map((f) => f.classList.contains('structured'))).toEqual([
			true,
			true
		]);
		expect(getComputedStyle(table().parentElement!).borderTopWidth).toBe('0px');
		// The cards' line edge to edge with the table, lined up with its toolbar.
		const cards = [...table().querySelectorAll('.details')].map((d) =>
			d.getBoundingClientRect()
		);
		const box = table().getBoundingClientRect();
		expect(
			Math.abs(Math.min(...cards.map((c) => c.left)) - box.left)
		).toBeLessThan(1);
		expect(
			Math.abs(Math.max(...cards.map((c) => c.right)) - box.right)
		).toBeLessThan(1);
	});

	it('a table that is all its section holds keeps its cards off the sectionâ€™s border', async () => {
		await showReporting(
			{ Orders: orders },
			'{ "$.Orders": { "cards": true } }'
		);
		await expect.poll(() => table().classList.contains('au-cards')).toBe(true);
		const section = document.querySelector<HTMLElement>('.au-section.card')!;
		const card = table().querySelector<HTMLElement>('.details')!;
		const s = section.getBoundingClientRect();
		const c = card.getBoundingClientRect();
		expect(c.left - s.left).toBeGreaterThan(8);
		expect(s.right - c.right).toBeGreaterThan(8);
	});

	it('a small table at the top keeps Rows, Cards and Code, and only those; one inside a card has none', async () => {
		await showReporting(nested.slice(0, 3));
		const toolbar = () =>
			table().closest('.au-table-block')!.querySelector('.au-table-toolbar');
		await expect.poll(toolbar).toBeTruthy();
		expect(toolbar()!.querySelector('[role=group]')).toBeTruthy();
		expect(
			page.getByRole('button', { name: t('table.searchItems') }).query()
		).toBeNull();
		await modeButton(t('table.modeCards')).click();
		await expect.poll(headings).toEqual([]);
		const inner = table().querySelector('.au-detail .au-table-block');
		expect(inner).toBeTruthy();
		expect(inner!.querySelector('.au-table-toolbar')).toBeNull();
	});

	describe('side by side', () => {
		const cards = () => [
			...table().querySelectorAll(':scope > tbody > tr.au-detail')
		];
		/** Counts the cards on the first line: those as high up as the first. */
		const onFirstLine = () => {
			const top = cards()[0].getBoundingClientRect().top;
			return cards().filter(
				(c) => Math.abs(c.getBoundingClientRect().top - top) < 2
			).length;
		};
		const perRow = (n: number) =>
			JSON.stringify({ $: { cards: true, cardsPerRow: n } });

		it('as many on a line as cardsPerRow says, each as wide', async () => {
			await showReporting(nested, perRow(3));
			await expect.poll(() => cards().length).toBeGreaterThan(3);
			expect(onFirstLine()).toBe(3);
			const [a, b] = cards().map((c) => c.getBoundingClientRect().width);
			expect(Math.abs(a - b)).toBeLessThan(2);
			// A card shorter than the line's tallest keeps its fields together at the top.
			const fieldGaps = cards()
				.slice(0, 3)
				.map((c) => {
					const [first, second] = [
						...c.querySelectorAll('.details > [data-key]')
					].map((f) => f.getBoundingClientRect().top);
					return Math.round(second - first);
				});
			expect(new Set(fieldGaps).size).toBe(1);
		});

		it('each value stays inside its card, however narrow the card', async () => {
			const rows = [1, 2, 3, 4].map((i) => ({
				orderId: 10000 + i,
				createdAt: `2026-01-0${i}T01:00:00Z`,
				note: `Left at the back door${'-'.repeat(40)}`
			}));
			await showReporting(rows, perRow(3));
			await expect.poll(() => cards().length, { timeout: 5000 }).toBe(4);
			await page.viewport(900, 900);
			const spill = () =>
				cards().flatMap((c) => {
					const edge = c
						.querySelector('.details')!
						.getBoundingClientRect().right;
					return [...c.querySelectorAll('.detail-value')]
						.filter(
							(v) =>
								v.scrollWidth > v.clientWidth + 1
								|| v.getBoundingClientRect().right > edge + 1
						)
						.map((v) => v.textContent);
				});
			await expect.poll(spill, { timeout: 5000 }).toEqual([]);
			await page.viewport(1400, 1000);
		});

		it('fewer where the pane is too narrow for them', async () => {
			await showReporting(nested, perRow(6));
			await expect.poll(() => cards().length).toBeGreaterThan(3);
			await page.viewport(700, 900);
			await expect.poll(onFirstLine).toBeLessThan(6);
			expect(onFirstLine()).toBeGreaterThanOrEqual(1);
			await page.viewport(1400, 1000);
		});

		it('the reader’s count from the toolbar wins over the option and is written to it', async () => {
			const edits = await showReporting(orders, perRow(3));
			await expect.poll(() => cards().length).toBeGreaterThan(3);
			const box = page.getByRole('spinbutton', {
				name: t('table.cardsPerRow')
			});
			await expect.element(box).toHaveValue(3);
			await box.fill('2');
			await expect.poll(onFirstLine).toBe(2);
			await expect.poll(edits).toEqual([
				{
					pattern: '$',
					option: 'cardsPerRow',
					value: 2
				}
			]);
			await box.fill('1');
			await expect.poll(onFirstLine).toBe(1);
			await expect.poll(edits).toEqual([
				{
					pattern: '$',
					option: 'cardsPerRow',
					value: 1
				}
			]);
		});

		it('unset, as many on a line as fit, the box showing that count greyed', async () => {
			await showReporting(orders, '{ "$": { "cards": true } }');
			await expect.poll(() => cards().length).toBeGreaterThan(3);
			const box = page.getByRole('spinbutton', {
				name: t('table.cardsPerRow')
			});
			await expect.poll(onFirstLine).toBeGreaterThan(1);
			await expect.element(box).toHaveValue(null);
			await expect
				.poll(() => box.element().getAttribute('placeholder'))
				.toBe(String(onFirstLine()));
			// It follows the width.
			const wide = onFirstLine();
			await page.viewport(700, 900);
			await expect.poll(onFirstLine).toBeLessThan(wide);
			await expect
				.poll(() => box.element().getAttribute('placeholder'))
				.toBe(String(onFirstLine()));
			await page.viewport(1400, 1000);
		});

		it('the count box, emptied, waits for a number; left empty, as many as fit', async () => {
			const edits = await showReporting(orders, perRow(3));
			const box = page.getByRole('spinbutton', {
				name: t('table.cardsPerRow')
			});
			await expect.element(box).toHaveValue(3);
			await box.fill('');
			// On the way to another number: the cards stay as they are.
			expect(onFirstLine()).toBe(3);
			await userEvent.keyboard('2');
			await expect.poll(onFirstLine).toBe(2);
			// The arrow keys step it, with no spin buttons on screen.
			await userEvent.keyboard('{ArrowUp}');
			await expect.poll(onFirstLine).toBe(3);
			await box.fill('');
			box.element().blur();
			await expect.element(box).toHaveValue(null);
			await expect.poll(onFirstLine).toBeGreaterThan(3);
			await expect
				.poll(edits)
				.toEqual([{ pattern: '$', option: 'cardsPerRow', value: undefined }]);
		});

		it('ignored without cards', async () => {
			await showReporting(nested, '{ "$": { "cardsPerRow": 3 } }');
			await expect.poll(() => headings().length).toBeGreaterThan(3);
			expect(table().classList).not.toContain('au-cards-grid');
		});

		it('a card carries its checkbox while picking', async () => {
			await showReporting(nested, perRow(2));
			await fromMore(t('table.selectItems'));
			await expect
				.poll(() => cards()[0].querySelector('.card-corner input'))
				.toBeTruthy();
			await userEvent.click(cards()[1].querySelector('.card-corner input')!);
			await expect.poll(() => cards()[1].classList).toContain('au-selected');
		});
	});

	describe('chips', () => {
		const tags = Array.from({ length: 40 }, (_, i) => `tag-number-${i}`);
		const rows = [
			{ id: 1, tags },
			{ id: 2, tags }
		];
		const wrap = async () => {
			await expect.poll(() => table().querySelector('.chips')).toBeTruthy();
			return getComputedStyle(table().querySelector('.chips')!).whiteSpace;
		};
		it('in a card wrap within it', async () => {
			await showReporting(rows, '{ "$": { "cards": true } }');
			expect(await wrap()).toBe('normal');
		});
		it('in a row’s cell stay on one line', async () => {
			// A short list: a long one shows in a cell as a count, not as chips.
			const few = ['red', 'green', 'blue'];
			await showReporting([
				{ id: 1, tags: few },
				{ id: 2, tags: few }
			]);
			expect(await wrap()).toBe('nowrap');
		});
	});

	it('Show all columns ends them too, and keeps a detail chosen before', async () => {
		await showReporting(orders);
		await openColumnsPanel();
		await panelBelow('Status').click();
		await modeButton(t('table.modeCards')).click();
		await expect.poll(headings).toEqual([]);
		await page
			.getByRole('button', { name: t('menu.showAllColumns'), exact: true })
			.click();
		await expect.poll(headings).toContain('city');
		expect(headings()).not.toContain('status');
		expect(detailKeys()[0]).toEqual(['status']);
	});

	it('the keyboard reaches the Cards button and a column’s', async () => {
		await showReporting(orders);
		modeButton(t('table.modeCards')).element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(headings).toEqual([]);
		modeButton(t('table.modeTable')).element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(headings).toContain('status');
		chooser().element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(sidePanel).toBeTruthy();
		// The panel's buttons are buttons: Tab reaches them, Enter presses.
		panelBelow('ID').element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(headings).not.toContain('id');
	});

	it('a table inside a card opens its own menu, and only that', async () => {
		await showReporting(nested);
		await modeButton(t('table.modeCards')).click();
		await expect.poll(headings).toEqual([]);
		const innerHeading = () =>
			table().querySelector('.au-detail .au-table th[data-key]');
		await expect.poll(innerHeading).toBeTruthy();
		rightClick(innerHeading()!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(document.querySelectorAll('[role=menu]').length).toBe(1);
	});
});
