// While an input method composes a word (Japanese, Chinese, Korean), Enter accepts the word, Esc drops
// it and the arrows move in its list: no field, popup or panel acts on them. The same key once the
// word is in does what it does.
import { tick } from 'svelte';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { shapeOfValues } from '@arbitrary-ui/core/infer/formula/shapes';
import type { RecordShape } from '@arbitrary-ui/core/infer/formula/shapes';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { editing } from '../document/value-edits-testing';
import GoToMenu from './diagram/GoToMenu.svelte';
import FormulaInput from './formula/FormulaInput.svelte';
import { liveMarkdown } from './markdown/live-markdown';
import DateField from './table/DateField.svelte';
import Preview from './Preview.svelte';
import {
	heading,
	openHeadingMenu,
	openSettings,
	rightClick,
	settingsPanel,
	settled,
	show,
	table
} from './table-testing';
import './layout.css';

function key(el: Element, name: string, composing: boolean) {
	el.dispatchEvent(
		new KeyboardEvent('keydown', {
			key: name,
			isComposing: composing,
			bubbles: true,
			cancelable: true
		})
	);
}
/** Presses a key as an input method does while it composes a word, and lets the page follow. */
async function compose(el: Element, name = 'Enter') {
	key(el, name, true);
	await tick();
}
/** Presses a key as the reader does. */
const press = (el: Element, name = 'Enter') => key(el, name, false);

const orders = [
	{ id: 1, status: 'paid', qty: 2 },
	{ id: 2, status: 'refunded', qty: 3 }
];

const statusFilter = () =>
	page.getByRole('dialog', { name: t('filter.title', { column: 'Status' }) });

async function openFilter() {
	await userEvent.click(heading('Status').querySelector('.au-th-filter')!);
	await expect.element(statusFilter()).toBeVisible();
}

