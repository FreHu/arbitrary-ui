import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { readText } from '../source';
import Preview from './Preview.svelte';
import { bodyRows, fromMore, renderView, rightClick } from './table-testing';
import './layout.css';

/** Reads `text` as a host reads it (`name` says markdown) and shows it with its text; the edits Save view would write. */
async function showText(
	text: string,
	auiOptions: AuiOptions = {},
	name?: string
) {
	let edits: AuiEdit[] = [];
	const r = readText(text, name);
	await renderView(Preview, {
		value: r.value,
		text: r.text,
		auiOptions,
		format: { locale: 'en-US', timeZone: 'UTC' },
		onviewedits: (e: AuiEdit[]) => (edits = e)
	});
	return () => edits;
}

/** Reads the code shown, without its line numbers: what Copy gives. */
function code() {
	const pre = document.querySelector<HTMLElement>('.au-code-view pre');
	if (!pre) return undefined;
	const copy = pre.cloneNode(true) as HTMLElement;
	for (const n of copy.querySelectorAll('.ln')) n.remove();
	return copy.textContent;
}

/** Lists the line numbers beside the code shown. */
const lineNumbers = () =>
	[...document.querySelectorAll('.au-code-view pre .ln')].map((n) =>
		n.textContent?.trim()
	);

const orders = `{
	"orders": [
		// the first one
		{ "id": 1, "city": "Brno" },
		{ "id": 2, "city": "Vienna" }
	]
}`;

