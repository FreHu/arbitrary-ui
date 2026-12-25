// Another program writes the file while a field or a menu is open on it: the field goes on with its own
// value, wherever that is now, or closes and gives what was typed to copy. It never sits over another row.
// Which places are certain is value-edits.spec.ts's; these check that every field and menu asks.
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../render/layout.css';
import { watchCopies } from '../render/clipboard-testing';
import { heading, rightClick } from '../render/table-testing';
import { editing } from './value-edits-testing';

const CSV = 'sku,note\nA-1,aaa\nB-2,bbb\nC-3,ccc\n';
const ON_TOP = CSV.replace('A-1', 'N-0,new\nA-1');
const ITSELF = CSV.replace('bbb', 'xyz');

const rows = () => [
	...document.querySelectorAll<HTMLElement>('.au-table tbody .au-row')
];
const cell = (row: number, key: string) =>
	rows()[row]?.querySelector<HTMLElement>(`td[data-key="${key}"]`) ?? undefined;
const input = () =>
	document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
		'.rename .field'
	);
const lost = () => document.querySelector('.au-toast')?.textContent ?? '';

beforeEach(() => {
	for (const el of document.querySelectorAll('.au-toast')) el.remove();
});

/** Opens the note of row B-2 and types in it. */
async function typing(text = CSV) {
	const e = editing(text);
	await expect.poll(() => cell(1, 'note')).toBeTruthy();
	cell(1, 'note')!.click();
	await expect.poll(input).toBeTruthy();
	await userEvent.keyboard('mine');
	return e;
}

describe('a cell’s field', () => {
	it('stays on its row when one is added on top, with what is typed, and writes there', async () => {
		const { host, theirs } = await typing();
		theirs(ON_TOP);
		await expect.poll(() => cell(2, 'note')?.contains(input())).toBe(true);
		expect(rows()[2].textContent).toContain('B-2');
		expect(input()?.value).toBe('mine');
		expect(input()?.matches(':focus')).toBe(true);
		// The caret is where it was: typing goes on.
		await userEvent.keyboard('!{Enter}');
		await expect.poll(() => host.text).toBe(ON_TOP.replace('bbb', 'mine!'));
		expect(lost()).toBe('');
	});

	it.each([
		['its value changed', ITSELF],
		['its row was removed', CSV.replace('B-2,bbb\n', '')]
	])('closes when %s, and what was typed can be copied', async (_, text) => {
		const { host, theirs } = await typing();
		theirs(text);
		await expect.poll(lost).toContain(t('table.editLostTyped'));
		expect(input()).toBeNull();
		const copied = watchCopies();
		const copy = document.querySelector<HTMLElement>('.au-toast-action')!;
		expect(copy.textContent).toBe(t('table.editLostCopy'));
		copy.click();
		await expect.poll(() => copied.lastText()).toBe('mine');
		expect(host.text).toBe(text);
	});

	it('that nothing was typed in closes with no more than that', async () => {
		const { theirs } = editing(CSV);
		await expect.poll(() => cell(1, 'note')).toBeTruthy();
		cell(1, 'note')!.click();
		await expect.poll(input).toBeTruthy();
		theirs(ITSELF);
		await expect.poll(lost).toBe(t('table.editLost'));
		expect(input()).toBeNull();
	});

	it('of a long text, in the row below, goes on with its row', async () => {
		const long = '"two\nlines"';
		const { host, theirs } = await typing(CSV.replace('bbb', long));
		expect(input()?.tagName).toBe('TEXTAREA');
		const top = ON_TOP.replace('bbb', long);
		theirs(top);
		const below = () => input()?.closest('tr')?.previousElementSibling;
		await expect.poll(() => below()?.textContent).toContain('B-2');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(top.replace('two\nlines', 'mine'));
	});

	it('on a card goes on with its card', async () => {
		const { host, theirs } = editing(CSV, 'a.csv', true, {
			auiOptions: { $: { cards: true } }
		});
		const card = (sku: string) =>
			[...document.querySelectorAll<HTMLElement>('.au-detail')].find((c) =>
				c.textContent?.includes(sku)
			);
		await expect.poll(() => card('B-2')).toBeTruthy();
		card('B-2')!
			.querySelector<HTMLElement>('[data-key="note"] .detail-value')!
			.click();
		await expect.poll(input).toBeTruthy();
		await userEvent.keyboard('mine');
		theirs(ON_TOP);
		await expect.poll(() => card('B-2')?.contains(input())).toBe(true);
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(ON_TOP.replace('bbb', 'mine'));
	});
});

