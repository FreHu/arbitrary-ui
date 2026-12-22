// A value shown outside a table's cells is changed in place with a cell's gestures: an object's field,
// a list's item, a value on a card. Only its own characters in the text change.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../render/layout.css';
import type { ViewerDoc } from '../types';
import { editing } from './value-edits-testing';

const LONG = 'Leave it with the porter, not at the door. '.repeat(12).trim();
const ORDER = `{
  "id": 7, // kept
  "placed": "2026-07-12T08:00:00Z",
  "total": 10.50,
  "paid": false,
  "note": "",
  "coupon": null,
  "site": "https://example.com/a",
  "tags": ["new", "big"],
  "customer": {
    "name": "Ann",
    "address": { "city": "Brno", "zip": "602 00" }
  },
  "lines": [
    { "sku": "A-1", "size": { "w": 10, "h": 20 } },
    { "sku": "B-2", "size": { "w": 30, "h": 40 } }
  ],
  "text": "${LONG}",
  "raw": "{\\"inner\\":1,\\"other\\":\\"x\\"}"
}
`;

/** Finds the element that shows the value of field `key`, the first with it. */
const value = (key: string) =>
	document.querySelector<HTMLElement>(`.au-value[data-key="${key}"]`)!;
const field = (name: string) =>
	page.getByRole('textbox', { name: t('table.editCell', { column: name }) });
