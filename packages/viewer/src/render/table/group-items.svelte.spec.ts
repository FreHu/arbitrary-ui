import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import { rightClick, showReporting } from '../table-testing';

// 14 items in the first group: enough for its table to show a toolbar.
const rows = Array.from({ length: 18 }, (_, i) => ({
	name: `item ${i}`,
	confidence: i < 14 ? 'high' : 'low',
	score: (i * 7) % 11
}));
const grouped = '{ "$": { "groupBy": "confidence" } }';

/** Finds the table a group's items open in: inside the groups' table. */
const itemsTable = () =>
	document.querySelector<HTMLElement>('.au-grouped ~ * table table');
/** Finds a heading of the group's items' table, by its column. */
const itemsHeading = (key: string) =>
	itemsTable()!.querySelector<HTMLElement>(
		`:scope > thead th[data-key="${key}"]`
	);
/** Finds the Rows, Cards or Code button in the toolbar of the group's items. */
const itemsModeButton = (name: string) =>
	page
		.getByRole('group', { name: t('table.showAs') })
		.nth(1)
		.getByRole('button', { name, exact: true });

/** Shows the rows grouped and opens the first group's items; gives the edits Save view would write. */
async function openFirstGroup() {
	const edits = await showReporting(rows, grouped);
	document.querySelector<HTMLElement>('.au-expand')!.click();
	await expect.poll(itemsTable).toBeTruthy();
	return edits;
}

describe("a group's items", () => {
	it('switch to cards from their own toolbar, kept out of Save view', async () => {
		const edits = await openFirstGroup();
		expect(itemsTable()!.classList).not.toContain('au-cards');

		await itemsModeButton(t('table.modeCards')).click();
		await expect
			.poll(() => itemsTable()!.classList.contains('au-cards'))
			.toBe(true);
		await expect
			.element(itemsModeButton(t('table.modeCards')))
			.toHaveAttribute('aria-pressed', 'true');
		expect(edits()).toEqual([]);

		await itemsModeButton(t('table.modeTable')).click();
		await expect
			.poll(() => itemsTable()!.classList.contains('au-cards'))
			.toBe(false);
	});

	it('sort by a heading of their own table', async () => {
		const edits = await openFirstGroup();
		await userEvent.click(itemsHeading('score')!.querySelector('button')!);
		await expect
			.poll(() => itemsHeading('score')!.getAttribute('aria-sort'))
			.toBe('ascending');
		expect(edits()).toEqual([]);
	});

	it('hide a column of their own table', async () => {
		const edits = await openFirstGroup();
		rightClick(itemsHeading('score')!);
		await page
			.getByRole('menuitemcheckbox', { name: t('menu.hide'), exact: true })
			.click();
		await expect.poll(() => itemsHeading('score')).toBeNull();
		expect(edits()).toEqual([]);
	});
});