describe('a table shown as code', () => {
	it('the menu switches it to the file’s text and back, each written as an option', async () => {
		const edits = await showText(orders);
		await expect.poll(() => bodyRows().length).toBe(2);
		rightClick(bodyRows()[0].querySelector('.au-td')!);
		await page.getByRole('menuitem', { name: 'Show as code' }).click();
		await expect
			.poll(code)
			.toBe(
				'[\n\t// the first one\n\t{ "id": 1, "city": "Brno" },\n\t{ "id": 2, "city": "Vienna" }\n]'
			);
		// Numbered as the file numbers them: the list starts on its second line.
		expect(lineNumbers()).toEqual(['2', '3', '4', '5', '6']);
		expect(page.getByText('Written out as JSON').elements()).toEqual([]);
		expect(document.querySelector('.au-table')).toBeNull();
		await expect.poll(edits).toEqual([
			{
				pattern: '$.orders',
				option: 'view',
				value: 'code'
			}
		]);

		await page.getByRole('button', { name: 'Table', exact: true }).click();
		await expect.poll(() => bodyRows().length).toBe(2);
		await expect.poll(edits).toEqual([]);
	});

	/** Holds a list long enough for a toolbar, written without spaces. */
	const many = JSON.stringify({
		orders: Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			city: 'Brno'
		}))
	});

	it('the toolbar switches table, cards and code; back from code as cards, then as the reader leaves it', async () => {
		// Wide enough for cards side by side: on a phone the number of them per line isn't offered.
		await page.viewport(1400, 1000);
		await showText(many);
		await expect.poll(() => bodyRows().length).toBeGreaterThan(5);
		const modes = page.getByRole('group', { name: 'Show as' });
		const button = (name: string) =>
			modes.getByRole('button', { name, exact: true });
		const cards = () => document.querySelectorAll('.au-cards .au-detail');
		await expect
			.element(button('Table'))
			.toHaveAttribute('aria-pressed', 'true');
		expect(
			page.getByRole('spinbutton', { name: 'Cards per row' }).query()
		).toBeNull();

		await button('Cards').click();
		await expect.poll(() => cards().length).toBeGreaterThan(5);
		const perRow = page.getByRole('spinbutton', { name: 'Cards per row' });
		await perRow.fill('3');
		await expect
			.poll(() => document.querySelector('.au-cards-grid'))
			.toBeTruthy();

		await fromMore('Show as code');
		await expect.poll(code).toContain('"city":"Brno"');
		await button('Cards').click();
		await expect.poll(() => cards().length).toBeGreaterThan(5);
		// The count picked before the code is kept.
		await expect.element(perRow).toHaveValue(3);

		await fromMore('Show as code');
		await expect.poll(code).toContain('"city":"Brno"');
		await button('Table').click();
		await expect.poll(() => bodyRows().length).toBeGreaterThan(5);
		expect(cards()).toHaveLength(0);
	});

	it('back from code, the file’s own view shows again and Save view has nothing to write', async () => {
		const towns = ['Brno', 'Vienna', 'Prague', 'Graz'];
		const trips = JSON.stringify(
			Array.from({ length: 30 }, (_, i) => ({
				from: towns[i % 4],
				to: towns[(i + 1 + (i % 3)) % 4]
			}))
		);
		const edits = await showText(trips, {
			$: { view: 'graph', from: columnKey('from'), to: columnKey('to') }
		});
		const graph = () => document.querySelector('figure.au-graph');
		await expect.poll(graph).toBeTruthy();
		await fromMore('Show as code');
		await expect.poll(code).toContain('"from":"Brno"');
		await expect.poll(edits).toMatchObject([{ option: 'view', value: 'code' }]);
		await page.getByRole('button', { name: 'Table', exact: true }).click();
		await expect.poll(graph).toBeTruthy();
		await expect.poll(edits).toEqual([]);
	});

	it('a table as code has the table’s toolbar above the code, filling the window with it', async () => {
		await showText(many, { '$.orders': { view: 'code' } });
		await expect.poll(code).toContain('"city":"Brno"');
		const view = document.querySelector('.au-code-view')!;
		const toolbar = view.querySelector('.au-table-toolbar')!;
		const pre = view.querySelector('pre')!;
		// Above the code, not over its corner.
		expect(pre.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			toolbar.getBoundingClientRect().bottom
		);
		expect(view.querySelector('.code-tools')).toBeNull();
		expect(toolbar.querySelector('[role=group]')).toBeTruthy();
		const inToolbar = page.elementLocator(toolbar);
		await inToolbar
			.getByRole('button', { name: 'Maximize', exact: true })
			.click();
		await expect
			.poll(() => document.querySelector('.au-maximized .au-table-toolbar'))
			.toBeTruthy();
		await page.getByRole('button', { name: 'Restore size' }).click();
		await expect.poll(() => document.querySelector('.au-maximized')).toBeNull();
	});

	it('a markdown table the options show as code shows its pipes; back to a table takes the option off', async () => {
		const md = '# Prices\n\n| Item | Price |\n|:--|--:|\n| Tea | 3.50 |\n';
		const edits = await showText(
			md,
			{ '$.blocks[1].rows': { view: 'code' } },
			'prices.md'
		);
		await expect.poll(code).toBe('| Item | Price |\n|:--|--:|\n| Tea | 3.50 |');
		await page.getByRole('button', { name: 'Table', exact: true }).click();
		await expect.poll(() => bodyRows().length).toBe(1);
		await expect.poll(edits).toEqual([
			{
				pattern: '$.blocks[1].rows',
				option: 'view',
				value: undefined
			}
		]);
	});

	it('view json writes a YAML file’s list out as JSON, colored, with Copy and no way to a table', async () => {
		await showText(
			'orders:\n  - id: 1 # first\n',
			{ '$.orders': { view: 'json' } },
			'orders.yaml'
		);
		await expect.poll(code).toBe('[{"id":1}]');
		// Written out here, not the file's text: no file's lines to number.
		expect(lineNumbers()).toEqual([]);
		const pre = document.querySelector('.au-code-view pre')!;
		expect(pre.classList).toContain('au-json');
		expect(pre.querySelector('.au-syntax-number')).toBeTruthy();
		expect(
			page.getByRole('button', { name: 'Copy', exact: true }).query()
		).toBeTruthy();
		expect(
			page.getByRole('button', { name: 'Table', exact: true }).query()
		).toBeNull();
	});

	it('a masked value never shows as written: the masked values as JSON instead', async () => {
		await showText('{"keys": [{"name": "ci", "token": "sk_live_123456"}]}', {
			'$.keys': { view: 'code' },
			token: { mask: 'redact' }
		});
		await expect.poll(code).toBe('[{"name":"ci","token":"••••••••"}]');
		expect(code()).not.toContain('sk_live');
		// Not the file's text, and said so above it.
		await expect.element(page.getByText('Written out as JSON')).toBeVisible();
	});
});
