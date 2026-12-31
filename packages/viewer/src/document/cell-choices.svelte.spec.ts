// How a text's cells are read, chosen from the view: a CSV's first line as its header or as data, a
// cell split into a list. Through Viewer.svelte, which reads the text again by the choice.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import '../render/layout.css';
import {
	auiOf,
	bodyRows,
	closeMenu,
	fromMore,
	heading,
	openHeadingMenu,
	rightClick,
	table
} from '../render/table-testing';
import { viewerDoc as doc } from './doc-testing';
import Viewer from '../Viewer.svelte';

/** Shows `text` as the file `name`; the edits Save view would write, read when asked. */
async function show(text: string, name: string, aui = '{}') {
	let edits: AuiEdit[] = [];
	await page.viewport(1400, 1000);
	await render(Viewer, {
		doc: doc(text, {
			name,
			auiOptions: auiOf(aui),
			savesView: true,
			saveView: (changed) => (edits = changed)
		})
	});
	await expect.poll(() => bodyRows().length).toBeGreaterThan(0);
	return () => edits;
}

const headings = () =>
	[...table().querySelectorAll('thead th[data-key]')].map((th) =>
		th.getAttribute('data-key')
	);
const cells = (key: string) =>
	[...table().querySelectorAll(`tbody .au-td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);
const header = (value: boolean | undefined) => ({
	pattern: '$',
	option: 'header',
	value
});
const sort = async (name: string) =>
	userEvent.click(heading(name).querySelector('button')!);

/** Store numbers over their counts: a header of plain numbers, read as data. */
const STORES = '101,102\n5,7\n3,9\n8,2\n6,6\n1,4\n2,2\n';
/** Text alone without a header: its first record is taken for one. */
const PEOPLE =
	'Ann,Brno\nBen,Vienna\nCleo,Graz\nDan,Linz\nEva,Prague\nFin,Oslo\nGil,Rome\n';

describe('the first line of a CSV', () => {
	it('names the columns from the strip that says it was read as data', async () => {
		const edits = await show(STORES, 'stores.csv');
		expect(headings()).toEqual(['column 1', 'column 2']);
		await page
			.getByRole('button', { name: t('document.useFirstLine') })
			.click();
		await expect.poll(headings).toEqual(['101', '102']);
		expect(document.querySelector('.au-no-header')).toBeNull();
		await expect.poll(edits).toEqual([header(true)]);
	});

	it('is the first item from the … menu, and the header again from the same line', async () => {
		const edits = await show(PEOPLE, 'people.csv');
		expect(headings()).toEqual(['Ann', 'Brno']);
		await fromMore(t('table.firstLineIsData'));
		await expect.poll(headings).toEqual(['column 1', 'column 2']);
		expect(cells('column 1')[0]).toBe('Ann');
		await expect.poll(edits).toEqual([header(false)]);
		// The reader said so: nothing to point out.
		expect(document.querySelector('.au-no-header')).toBeNull();
		await fromMore(t('table.firstLineIsData'));
		await expect.poll(headings).toEqual(['Ann', 'Brno']);
	});

	it('read the other way than the aui file says takes the option off, and back leaves it', async () => {
		const edits = await show(PEOPLE, 'people.csv', '{"$": {"header": false}}');
		expect(headings()).toEqual(['column 1', 'column 2']);
		await fromMore(t('table.firstLineIsData'));
		await expect.poll(headings).toEqual(['Ann', 'Brno']);
		await expect.poll(edits).toEqual([header(undefined)]);
	});

	it('read the other way keeps a sort already chosen, on the column under its new name', async () => {
		const edits = await show(STORES, 'stores.csv');
		await sort('Column 2');
		await expect.poll(() => cells('column 2')[0]).toBe('2');
		await page
			.getByRole('button', { name: t('document.useFirstLine') })
			.click();
		await expect
			.poll(() => heading('102').getAttribute('aria-sort'))
			.toBe('ascending');
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'sort',
			value: [{ by: '102', dir: 'asc' }]
		});
	});

	it('is in the right-click menu of a table too small for a toolbar', async () => {
		await show('Ann,Brno\nBen,Vienna\nCleo,Graz\n', 'people.csv');
		rightClick(bodyRows()[0].querySelector('.au-td')!);
		await page
			.getByRole('menuitemcheckbox', { name: t('table.firstLineIsData') })
			.click();
		await expect.poll(headings).toEqual(['column 1', 'column 2']);
	});

	it('is no choice of a JSON file', async () => {
		await show('[{"a": 1, "b": 2}, {"a": 2, "b": 3}]', 'data.json');
		rightClick(bodyRows()[0].querySelector('.au-td')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(document.querySelector('[role=menu]')!.textContent).not.toContain(
			t('table.firstLineIsData')
		);
		await closeMenu();
	});
});

describe('a column whose cells pack a list', () => {
	const TAGS = 'id,tags\n1,gift;priority\n2,priority\n3,gift;late\n';
	const split = t('menu.splitList', { separator: ';' });
	const line = () => page.getByRole('menuitemradio', { name: split });
	const chips = () =>
		table().querySelectorAll('tbody .au-td[data-key="tags"] .au-chip').length;

	it('is offered the split where it first fills far down the table', async () => {
		const rows = Array.from(
			{ length: 140 },
			(_, i) => `${i},${i < 120 ? '' : 'gift;priority'}`
		);
		await show(`id,tags\n${rows.join('\n')}\n`, 'orders.csv');
		await openHeadingMenu('Tags');
		await expect.element(line()).toBeVisible();
	});

	it('splits from its menu, and joins again from the same line', async () => {
		const edits = await show(TAGS, 'orders.csv');
		expect(cells('tags')[0]).toBe('gift;priority');
		await openHeadingMenu('Tags');
		await line().click();
		await expect.poll(chips).toBe(5);
		await expect
			.poll(edits)
			.toEqual([{ pattern: '$[].tags', option: 'separator', value: ';' }]);
		await openHeadingMenu('Tags');
		await expect.element(line()).toHaveAttribute('aria-checked', 'true');
		await line().click();
		await expect.poll(() => cells('tags')[0]).toBe('gift;priority');
	});

	it('the aui file splits is joined, its option taken off', async () => {
		const edits = await show(
			TAGS,
			'orders.csv',
			'{"tags": {"separator": ";"}}'
		);
		await expect.poll(chips).toBe(5);
		await openHeadingMenu('Tags');
		await line().click();
		await expect.poll(() => cells('tags')[0]).toBe('gift;priority');
		await expect
			.poll(edits)
			.toEqual([{ pattern: 'tags', option: 'separator', value: undefined }]);
	});

	it('splits in a markdown table', async () => {
		await show(
			'| id | tags |\n|---|---|\n| 1 | gift;priority |\n| 2 | a;b |\n',
			'orders.md'
		);
		await openHeadingMenu('tags');
		await line().click();
		await expect.poll(chips).toBe(4);
	});

	it.each([
		['JSON, which writes a list as one', 'orders.json', 'Tags'],
		['a column that packs none', 'orders.csv', 'ID']
	])('is not offered on %s', async (_, name, column) => {
		const json = '[{"id":1,"tags":"a;b"},{"id":2,"tags":"b;c"}]';
		await show(name.endsWith('json') ? json : TAGS, name);
		await openHeadingMenu(column);
		expect(line().query()).toBeNull();
		await closeMenu();
	});
});