/** Reads the tooltip shown last: a click from code sends no press to hide the one before. */
const said = () =>
	[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;
const press = (key: string) => page.elementLocator(value(key)).dblClick();
/** Waits out what a field would need to open. */
const wait = () => new Promise((r) => setTimeout(r, 100));

/** Shows a JSON document, Edit values on or off. */
async function show(on: boolean, text = ORDER, more: Partial<ViewerDoc> = {}) {
	const e = editing(text, 'order.json', on, more);
	await expect
		.poll(() => document.querySelector('.au-value, .au-item, .au-table'))
		.toBeTruthy();
	return e;
}

describe('an object’s field', () => {
	it('changes on a double-click at any depth, only its characters in the text, and Ctrl+Z takes it back', async () => {
		const { host, changes } = await show(false);
		await press('city');
		await expect.element(field('City')).toHaveValue('Brno');
		await userEvent.keyboard('Praha{Enter}');
		const changed = ORDER.replace('Brno', 'Praha');
		await expect.poll(() => host.text).toBe(changed);
		expect(changes).toHaveLength(1);
		await expect.poll(() => value('city').textContent?.trim()).toBe('Praha');
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(ORDER);
	});

	it('is typed in the reader’s spelling and written in the file’s', async () => {
		const { host } = await show(true);
		value('placed').click();
		await expect.element(field('Placed')).toHaveValue('7/12/2026');
		await userEvent.fill(field('Placed'), '7/20/2026');
		await userEvent.keyboard('{Enter}');
		value('total').click();
		await userEvent.fill(field('Total'), '8.2');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ORDER.replace('07-12T', '07-20T').replace('10.50', '8.20'));
	});

	it('fills an empty value and null, and flips a yes or no only with Edit values on', async () => {
		const { host } = await show(true);
		value('note').click();
		await userEvent.fill(field('Note'), 'gift');
		await userEvent.keyboard('{Enter}');
		value('coupon').click();
		await userEvent.fill(field('Coupon'), 'SUMMER');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toContain('"coupon": "SUMMER"');
		value('paid').click();
		await expect
			.poll(() => host.text)
			.toBe(
				ORDER.replace('"note": ""', '"note": "gift"')
					.replace('null', '"SUMMER"')
					.replace('false', 'true')
			);
	});

	it('leaves yes or no, and a link, to the first click with Edit values off', async () => {
		const { changes } = await show(false);
		await press('paid');
		const link = value('site').querySelector('a')!;
		link.addEventListener('click', (e) => e.preventDefault());
		await page.elementLocator(link).dblClick();
		await wait();
		expect(document.querySelector('.rename')).toBeNull();
		expect(changes).toEqual([]);
	});

	it('goes on with Tab and Shift+Tab past what has nothing to type; Enter and Esc stay', async () => {
		const { host, changes } = await show(true);
		value('total').click();
		await userEvent.fill(field('Total'), '11.00');
		await userEvent.keyboard('{Tab}');
		// Not Paid, a yes or no.
		await expect.element(field('Note')).toHaveFocus();
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		await expect.element(field('Total')).toHaveFocus();
		await userEvent.keyboard('5{Escape}');
		const button = page.getByRole('button', {
			name: t('value.changeValue', { name: 'Total' })
		});
		await expect.element(button).toHaveFocus();
		expect(host.text).toBe(ORDER.replace('10.50', '11.00'));
		expect(changes).toHaveLength(1);
	});

	it('is reached and changed from the keyboard, a yes or no as a pressed button', async () => {
		const { host } = await show(true);
		const button = (name: string) =>
			page.getByRole('button', { name: t('value.changeValue', { name }) });
		(button('Name').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(field('Name')).toHaveFocus();
		await userEvent.keyboard('Eve{Enter}');
		await expect.element(button('Name')).toHaveFocus();
		await userEvent.keyboard('{F2}');
		await expect.element(field('Name')).toHaveValue('Eve');
		await userEvent.keyboard('{Escape}');
		await expect
			.element(button('Paid'))
			.toHaveAttribute('aria-pressed', 'false');
		(button('Paid').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ORDER.replace('Ann', 'Eve').replace('false', 'true'));
		await expect
			.element(button('Paid'))
			.toHaveAttribute('aria-pressed', 'true');
	});

	it('shows a long text whole, and changes it in a field as tall, its line breaks kept', async () => {
		const { host } = await show(false);
		expect(value('text').textContent).toContain(LONG);
		await press('text');
		const area = field('Text');
		await expect.element(area).toHaveFocus();
		const el = area.element() as HTMLTextAreaElement;
		expect(el.tagName).toBe('TEXTAREA');
		expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1);
		el.setSelectionRange(0, 0);
		await userEvent.keyboard('One{Alt>}{Enter}{/Alt}{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ORDER.replace(LONG, `One\\n${LONG}`));
	});

	it('says why it can’t be changed: several values, a mask, JSON inside a string', async () => {
		const { changes } = await show(true, ORDER, {
			auiOptions: { name: { mask: 'redact' } }
		});
		expect(value('tags').dataset.tooltip).toBe(t('table.editSeveral'));
		expect(value('name').dataset.tooltip).toBe(t('value.editMasked'));
		expect(value('inner').dataset.tooltip).toBe(t('table.editPlace'));
		for (const key of ['tags', 'name', 'inner']) {
			value(key).click();
			await expect.poll(said).toBe(value(key).dataset.tooltip);
			expect(value(key).querySelector('.au-change')).toBeNull();
		}
		expect(document.querySelector('.rename')).toBeNull();
		// What no mask hides is still changed.
		value('city').click();
		await expect.element(field('City')).toHaveValue('Brno');
		await userEvent.keyboard('{Escape}');
		expect(changes).toEqual([]);
	});

	it('is refused under the field where the host can’t write it', async () => {
		await show(false, ORDER, {
			writeText: () => Promise.resolve('Read-only here.')
		});
		await press('city');
		await userEvent.keyboard('Praha{Enter}');
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Read-only here.');
		await expect.element(field('City')).toHaveValue('Praha');
	});
});

describe('a value in a list or a table’s item', () => {
	it('changes in an object inside a list, the right item’s', async () => {
		const text =
			'{"list":[{"a":{"x":1,"y":"p"}},"some words that are longer than a chip takes",{"b":{"x":1,"z":"q"}}]}';
		const { host } = await show(false, text);
		const z = value('z');
		await page.elementLocator(z).dblClick();
		await userEvent.keyboard('new{Enter}');
		await expect.poll(() => host.text).toBe(text.replace('"q"', '"new"'));
		await page
			.elementLocator(
				document.querySelector('.au-item[data-index="1"] .content')!
			)
			.dblClick();
		await expect
			.element(field(t('value.listItem', { n: '2' })))
			.toHaveValue('some words that are longer than a chip takes');
	});

	it('changes in an item opened from a table', async () => {
		const { host } = await show(false);
		document
			.querySelectorAll<HTMLElement>(
				'.au-table td[data-key="size"] .au-expand'
			)[1]
			.click();
		await expect.poll(() => value('w')).toBeTruthy();
		await press('w');
		await userEvent.keyboard('31{Tab}');
		await expect.element(field('H')).toHaveValue('40');
		await userEvent.keyboard('41{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ORDER.replace('30', '31').replace('40', '41'));
	});

	it('changes in the cells of a record shown as a table with a Key column', async () => {
		const text =
			'{"cz":{"name":"Czechia","vat":21},"sk":{"name":"Slovakia","vat":20},"at":{"name":"Austria","vat":20}}';
		const { host } = await show(false, text);
		const vat = document.querySelectorAll<HTMLElement>(
			'.au-table tbody td[data-key="vat"]'
		)[1];
		await page.elementLocator(vat).dblClick();
		await userEvent.keyboard('23{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(text.replace('"Slovakia","vat":20', '"Slovakia","vat":23'));
	});

	const ITEMS = JSON.stringify(
		[
			{ id: 1, name: 'Chair', price: 10, note: null, sold: true },
			{ id: 2, name: 'Table', price: 20, note: 'Oak', sold: false }
		],
		null,
		2
	);
	const onCard = (row: number, key: string) =>
		document.querySelectorAll<HTMLElement>(
			`.details > [data-key="${key}"] .detail-value`
		)[row];

	it('changes on a card, Tab going on in it; an empty value can be filled with Edit values on', async () => {
		const options = { auiOptions: { $: { cards: true } } };
		const { host } = await show(true, ITEMS, options);
		await expect.poll(() => onCard(0, 'price')).toBeTruthy();
		onCard(0, 'price').click();
		await expect.element(field('Price')).toHaveValue('10');
		await userEvent.keyboard('12{Tab}');
		await expect.element(field('Note')).toHaveFocus();
		await userEvent.fill(field('Note'), 'Pine');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ITEMS.replace('10', '12').replace('null', '"Pine"'));
		await expect
			.poll(() => document.activeElement?.getAttribute('aria-label'))
			.toBe(t('value.changeValue', { name: 'Note' }));
		onCard(0, 'sold').click();
		await expect.poll(() => host.text).toContain('"sold": false\n  },');
	});

	it('changes on a card from a double-click with Edit values off', async () => {
		const { host } = await show(false, ITEMS, {
			auiOptions: { $: { cards: true } }
		});
		await expect.poll(() => onCard(0, 'note')).toBeTruthy();
		await page.elementLocator(onCard(0, 'note')).dblClick();
		await userEvent.keyboard('Ash{Enter}');
		await expect.poll(() => host.text).toBe(ITEMS.replace('Oak', 'Ash'));
		await page.elementLocator(onCard(1, 'sold')).dblClick();
		await wait();
		expect(host.text).toBe(ITEMS.replace('Oak', 'Ash'));
	});
});

describe('a markdown file’s block of data', () => {
	const md = (lang: string, code: string) =>
		`# Setup\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\nEnd.\n`;

	it('changes a nested field in the block, the rest of the file as it was', async () => {
		const text = md('json', '{"server": {"host": "local", "port": 80}}');
		const { host } = editing(text, 'setup.md', false);
		await expect.poll(() => value('host')).toBeTruthy();
		await press('host');
		await userEvent.keyboard('remote{Enter}');
		await expect.poll(() => host.text).toBe(text.replace('local', 'remote'));
	});

	it('says a format that isn’t written yet as the reason', async () => {
		editing(
			md('yaml', 'server:\n  host: local\n  port: 80'),
			'setup.md',
			false
		);
		await expect.poll(() => value('host')).toBeTruthy();
		await press('host');
		await expect.poll(said).toBe(t('table.editFormat'));
	});
});
