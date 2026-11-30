// A column's menu sets how its values read: digits and scale, what an unclear value means, text style,
// the code's language, the colors' range, and the column that names the items. Each goes to Save view.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	closeMenu,
	heading,
	menuLines,
	renderOnce,
	rightClick,
	settled,
	show,
	table
} from './table-testing';

const jobs = [
	{
		name: 'build',
		duration: 90,
		started: '2024-03-05T14:30:00',
		cost: 12.5,
		style: 'body { color: red }'
	},
	{
		name: 'test',
		duration: 30,
		started: '2024-03-05T15:00:00',
		cost: 4,
		style: 'p { margin: 0 }'
	}
];

/** Lists the column's cells as shown, top to bottom. */
const cells = (key: string) =>
	[...table().querySelectorAll(`tbody td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

/** Right-clicks the heading of `label`'s column and waits for its menu. */
async function headingMenu(label: string) {
	rightClick(heading(label));
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
}

/** Opens the menu's group named `name`. */
const openGroup = (name: string) =>
	userEvent.click(page.getByRole('menuitem', { name }));

/** Clicks the choice `name` on a line of choices. */
const choose = (name: string) =>
	userEvent.click(page.getByRole('menuitemradio', { name, exact: true }));

describe('settings in a column’s menu', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(jobs, {}, undefined, { onviewedits: (e) => (edits = e) })
	);

	it('Number sets the decimals, each choice showing the value so on hover', async () => {
		await headingMenu('Cost');
		await openGroup(t('menu.number'));
		const two = page.getByRole('menuitemradio', { name: '2', exact: true });
		await expect.element(two).toBeVisible();
		await choose('2');
		await expect.poll(() => cells('cost')).toEqual(['12.50', '4.00']);
		expect(edits).toContainEqual({
			pattern: '$[].cost',
			option: 'decimals',
			value: 2
		});
	});

	it('a duration without a unit offers its units, and picking one shows the durations', async () => {
		await headingMenu('Duration');
		expect(menuLines().some((l) => l.startsWith(t('menu.unit')))).toBe(true);
		await choose('min');
		await settled();
		await expect.poll(() => cells('duration')).toEqual(['1.5 h', '30 min']);
		expect(edits).toContainEqual({
			pattern: '$[].duration',
			option: 'sourceUnit',
			value: 'min'
		});
	});

	it('a time without a zone offers UTC, and picking it makes the times moments', async () => {
		await headingMenu('Started');
		await choose('UTC');
		expect(edits).toContainEqual({
			pattern: '$[].started',
			option: 'sourceZone',
			value: 'UTC'
		});
		// Settled, the line stays so it can be changed back.
		await headingMenu('Started');
		// A line with a note lists its choices on the lines under its label.
		const lines = menuLines();
		const at = lines.indexOf(`${t('menu.writtenInZone')}:`);
		expect(lines[at + 1]).toBe('  UTC [x]');
		await closeMenu();
	});

	it('Text styles the column, and the menu stays open for the next style', async () => {
		await headingMenu('Name');
		await openGroup(t('menu.text'));
		await choose(t('menu.textBold'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		await choose(t('menu.textItalic'));
		expect(edits).toContainEqual({
			pattern: '$[].name',
			option: 'text',
			value: ['bold', 'italic']
		});
		await closeMenu();
	});

	it('under Code, the language can be named', async () => {
		await headingMenu('Style');
		await openGroup(t('menu.format'));
		await userEvent.click(
			page.getByRole('menuitemcheckbox', {
				name: new RegExp(`^${t('menu.formatName', { format: 'code' })}`)
			})
		);
		await headingMenu('Style');
		await openGroup(t('menu.format'));
		await choose('CSS');
		expect(edits).toContainEqual({
			pattern: '$[].style',
			option: 'language',
			value: 'css'
		});
	});

	it('Names the items writes the table’s title', async () => {
		await headingMenu('Name');
		await userEvent.click(
			page.getByRole('menuitemcheckbox', { name: t('menu.namesItems') })
		);
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'title',
			value: 'name'
		});
	});

	it('with a color scale on, the colors’ range is typed beside it', async () => {
		await headingMenu('Cost');
		await choose(t('menu.colorShade'));
		await headingMenu('Cost');
		const field = page.getByRole('textbox', { name: t('menu.colorRange') });
		await userEvent.fill(field, '0 – 20');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => edits)
			.toContainEqual({ pattern: '$[].cost', option: 'range', value: [0, 20] });
	});
});

describe('naming and describing a column', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(jobs, {}, undefined, { onviewedits: (e) => (edits = e) })
	);

	it('Rename turns the heading into a field, and Enter keeps the new name', async () => {
		await headingMenu('Cost');
		await userEvent.click(
			page.getByRole('menuitemcheckbox', { name: t('menu.rename') })
		);
		const field = page.getByRole('textbox', {
			name: t('menu.renameLabel', { column: 'Cost' })
		});
		await expect.element(field).toHaveFocus();
		await userEvent.fill(field, 'Price');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => heading('Price').textContent).toContain('Price');
		expect(edits).toContainEqual({
			pattern: '$[].cost',
			option: 'label',
			value: 'Price'
		});
	});

	it('F2 on a heading renames it too', async () => {
		heading('Name').querySelector<HTMLButtonElement>('.au-th-sort')!.focus();
		await userEvent.keyboard('{F2}');
		await expect
			.element(
				page.getByRole('textbox', {
					name: t('menu.renameLabel', { column: 'Name' })
				})
			)
			.toHaveFocus();
		await userEvent.keyboard('{Escape}');
	});

	it('Describe writes what the column means', async () => {
		await headingMenu('Price');
		await userEvent.click(
			page.getByRole('menuitemcheckbox', { name: t('menu.describe') })
		);
		const box = page.getByRole('dialog').getByRole('textbox');
		await userEvent.fill(box, 'Before tax.');
		await userEvent.keyboard('{Enter}');
		expect(edits).toContainEqual({
			pattern: '$[].cost',
			option: 'description',
			value: 'Before tax.'
		});
	});
});
