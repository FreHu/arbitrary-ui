// Alt+Enter goes to a value's place in the text, where the host shows one; in a field the key is the field's.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../render/layout.css';
import { rightClick } from '../render/table-testing';
import { editing } from './value-edits-testing';

const LONG = 'A long note that takes the row below the cell. '.repeat(6).trim();
const CSV = `sku,note\nA-1,${LONG}\nB-2,x\n`;
const JSON_TEXT = '{ "name": "Lamp", "sizes": [1, 2, 3], "n": 1 }';
const cell = (key: string, row = 0) =>
	document.querySelectorAll<HTMLElement>(`tbody .au-td[data-key="${key}"]`)[
		row
	];
const shown = (words: string) => () =>
	page.getByText(words, { exact: true }).first();

/** Shows `text` in a host that can go to a value's place in it. */
function jumping(text: string, name: string) {
	const showInSource = vi.fn();
	return {
		...editing(text, name, true, {}, undefined, { showInSource }),
		showInSource
	};
}

/** Opens each field, by what a reader does. */
const FIELDS: [string, string, string, () => Promise<void>][] = [
	[
		'a cell’s',
		CSV,
		'a.csv',
		async () => void (await userEvent.click(cell('sku')))
	],
	[
		'an object’s value’s',
		JSON_TEXT,
		'a.json',
		async () => void (await userEvent.click(shown('Lamp')()))
	],
	[
		'a list of numbers’',
		JSON_TEXT,
		'a.json',
		async () => {
			const list = () =>
				document.querySelector<HTMLElement>('[data-change*="sizes"]');
			await expect.poll(list).toBeTruthy();
			await userEvent.click(list()!);
		}
	],
	[
		'a text block’s',
		'One.\n\nTwo.\n',
		'a.md',
		async () => void (await userEvent.click(shown('One.')()))
	],
	[
		'a column’s name’s',
		CSV,
		'a.csv',
		async () => {
			await expect.poll(() => cell('sku')).toBeTruthy();
			rightClick(cell('sku'));
			await page
				.getByRole('menuitemradio', { name: t('table.renameColumn') })
				.click();
		}
	],
	[
		'a formula’s',
		CSV,
		'a.csv',
		async () => {
			await expect.poll(() => cell('sku')).toBeTruthy();
			rightClick(cell('sku'));
			await page
				.getByRole('menuitem', { name: t('formula.newColumn'), exact: true })
				.click();
			await page
				.getByRole('menuitem', {
					name: t('formula.startCustom', { column: 'SKU' })
				})
				.click();
		}
	],
	[
		'Find’s',
		CSV,
		'a.csv',
		async () => {
			await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		}
	]
];

describe('Alt+Enter', () => {
	it.each(FIELDS)('stays in %s field', async (_, text, name, open) => {
		const { showInSource } = jumping(text, name);
		await open();
		const typing = () =>
			document.activeElement?.matches(
				'input, textarea, [contenteditable=true]'
			);
		await expect.poll(typing).toBe(true);
		await userEvent.keyboard('{Alt>}{Enter}{/Alt}');
		expect(showInSource).not.toHaveBeenCalled();
	});

	it('starts a new line in a long text’s, where the host can go to the text', async () => {
		const { host, showInSource } = jumping(CSV, 'a.csv');
		await expect.poll(() => cell('note')).toBeTruthy();
		await userEvent.click(
			cell('note').querySelector('.au-open-below') ?? cell('note')
		);
		if (!document.querySelector('.rename.below'))
			await userEvent.click(page.getByText(LONG).last());
		await expect.poll(() => document.activeElement?.tagName).toBe('TEXTAREA');
		await userEvent.keyboard(
			'{Control>}{End}{/Control}{Alt>}{Enter}{/Alt}more{Enter}'
		);
		await expect.poll(() => host.text).toContain(`${LONG}\nmore`);
		expect(showInSource).not.toHaveBeenCalled();
	});

	it('goes to the text from the table’s cell under the cursor', async () => {
		const { showInSource } = jumping(CSV, 'a.csv');
		await expect.poll(() => cell('sku', 1)).toBeTruthy();
		await userEvent.click(cell('sku', 1));
		await userEvent.keyboard('{Escape}{Alt>}{Enter}{/Alt}');
		await expect
			.poll(() => showInSource.mock.calls[0]?.[1])
			.toEqual([1, 'sku']);
	});
});
