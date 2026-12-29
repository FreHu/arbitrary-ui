// Columns the app hides by itself, as few items fill them: the reader never hid them, so a copy of whole items takes
// them and the table's search finds in them. One the reader or the aui file hid stays out of both.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { watchCopies } from '../clipboard-testing';
import { useSaver } from '../download';
import {
	auiOf,
	bodyRows,
	fromMore,
	heading,
	rightClick,
	show,
	table
} from '../table-testing';
import '../layout.css';

/** Holds 60 orders, one refunded: Refund and Reason are filled in too few to show. */
const ORDERS = Array.from({ length: 60 }, (_, i) => ({
	order: i + 1,
	refund: i === 1 ? 5 : null,
	reason: i === 1 ? 'broken' : null,
	total: 100 + i,
	secret: `s${i}`
}));
const HIDDEN = auiOf('{ "secret": { "hidden": true } }');
const HEAD = 'Order,Refund,Reason,Total';

async function shown(options: AuiOptions = HIDDEN) {
	await show(ORDERS, options);
	expect(document.querySelector('th[data-key="refund"]')).toBe(null);
	const { copies, restore } = watchCopies();
	onTestFinished(restore);
	return () => copies.at(-1)?.text.replaceAll('\r', '').replace('\uFEFF', '');
}

/** Picks `choice` in the menu a right-click on the heading opens. */
async function choose(choice: string) {
	rightClick(heading('Order'));
	await page.getByRole('menuitemradio', { name: choice, exact: true }).click();
}

describe('a copy of whole items', () => {
	it('downloads with them, in the file’s order', async () => {
		await shown();
		let saved: Blob | undefined;
		onTestFinished(
			useSaver((_, data) => {
				saved = data;
				return Promise.resolve('saved');
			})
		);
		await choose(t('menu.download'));
		await expect.poll(() => saved).toBeTruthy();
		const lines = (await saved!.text()).replaceAll('\r', '').split('\n');
		expect(lines[0].replace('\uFEFF', '')).toBe(HEAD);
		expect(lines[2]).toBe('2,5,broken,101');
	});

	it.each([
		['CSV', '2,5,broken,101'],
		['TSV', '2\t5\tbroken\t101'],
		['Markdown', '| 2 | 5 | broken | 101 |'],
		['JSON', '"reason": "broken"'],
		['HTML', 'broken'],
		[t('table.copyMarkdownAsWritten'), '| 2 | 5 | broken | 101 |'],
		[t('common.table'), '2\t5\tbroken\t101']
	])(
		'has them as %s, and not the one an option hides',
		async (format, holds) => {
			const last = await shown();
			await choose(t('menu.copyItemsAs'));
			await page.getByRole('menuitem', { name: format }).first().click();
			await expect.poll(last).toContain(holds);
			expect(last()).not.toContain('s1');
		}
	);

	it('of a block of cells takes what was picked', async () => {
		const last = await shown();
		const cells = () =>
			bodyRows()[1].querySelectorAll<HTMLElement>('td[data-key]');
		// A drag from Order to Total, as the table hears one.
		for (const [type, i] of [
			['mousedown', 0],
			['mouseover', 1],
			['mouseup', 1]
		] as const)
			cells()[i].dispatchEvent(
				new MouseEvent(type, { bubbles: true, buttons: 1 })
			);
		table().focus();
		await userEvent.keyboard('{Control>}c{/Control}');
		await expect.poll(last).toBe('Order\tTotal\n2\t101\n');
	});

	it('of an item picked has them', async () => {
		const last = await shown();
		await fromMore(t('table.selectItems'));
		await userEvent.click(bodyRows()[1]);
		await userEvent.keyboard('{Control>}c{/Control}');
		await expect
			.poll(last)
			.toBe('Order\tRefund\tReason\tTotal\n2\t5\tbroken\t101\n');
	});

	it('leaves out one the reader hides', async () => {
		const last = await shown();
		rightClick(heading('Total'));
		await page
			.getByRole('menuitemcheckbox', { name: t('menu.hide'), exact: true })
			.click();
		await expect
			.poll(() => document.querySelector('th[data-key="total"]'))
			.toBe(null);
		await choose(t('menu.copyItemsAs'));
		await page.getByRole('menuitem', { name: 'CSV' }).click();
		await expect.poll(last).toMatch(/^Order,Refund,Reason\n/);
	});
});

describe('the table’s search', () => {
	const columns = () => page.getByRole('button', { name: /hidden/ });
	async function search(words: string) {
		await shown();
		await page.getByRole('button', { name: t('table.searchItems') }).click();
		await userEvent.keyboard(words);
	}
	const toolbar = () =>
		document.querySelector('.au-table-toolbar')?.textContent;

	it('finds in them, says that the match is in a hidden column, and keeps the button that lists them', async () => {
		await search('broken');
		await expect.poll(() => bodyRows().length).toBe(1);
		await expect
			.poll(toolbar)
			.toContain(t('table.searchHidden', { count: 1, n: '1' }));
		await expect.element(columns()).toBeVisible();
	});

	it('says nothing of them where the match shows, and keeps the button where nothing matches', async () => {
		await search('101');
		await expect.poll(() => bodyRows().length).toBe(1);
		expect(toolbar()).not.toContain(
			t('table.searchHidden', { count: 1, n: '1' })
		);
		await userEvent.keyboard('{Control>}a{/Control}s1');
		await expect.poll(() => document.querySelector('.no-matches')).toBeTruthy();
		await expect.element(columns()).toBeVisible();
	});
});