describe('a menu', () => {
	const choose = async (label: string) =>
		page.getByRole('menuitemradio', { name: label }).click();

	/** Opens the menu of row B-2. */
	const ofRow = async () => {
		const e = editing(CSV);
		await expect.poll(() => cell(1, 'sku')).toBeTruthy();
		rightClick(cell(1, 'sku')!);
		await expect
			.element(page.getByRole('menuitemradio', { name: t('table.deleteItem') }))
			.toBeVisible();
		return e;
	};

	it('of a row deletes the row it was opened on', async () => {
		const { host, theirs } = await ofRow();
		theirs(ON_TOP);
		await choose(t('table.deleteItem'));
		await expect.poll(() => host.text).toBe(ON_TOP.replace('B-2,bbb\n', ''));
	});

	it('of a row that changed deletes nothing, and says so', async () => {
		const { host, theirs } = await ofRow();
		theirs(ITSELF);
		await choose(t('table.deleteItem'));
		await expect.element(page.getByText(t('table.editStale'))).toBeVisible();
		expect(host.text).toBe(ITSELF);
	});

	it('renames the column it was opened on, and none that was renamed meanwhile', async () => {
		const { host, theirs } = editing(CSV);
		await expect.poll(() => cell(0, 'note')).toBeTruthy();
		rightClick(heading('Note'));
		await choose(t('table.renameColumn'));
		await expect.poll(input).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}remark');
		const text = CSV.replace('note', 'text');
		theirs(text);
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText(t('table.editStale'))).toBeVisible();
		expect(host.text).toBe(text);
		expect(input()?.value).toBe('remark');
	});
});

it('an object’s field in a list goes on with its item, or closes', async () => {
	const text = '{ "sizes": [\n"small",\n"large"\n], "name": "Lamp" }';
	const { host, theirs } = editing(text, 'lamp.json');
	const value = (word: string) =>
		[...document.querySelectorAll<HTMLElement>('[data-change]')].find((e) =>
			e.textContent?.includes(word)
		);
	await expect.poll(() => value('Lamp')).toBeTruthy();
	value('Lamp')!.click();
	await expect.poll(input).toBeTruthy();
	await userEvent.keyboard('Desk');
	const more = text.replace('"small"', '"tiny",\n"small"');
	theirs(more);
	await expect.poll(() => document.body.textContent).toContain('tiny');
	expect(input()?.value).toBe('Desk');
	theirs(more.replace('Lamp', 'Sofa'));
	await expect.poll(lost).toContain(t('table.editLostTyped'));
	expect(input()).toBeNull();
	expect(host.text).toContain('Sofa');
});

describe('markdown', () => {
	const MD = '# Stock\n\nOne.\n\nTwo.\n\n```csv #list\na\n1\n```\n';
	const proseField = () =>
		document.querySelector<HTMLElement>('.au-prose-field');
	const part = (words: string) =>
		[...document.querySelectorAll<HTMLElement>('.au-prose-editable')].find(
			(e) => e.textContent?.trim() === words
		);

	it('text typed in a paragraph goes on with it into another block', async () => {
		const { host, theirs } = editing(MD, 'a.md');
		await expect.poll(() => part('Two.')).toBeTruthy();
		part('Two.')!.click();
		await expect.poll(proseField).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}Mine.');
		// A table between the paragraphs parts the text in two blocks.
		const text = MD.replace('One.', 'One.\n\n| b |\n| - |\n| 1 |');
		theirs(text);
		await expect.poll(() => part('Two.')?.hidden).toBe(true);
		await expect.poll(() => proseField()?.textContent).toContain('Mine.');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect.poll(() => host.text).toBe(text.replace('Two.', 'Mine.'));
	});

	it('a block’s name typed over goes to that block', async () => {
		const { host, theirs } = editing(MD, 'a.md');
		const name = () => page.getByRole('textbox', { name: t('common.name') });
		await expect.element(name()).toHaveValue('list');
		await name().click();
		await userEvent.keyboard('{Control>}a{/Control}mine');
		const text = MD.replace('One.', 'One.\n\nMore.');
		theirs(text);
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(text.replace('#list', '#mine'));
	});
});
