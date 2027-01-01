import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import Preview from '../Preview.svelte';
import {
	heading,
	auiOf,
	openPanelGroup,
	openSettings,
	panelChoices,
	panelClick,
	renderView,
	rightClick,
	settingsPanel,
	show,
	showReporting
} from '../table-testing';

const companies = [
	{
		name: 'Acme',
		departments: [
			{
				name: 'Platform',
				projects: [
					{ name: 'Core', budget: 10 },
					{ name: 'Search', budget: 20 }
				]
			},
			{ name: 'Sales', projects: [{ name: 'Leads', budget: 5 }] }
		]
	},
	{
		name: 'Beta',
		departments: [{ name: 'Ops', projects: [{ name: 'Pager', budget: 7 }] }]
	}
];

/** Reads the table's headings, as written. */
const headings = () =>
	[...document.querySelectorAll('.au-table th.au-th')].map((th) =>
		th.querySelector('.au-th-sort')?.textContent?.trim()
	);
/** Reads a column's cells, top to bottom. */
const column = (key: string) =>
	[
		...document.querySelectorAll(`.au-table tbody .au-td[data-key="${key}"]`)
	].map((td) => td.textContent?.trim());
/** Reads the line above a split table: its label, then each list. */
const splitLine = () =>
	[...document.querySelectorAll('.au-split-line li')].map((li) =>
		li.textContent?.trim()
	);

/** Finds the line above a split table, which names the lists it was split along. */
const splitNav = () =>
	page.getByRole('navigation', { name: t('table.splitItems') });

/** Splits a column's lists into rows, from its menu. */
async function split(label: string) {
	rightClick(heading(label));
	await page
		.getByRole('menuitemradio', { name: t('table.splitItems') })
		.click();
}

describe('a table split into rows', () => {
	it('names its items by the title option of a list at the top of the file', async () => {
		await show(
			[
				{ name: 'Ann', ref: 'A-1', lines: [{ sku: 'a' }] },
				{ name: 'Bob', ref: 'B-2', lines: [{ sku: 'b' }] }
			],
			auiOf('{ "$": { "unnest": ["lines"], "title": "ref" } }')
		);
		await expect.poll(() => column('Top level')).toEqual(['A-1', 'B-2']);
	});

	it('says how many items have no row, as their list is empty', async () => {
		await show([...companies, { name: 'Gamma', departments: [] }]);
		await split('Departments');
		const line = () => document.querySelector('.au-split-line')?.textContent;
		await expect
			.poll(line)
			.toContain(
				t('table.splitWithout', { count: 1, n: '1', list: 'departments' })
			);
		await split('Projects');
		await expect.poll(splitLine).toHaveLength(3);
		expect(line()).toContain(
			t('table.splitWithout', { count: 1, n: '1', list: 'departments' })
		);
	});

	it('makes a row of each object of a column’s lists, beside what it sat in', async () => {
		const edits = await showReporting(companies);
		await split('Departments');
		await expect
			.poll(headings)
			.toEqual([t('structure.topLevel'), 'Name', 'Projects']);
		expect(column('Top level')).toEqual(['Acme', 'Acme', 'Beta']);
		expect(column('name')).toEqual(['Platform', 'Sales', 'Ops']);

		await split('Projects');
		await expect
			.poll(headings)
			.toEqual([t('structure.topLevel'), 'Departments', 'Name', 'Budget']);
		expect(column('departments')).toEqual([
			'Platform',
			'Platform',
			'Sales',
			'Ops'
		]);
		expect(splitLine()).toEqual([
			t('structure.topLevel'),
			'departments',
			'projects'
		]);
		// Save view keeps it, as the lists to split along.
		expect(edits()).toContainEqual({
			pattern: '$',
			option: 'unnest',
			value: ['departments', 'projects']
		});

		// Each list but the last goes back to a row per item of it.
		await splitNav().getByRole('button', { name: 'departments' }).click();
		await expect
			.poll(headings)
			.toEqual([t('structure.topLevel'), 'Name', 'Projects']);
		await splitNav()
			.getByRole('button', { name: t('structure.topLevel') })
			.click();
		await expect.poll(headings).toEqual(['Name', 'Departments']);
		expect(document.querySelector('.au-split-line')).toBeNull();
	});

	it('opens split where the options say, and offers no split of a column of plain values', async () => {
		await show(companies, auiOf('{ "$": { "unnest": ["departments"] } }'));
		await expect
			.poll(headings)
			.toEqual([t('structure.topLevel'), 'Name', 'Projects']);
		rightClick(heading('Name'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(
			page.getByRole('menuitemradio', { name: t('table.splitItems') }).query()
		).toBeNull();
	});

	it('points each cell at its place in the file: a parent column at the parent', async () => {
		await page.viewport(1400, 1000);
		await renderView(Preview, {
			value: { companies },
			auiOptions: auiOf('{ "$.companies": { "unnest": ["departments"] } }'),
			markPaths: true
		});
		const pathOf = (key: string, row: number) =>
			JSON.parse(
				document.querySelectorAll<HTMLElement>(
					`.au-table tbody .au-td[data-key="${key}"]`
				)[row]?.dataset.path ?? 'null'
			);
		await expect
			.poll(() => pathOf('name', 2))
			.toEqual(['companies', 1, 'departments', 0, 'name']);
		// Named by the key the table sits under, not "Top level".
		expect(pathOf('companies', 2)).toEqual(['companies', 1]);
	});

	/** Picks **Redacted** for a column's mask, from its settings. */
	async function mask(key: string) {
		await openSettings(
			document.querySelector(`.au-table th[data-key="${key}"]`)!
		);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
	}

	it('hides a column masked from its menu, by the field’s name in the file', async () => {
		const edits = await showReporting(
			companies,
			'{ "$": { "unnest": ["departments", "projects"] } }'
		);
		await mask('budget');
		await expect
			.poll(() => new Set(column('budget')))
			.toEqual(new Set([REDACTED]));
		expect(edits()).toContainEqual({
			pattern: 'budget',
			option: 'mask',
			value: 'redact'
		});
	});

	it('offers no mask on a column that names what a row sat in', async () => {
		await showReporting(
			companies,
			'{ "$": { "unnest": ["departments", "projects"] } }'
		);
		const groups = () =>
			[...settingsPanel()!.querySelectorAll('.summary .name')].map((n) =>
				n.textContent?.trim()
			);
		await openSettings(heading('Budget'));
		await expect.poll(groups).toContain(t('menu.mask'));
		await openSettings(heading('Departments'));
		await expect
			.poll(() => settingsPanel()?.getAttribute('aria-label'))
			.toContain('Departments');
		await expect.poll(groups).toContain(t('menu.format'));
		expect(groups()).not.toContain(t('menu.mask'));
	});

	it('hides one whose name reads as a path, at its place in the lists', async () => {
		const orders = [
			{ id: 1, lines: [{ 'unit.price': 5 }] },
			{ id: 2, lines: [{ 'unit.price': 6 }] }
		];
		const edits = await showReporting(
			orders,
			'{ "$": { "unnest": ["lines"] } }'
		);
		await mask('unit.price');
		await expect
			.poll(() => new Set(column('unit.price')))
			.toEqual(new Set([REDACTED]));
		expect(edits()).toContainEqual({
			pattern: '$[].lines[]["unit.price"]',
			option: 'mask',
			value: 'redact'
		});
		expect(panelChoices(t('menu.mask'))).toContainEqual(
			expect.stringMatching(`^${t('menu.maskRedact')}.*\\[x\\]$`)
		);
	});
});
