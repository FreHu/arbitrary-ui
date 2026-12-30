// Notes on a table's items and values: written from a value's menu, kept in the aui file by each item's
// key, shown as a mark with the note on hover.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import ValueViewer from '../../ValueViewer.svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	auiOf,
	closeMenu,
	menuLines,
	renderOnce,
	rightClick,
	settled,
	show
} from '../table-testing';

const people = [
	{ name: 'Ann', id: 'E1', salary: 3000 },
	{ name: 'Bob', id: 'E2', salary: 3100 }
];

/** Right-clicks the cell of the item \`id\` in the column \`key\`, and waits for the menu. */
async function cellMenu(id: string, key: string) {
	const row = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
		r.querySelector(`.au-td[data-key="id"]`)?.textContent?.includes(id)
	);
	rightClick(row!.querySelector(`.au-td[data-key="${key}"]`)!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
}

/** Types \`text\` into the open note box and keeps it with Enter. */
async function write(text: string) {
	const box = page.getByRole('dialog').getByRole('textbox');
	await expect.element(box).toBeVisible();
	await userEvent.fill(box, text);
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => document.querySelector('.au-note-editor')).toBeNull();
}

const marks = () => [...document.querySelectorAll('.au-note-mark')];

describe('notes on items and values', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(
			people,
			auiOf('{ "$": { "notes": { "E2": "Left in October." } } }'),
			undefined,
			{
				onviewedits: (e) => (edits = e)
			}
		)
	);

	it('a note from the aui file shows as a mark on the item’s key, its text on hover', async () => {
		await expect.poll(() => marks().length).toBe(1);
		const cell = marks()[0].closest('.au-td')!;
		expect(cell.getAttribute('data-key')).toBe('id');
		expect(cell.textContent).toContain('E2');
	});

	it('a note on a value, written from its menu, is kept by the item’s key for Save view', async () => {
		await cellMenu('E1', 'salary');
		await userEvent.click(
			page.getByRole('menuitemradio', { name: t('notes.onThisValue') })
		);
		await write('Corrected by hand.');
		await expect.poll(() => marks().length).toBe(2);
		expect(edits).toEqual([
			{
				pattern: '$',
				option: 'notes',
				value: {
					E2: 'Left in October.',
					E1: { salary: 'Corrected by hand.' }
				}
			}
		]);
	});

	it('a note on the item sits beside the value’s, and empty text takes a note away', async () => {
		await cellMenu('E1', 'name');
		await userEvent.click(
			page.getByRole('menuitemradio', { name: t('notes.onThisItem') })
		);
		await write('Test record.');
		expect(edits[0].value).toEqual({
			E2: 'Left in October.',
			E1: { id: 'Test record.', salary: 'Corrected by hand.' }
		});
		await cellMenu('E2', 'name');
		await userEvent.click(
			page.getByRole('menuitemradio', {
				name: t('notes.onThisItem'),
				checked: true
			})
		);
		await write('');
		expect(edits[0].value).toEqual({
			E1: { id: 'Test record.', salary: 'Corrected by hand.' }
		});
	});
});

describe('a table without a key', () => {
	it('takes no notes, and its menu says why', async () => {
		const rows = [
			{ team: 'A', size: 1 },
			{ team: 'A', size: 1 },
			{ team: 'B', size: 2 }
		];
		await show(rows, {}, undefined, {
			onviewedits: () => {}
		});
		await expect
			.poll(() =>
				document.querySelector('.au-table tbody .au-td[data-key="team"]')
			)
			.toBeTruthy();
		rightClick(
			document.querySelector('.au-table tbody .au-td[data-key="team"]')!
		);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		// The reason sits under the Note line's buttons, which menuLines doesn't read.
		expect(document.querySelector('[role=menu]')?.textContent).toContain(
			t('notes.noKey')
		);
		await closeMenu();
	});
});

describe('notes on an exported page', () => {
	it('show as on the app’s page, read from the options the page carries, with no way to write one', async () => {
		await render(ValueViewer, {
			value: people,
			settings: {
				auiOptions: auiOf('{ "$": { "notes": { "E2": "Left in October." } } }'),
				format: { locale: 'en-US', timeZone: 'UTC' },
				theme: '',
				css: '',
				language: 'en'
			}
		});
		await expect.poll(() => marks().length).toBe(1);
		rightClick(
			document.querySelector('.au-table tbody .au-td[data-key="salary"]')!
		);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		expect(menuLines().join('\n')).not.toContain(t('notes.onThisValue'));
		await closeMenu();
	});
});