describe('a key an input method takes', () => {
	it('leaves a column’s filter open, and a value’s new name in it being typed', async () => {
		let edits: AuiEdit[] = [];
		await show(orders, {}, undefined, { onviewedits: (e) => (edits = e) });
		await openFilter();
		await userEvent.click(
			page.getByRole('button', {
				name: t('filter.renameValue', { value: 'paid' })
			})
		);
		const rename = page.getByRole('textbox', {
			name: t('common.newNameFor', { name: 'paid' })
		});
		await userEvent.fill(rename, 'Settled');
		const field = rename.element();
		await compose(field);
		await compose(field, 'Escape');
		expect(field.isConnected).toBe(true);
		expect(edits).toEqual([]);
		press(field);
		await expect
			.poll(() => edits)
			.toContainEqual(
				expect.objectContaining({
					option: 'values',
					value: { paid: 'Settled' }
				})
			);
		const inside = statusFilter().element().querySelector('input')!;
		await compose(inside);
		await compose(inside, 'Escape');
		await expect.element(statusFilter()).toBeVisible();
		press(inside);
		await expect.element(statusFilter()).not.toBeInTheDocument();
	});

	it('takes no suggestion in the formula box and submits nothing', async () => {
		const onsubmit = vi.fn();
		const row = shapeOfValues([{ customer: 'Ann' }]) as RecordShape;
		await render(FormulaInput, { value: '', row, onsubmit });
		const box = page.getByRole('combobox', { name: t('formula.label') });
		await userEvent.click(box);
		await userEvent.keyboard('cu');
		await expect.element(page.getByRole('option').first()).toBeVisible();
		await compose(box.element());
		await compose(box.element(), 'Tab');
		await compose(box.element(), 'Escape');
		await expect.element(box).toHaveValue('cu');
		await expect.element(page.getByRole('option').first()).toBeVisible();
		press(box.element());
		await expect.element(box).toHaveValue('customer');
		await compose(box.element());
		expect(onsubmit).not.toHaveBeenCalled();
		press(box.element());
		expect(onsubmit).toHaveBeenCalledExactlyOnceWith('customer');
	});

	it('keeps a formula’s name in its field', async () => {
		await show(orders);
		await openHeadingMenu('Qty');
		await page
			.getByRole('menuitem', { name: t('formula.newColumn'), exact: true })
			.click();
		await page.getByRole('menuitem', { name: t('formula.startTimes') }).click();
		const name = page.getByRole('combobox', { name: t('formula.nameLabel') });
		const before = (name.element() as HTMLInputElement).value;
		await userEvent.fill(name, 'Doubled');
		await compose(name.element());
		await compose(name.element(), 'Escape');
		await expect.element(name).toHaveValue('Doubled');
		await expect.element(name).toHaveFocus();
		expect(table().textContent).toContain(before);
		press(name.element());
		await expect.poll(() => heading('Doubled')).toBeTruthy();
	});

	it('keeps a note being written', async () => {
		await show(
			[
				{ id: 'E1', salary: 3000 },
				{ id: 'E2', salary: 3100 }
			],
			{},
			undefined,
			{ onviewedits: () => {} }
		);
		rightClick(table().querySelector('tbody .au-td[data-key="salary"]')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		await userEvent.click(
			page.getByRole('menuitemradio', { name: t('notes.onThisValue') })
		);
		const box = page.getByRole('dialog').getByRole('textbox');
		await userEvent.fill(box, 'Corrected by hand.');
		const note = box.element();
		await compose(note);
		await compose(note, 'Escape');
		expect(note.isConnected).toBe(true);
		press(note);
		await expect.poll(() => note.isConnected).toBe(false);
	});

	it('keeps a column’s label and description being typed, and its settings open', async () => {
		let edits: AuiEdit[] = [];
		await show(orders, {}, undefined, { onviewedits: (e) => (edits = e) });
		await openSettings(heading('Status'));
		const label = page.getByRole('textbox', {
			name: t('columnSettings.label')
		});
		await userEvent.fill(label, 'State');
		await compose(label.element());
		await compose(label.element(), 'Escape');
		expect(settingsPanel()).toBeTruthy();
		expect(edits).toEqual([]);
		press(label.element());
		await expect.poll(() => heading('State')).toBeTruthy();
		const about = page.getByRole('textbox', {
			name: t('columnSettings.description')
		});
		await userEvent.fill(about, 'Where the order is.');
		await compose(about.element());
		expect(JSON.stringify(edits)).not.toContain('Where the order is.');
		press(about.element());
		await expect
			.poll(() => JSON.stringify(edits))
			.toContain('Where the order is.');
	});

	it('keeps a table’s search open and the keyboard in it', async () => {
		// Long enough for a toolbar, which the search is on.
		await show(
			Array.from({ length: 30 }, (_, i) => ({ id: i, sku: `A-${i}` }))
		);
		await userEvent.click(
			page.getByRole('button', { name: t('table.searchItems') })
		);
		const search = () =>
			document.querySelector<HTMLInputElement>(
				'.au-table-toolbar input[type="search"]'
			);
		await expect.poll(search).toBeTruthy();
		await expect.element(search()!).toHaveFocus();
		await compose(search()!);
		await compose(search()!, 'ArrowDown');
		await compose(search()!, 'Escape');
		expect(document.activeElement).toBe(search());
		press(search()!, 'Escape');
		await expect.poll(search).toBeNull();
	});

	it('leaves the document’s search open', async () => {
		await render(Preview, { value: orders });
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		const box = () =>
			document.querySelector<HTMLInputElement>('.au-find input');
		await expect.poll(box).toBeTruthy();
		await userEvent.fill(box()!, 'paid');
		await compose(box()!, 'Escape');
		expect(box()?.value).toBe('paid');
	});

	it('keeps the keyboard in a block’s name', async () => {
		const shown = editing('```csv\nsku,qty\nA-1,2\n```\n', 'a.md', true);
		const name = page.getByRole('textbox', { name: t('common.name') });
		await userEvent.click(name);
		await userEvent.keyboard('stock');
		await compose(name.element());
		await compose(name.element(), 'Escape');
		await expect.element(name).toHaveFocus();
		await expect.element(name).toHaveValue('stock');
		press(name.element());
		await expect.element(name).not.toHaveFocus();
		await expect.poll(() => shown.host.text).toContain('```csv #stock');
	});

	it('keeps a code block’s language being picked', async () => {
		const parent = document.body.appendChild(document.createElement('div'));
		const view = liveMarkdown(parent, {
			text: '```sql\nSELECT 1\n```\n',
			caret: 8,
			label: 'Field',
			describedBy: '',
			names: {
				done: 'Done',
				open: 'Not done',
				language: 'Language',
				calloutKind: 'Callout kind',
				calloutTitle: (kind) => kind,
				codeBlock: 'Code block',
				table: 'Table',
				taskList: 'Task list',
				embed: 'File shown in place',
				column: (n) => `Column ${n}`
			},
			onchange: () => {},
			onsave: () => {},
			onclose: () => {}
		});
		onTestFinished(() => {
			view.destroy();
			parent.remove();
		});
		// The cursor after the code, where its fence shows as the list of languages.
		view.dispatch({ selection: { anchor: view.state.doc.length } });
		const language =
			view.dom.querySelector<HTMLInputElement>('input.language')!;
		await userEvent.click(language);
		await userEvent.fill(language, 'python');
		await compose(language);
		await compose(language, 'ArrowDown');
		await compose(language, 'Escape');
		expect(view.state.doc.toString()).toContain('```sql');
		press(language);
		await expect.poll(() => view.state.doc.toString()).toContain('```python');
	});

	it('picks nothing from Go to…', async () => {
		const onpick = vi.fn();
		await render(GoToMenu, {
			x: 0,
			y: 0,
			targets: [{ name: 'Order', place: ['orders'], count: 2 }],
			atTop: true,
			format: String,
			onpick,
			onclose: () => {}
		});
		const search = page.getByRole('dialog').getByRole('searchbox');
		await compose(search.element());
		await compose(search.element(), 'ArrowDown');
		expect(onpick).not.toHaveBeenCalled();
		expect(document.activeElement).toBe(search.element());
		press(search.element());
		expect(onpick).toHaveBeenCalledOnce();
	});

	it('steps no day in a date field', async () => {
		const onchange = vi.fn();
		await render(DateField, { value: '2026-03-10', label: 'From', onchange });
		const day = page.getByRole('textbox', { name: 'From' });
		await compose(day.element(), 'ArrowUp');
		expect(onchange).not.toHaveBeenCalled();
		press(day.element(), 'ArrowUp');
		expect(onchange).toHaveBeenCalledOnce();
	});

	it('keeps a value’s field open in a table', async () => {
		const shown = editing('[{"sku":"A-1"}]', 'a.json', true, {
			auiOptions: { $: { columns: [columnKey('sku')] } }
		});
		const cell = () =>
			document.querySelector<HTMLElement>('.au-td[data-key="sku"]');
		await expect.poll(cell).toBeTruthy();
		await userEvent.click(cell()!);
		const field = () =>
			document.querySelector<HTMLInputElement>('.rename .field');
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field()!, 'B-2');
		await compose(field()!);
		await compose(field()!, 'Escape');
		await compose(field()!, 'Tab');
		expect(field()?.value).toBe('B-2');
		press(field()!);
		await expect.poll(() => shown.host.text).toContain('B-2');
	});
});
