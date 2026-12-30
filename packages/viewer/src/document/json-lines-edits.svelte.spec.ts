// Values of JSON lines changed in place, while another program adds lines to the file: each change stays on its
// record and its field. Which characters change is core's edit-json-lines.spec.ts.
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../render/layout.css';
import { rightClick } from '../render/table-testing';
import { editing } from './value-edits-testing';

const LINES =
	'{"id":1,"from":"Oslo","to":"Brno"}\r\n\r\n{"id":2,"from":"Brno","to":"Brno"}\r\n{"id":3,"from":"Wien"}\r\n';
const ADDED = `${LINES}{"id":4,"from":"Brno","to":"Brno"}\r\n`;

const cell = (row: number, key: string) =>
	document
		.querySelectorAll<HTMLElement>('.au-table tbody .au-row')
		[row]?.querySelector<HTMLElement>(`.au-td[data-key="${key}"]`) ?? undefined;
const input = () => document.querySelector<HTMLInputElement>('.rename .field');
const said = () =>
	[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;
const lost = () => document.querySelector('.au-toast')?.textContent ?? '';
const undo = () => userEvent.keyboard('{Control>}z{/Control}');

beforeEach(() => {
	for (const el of document.querySelectorAll('.au-toast')) el.remove();
});

/** Opens the field of a cell and types `to` in place of what it holds. */
async function type(row: number, key: string, to: string) {
	await expect.poll(() => cell(row, key)).toBeTruthy();
	cell(row, key)!.click();
	await expect.poll(input).toBeTruthy();
	await userEvent.keyboard(to);
}

describe('a value of JSON lines', () => {
	it('is changed, one a record leaves out is added, and Ctrl+Z takes each back', async () => {
		const { host } = editing(LINES, 'a.ndjson');
		await type(1, 'to', 'Praha{Enter}');
		const changed = LINES.replace(
			'"to":"Brno"}\r\n{"id":3',
			'"to":"Praha"}\r\n{"id":3'
		);
		await expect.poll(() => host.text).toBe(changed);
		await expect.poll(input).toBeNull();
		await type(2, 'to', 'Graz{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(changed.replace('"Wien"', '"Wien","to":"Graz"'));
		await expect.poll(input).toBeNull();
		await undo();
		await expect.poll(() => host.text).toBe(changed);
		await undo();
		await expect.poll(() => host.text).toBe(LINES);
	});

	it('is written on its record where lines are added while its field is open, and Ctrl+Z leaves those', async () => {
		const { host, theirs } = editing(LINES, 'a.ndjson');
		// The same text stands in the field beside it, and in the line added.
		await type(1, 'to', 'mine');
		theirs(ADDED);
		await expect.poll(() => cell(3, 'id')).toBeTruthy();
		expect(cell(1, 'to')!.contains(input())).toBe(true);
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(
				ADDED.replace('"to":"Brno"}\r\n{"id":3', '"to":"mine"}\r\n{"id":3')
			);
		await expect.poll(input).toBeNull();
		await undo();
		await expect.poll(() => host.text).toBe(ADDED);
	});

	it('is not written where its place holds another field of the record now', async () => {
		const { host, theirs } = editing(LINES, 'a.ndjson');
		await type(0, 'to', 'mine');
		const renamed = LINES.replace(
			'"to":"Brno"}\r\n\r\n',
			'"by":"Brno"}\r\n\r\n'
		);
		theirs(renamed);
		await expect.poll(lost).toContain(t('table.editLostTyped'));
		expect(input()).toBeNull();
		expect(host.text).toBe(renamed);
	});

	it('says why it can’t be changed on a line that isn’t JSON', async () => {
		const { changes } = editing(
			'{"id":1,"message":"up"}\n{"id":2,"message":"on"}\nstray\n{"id":3}\n{"id":4}\n{"id":5,"mess',
			'a.ndjson'
		);
		await expect.poll(() => cell(2, 'message')).toBeTruthy();
		cell(2, 'message')!.click();
		await expect.poll(said).toBe(t('table.editPlace'));
		expect(input()).toBeNull();
		expect(changes).toEqual([]);
	});

	it('stays locked where a mask hides it', async () => {
		const { changes } = editing(LINES, 'a.ndjson', true, {
			auiOptions: { from: { mask: 'redact' } }
		});
		await expect.poll(() => cell(0, 'from')).toBeTruthy();
		cell(0, 'from')!.click();
		await expect.poll(said).toBe(t('value.editMasked'));
		expect(input()).toBeNull();
		expect(changes).toEqual([]);
	});
});

it('JSON lines offer neither Add item nor Delete item', async () => {
	editing(LINES, 'a.ndjson');
	await expect.poll(() => cell(0, 'id')).toBeTruthy();
	expect(
		page.getByRole('button', { name: t('table.addItem') }).elements()
	).toEqual([]);
	rightClick(cell(0, 'id')!);
	await expect.poll(() => document.querySelector('.au-menu')).toBeTruthy();
	expect(
		page.getByRole('menuitemradio', { name: t('table.deleteItem') }).elements()
	).toEqual([]);
});
