// An arrow with Alt, Ctrl or Cmd held is the browser's (Alt+Left goes back): no control that moves by
// arrows takes it. The same arrow by itself is the control's.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema/schema';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import DocumentStructure from './diagram/DocumentStructure.svelte';
import Outline from './diagram/Outline.svelte';
import Preview from './Preview.svelte';
import Splitter from './Splitter.svelte';
import TableTabs from './TableTabs.svelte';
import { fromMore, openHeadingMenu, show, table } from './table-testing';
import './layout.css';

const HELD = [{ altKey: true }, { ctrlKey: true }, { metaKey: true }];

/** Presses `key` on `el`, with the keys in `held`; tells whether something took it from the browser. */
const takes = (el: Element, key: string, held: object = {}) =>
	!el.dispatchEvent(
		new KeyboardEvent('keydown', {
			key,
			bubbles: true,
			cancelable: true,
			...held
		})
	);

/** Checks that `el` leaves `key` held with a modifier to the browser, and takes it by itself. */
function leaves(el: Element, key = 'ArrowLeft') {
	for (const held of HELD) expect(takes(el, key, held)).toBe(false);
	expect(takes(el, key)).toBe(true);
}

const rows = Array.from({ length: 30 }, (_, i) => ({
	sku: `A-${i}`,
	qty: i
}));

describe('a held arrow is the browser’s', () => {
	it('on a splitter', async () => {
		await render(Splitter, {
			value: 40,
			min: 15,
			max: 85,
			reset: 40,
			step: 2,
			across: false,
			at: () => 40,
			label: 'Resize',
			title: 'Drag'
		});
		leaves(page.getByRole('separator', { name: 'Resize' }).element());
	});

	it('on a row of table tabs', async () => {
		await render(TableTabs, {
			tables: [
				{ at: ['orders'], size: 1 },
				{ at: ['returns'], size: 2 }
			],
			picked: 'orders',
			panel: 'p',
			onpick: () => {}
		});
		leaves(document.querySelector('[role="tab"]')!, 'ArrowRight');
	});

	it('on a schema’s forms', async () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: {
				pay: {
					oneOf: [
						{ title: 'Card', required: ['card'] },
						{ title: 'Bank', required: ['iban'] }
					]
				}
			}
		});
		await render(Preview, {
			value: { pay: { card: '4242' } },
			schema,
			schemaOptions: schemaOptionsOf(schema)
		});
		await expect
			.poll(() => document.querySelector('.au-variants [role="tab"]'))
			.toBeTruthy();
		leaves(document.querySelector('.au-variants [role="tab"]')!, 'ArrowRight');
	});

	it('in the outline', async () => {
		await render(Outline, { value: { a: { b: 1 } } });
		const line = () => document.querySelector('[role="tree"] [tabindex="0"]');
		await expect.poll(line).toBeTruthy();
		leaves(line()!, 'ArrowRight');
	});

	it('in Structure, which still takes Alt+Enter and Shift+F10', async () => {
		await render(DocumentStructure, { value: { a: { b: 1 } } });
		const pane = () => document.querySelector('[role="application"]');
		await expect.poll(pane).toBeTruthy();
		// A first arrow selects a box.
		takes(pane()!, 'ArrowDown');
		leaves(pane()!);
		takes(pane()!, 'ArrowDown');
		expect(takes(pane()!, 'Enter', { altKey: true })).toBe(true);
		expect(takes(pane()!, 'F10', { shiftKey: true })).toBe(true);
	});

	it('in a menu', async () => {
		await show(rows);
		await openHeadingMenu('Qty');
		leaves(page.getByRole('menuitem').first().element(), 'ArrowDown');
	});

	it('on a table while selecting, where Shift still extends', async () => {
		await show(rows);
		await fromMore(t('table.selectItems'));
		const grid = table().closest('[tabindex="0"]')!;
		leaves(grid, 'ArrowDown');
		expect(takes(grid, 'ArrowDown', { shiftKey: true })).toBe(true);
		// Select all is Ctrl+A, with Caps Lock on too.
		expect(takes(grid, 'A', { ctrlKey: true })).toBe(true);
	});

	it('on tiles while selecting', async () => {
		await page.viewport(1400, 1000);
		await render(Preview, {
			value: rows,
			auiOptions: { $: { view: 'tiles', title: 'sku' } },
			pickedCommands: () => [{ label: 'Delete', key: 'Delete', run: () => {} }]
		});
		await userEvent.click(
			page.getByRole('button', { name: t('table.selectItems') })
		);
		const grid = () => document.querySelector('[role="listbox"]')!;
		leaves(grid(), 'ArrowRight');
		expect(takes(grid(), 'ArrowRight', { shiftKey: true })).toBe(true);
	});
});
