// Adding and deleting an item of a JSON file's list of objects, as a CSV's table has them: the same button,
// menu and keys, wherever the list shows as a table, and a reason where a row is no item of a list.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import '../render/layout.css';
import { rightClick } from '../render/table-testing';
import type { ViewerDoc } from '../types';
import { editing } from './value-edits-testing';

const STOCK = `[
  { "sku": "A-1", "status": "open", "qty": 1 }, // first
  { "sku": "B-2", "status": "done", "qty": 2 },
  { "sku": "C-3", "status": "open", "qty": 3 }
]
`;
/** Lists the ways to show the list that keep each item a row or a card of its own. */
const SHOWN: [string, Partial<ViewerDoc>][] = [
	['cards', { auiOptions: { $: { cards: true } } }],
	[
		'a sorted table',
		{ auiOptions: { $: { sort: [{ by: columnKey('sku'), dir: 'desc' }] } } }
	],
	['a table with a masked column', { auiOptions: { qty: { mask: 'redact' } } }]
];
const added = (item: string, text = STOCK) =>
	text.replace('"qty": 3 }', `"qty": 3 },\n  ${item}`);

const addButton = () => page.getByRole('button', { name: t('table.addItem') });
const deleteOption = () =>
	page.getByRole('menuitemradio', { name: t('table.deleteItem') });
const field = () => document.querySelector<HTMLInputElement>('.rename .field');
/** Finds the cell or the card's value that shows `text`. */
const showing = (text: string) =>
	[
		...document.querySelectorAll<HTMLElement>(
			'.au-table .au-td[data-key], .au-table [data-key] > .detail-value'
		)
	].findLast((e) => e.textContent.trim() === text);
const openMenu = async (text: string) => {
	await expect.poll(() => showing(text)).toBeTruthy();
	rightClick(showing(text)!);
	await expect.poll(() => document.querySelector('[role=menu]')).toBeTruthy();
};
const undo = () => userEvent.keyboard('{Control>}z{/Control}');

describe('Add item under a JSON list', () => {
	it.each([undefined, 40])(
		'writes what is typed and goes on in the next cells, each undone in one step (a host that answers in %s ms)',
		async (late) => {
			const { host } = editing(STOCK, 'stock.json', true, {}, late);
			await addButton().click();
			await userEvent.keyboard('D-4{Enter}');
			const first = added('{ "sku": "D-4" }');
			await expect.poll(() => host.text).toBe(first);
			await expect
				.poll(() => field()?.closest<HTMLElement>('.au-td')?.dataset.key)
				.toBe('status');
			await userEvent.keyboard('open{Tab}');
			await expect
				.poll(() => field()?.closest<HTMLElement>('.au-td')?.dataset.key)
				.toBe('qty');
			await userEvent.keyboard('4{Enter}');
			const whole = added('{ "sku": "D-4", "status": "open", "qty": 4 }');
			await expect.poll(() => host.text).toBe(whole);
			await expect.poll(() => showing('D-4')).toBeTruthy();
			await expect.poll(field).toBeNull();
			for (let i = 0; i < 2; i++) await undo();
			await expect.poll(() => host.text).toBe(first);
			await undo();
			await expect.poll(() => host.text).toBe(STOCK);
		}
	);

	it.each<[string, Partial<ViewerDoc>]>([
		...SHOWN,
		['a filtered table', { auiOptions: { sku: { filter: ['A-1'] } } }],
		['a table of pages', { auiOptions: { $: { pageSize: 2 } } }]
	])('shows the new item in %s', async (_, more) => {
		const { host } = editing(STOCK, 'stock.json', true, more);
		await addButton().click();
		await userEvent.keyboard('D-4{Enter}');
		await expect.poll(() => host.text).toBe(added('{ "sku": "D-4" }'));
		await expect.poll(() => showing('D-4')).toBeTruthy();
		await expect.poll(field).toBeTruthy();
	});

	it('in a nested list, and in a markdown file’s block', async () => {
		const nested = `{ "shop": "Brno", "stock": ${STOCK.trim()} }`;
		const a = editing(nested, 'shop.json');
		await addButton().click();
		await userEvent.keyboard('D-4{Enter}{Escape}');
		await expect
			.poll(() => a.host.text)
			.toBe(added('{ "sku": "D-4" }', nested));
		await a.viewer.destroy();
		const md = `# Stock\n\n\`\`\`json\n${STOCK}\`\`\`\n`;
		const b = editing(md, 'a.md');
		await addButton().click();
		await userEvent.keyboard('D-4{Enter}{Escape}');
		await expect.poll(() => b.host.text).toBe(added('{ "sku": "D-4" }', md));
	});

	it('asks for the first field that holds plain values, and passes over lists', async () => {
		const text =
			'[{"tags": ["x"], "id": "a", "more": {"b": 1}, "n": 1}, {"tags": [], "id": "b", "more": {"b": 2}, "n": 2}]';
		const { host } = editing(text, 'a.json');
		await addButton().click();
		await userEvent.keyboard('c{Enter}');
		await expect.poll(() => host.text).toContain('{"id": "c"}');
		await expect
			.poll(() => field()?.closest<HTMLElement>('.au-td')?.dataset.key)
			.toBe('n');
	});

	it.each([
		['an empty list', '{"orders": [], "n": 1}'],
		['a list of numbers', JSON.stringify([...Array(20).keys()])],
		[
			'items stored by key',
			'{"a":{"n":1,"m":1},"b":{"n":2,"m":2},"c":{"n":3,"m":3}}'
		]
	])('isn’t offered under %s', async (_, text) => {
		editing(text, 'a.json');
		await expect
			.poll(() => document.querySelector('.au-root')?.textContent)
			.toMatch(/\d/);
		await new Promise((r) => setTimeout(r, 60));
		await expect.element(addButton()).not.toBeInTheDocument();
	});
});

describe('Delete item in a JSON list', () => {
	it.each<[string, Partial<ViewerDoc>]>([['a table', {}], ...SHOWN])(
		'takes the item out of %s, and Ctrl+Z brings it back',
		async (_, more) => {
			const { host } = editing(STOCK, 'stock.json', true, more);
			await openMenu('B-2');
			await deleteOption().click();
			await expect
				.poll(() => host.text)
				.toBe(STOCK.replace(/ {2}\{ "sku": "B-2".*\n/, ''));
			await undo();
			await expect.poll(() => host.text).toBe(STOCK);
		}
	);

	it.each([
		['stock.json', STOCK],
		['stock.csv', 'sku,status,qty\nA-1,open,1\nB-2,done,2\nC-3,open,3\n']
	])(
		'takes an item out of a group (%s), and a group says it is one',
		async (name, text) => {
			const { host } = editing(text, name, true, {
				auiOptions: { $: { groupBy: columnKey('status') } }
			});
			await openMenu('open');
			await expect.element(deleteOption()).toBeDisabled();
			await expect.element(page.getByText(t('table.editGroup'))).toBeVisible();
			await userEvent.keyboard('{Escape}');
			await page.getByText(/2 items/).click();
			await openMenu('C-3');
			await deleteOption().click();
			await expect.poll(() => host.text).not.toContain('C-3');
			expect(host.text).toContain('A-1');
			expect(host.text).toContain('B-2');
		}
	);

	const lines = (n: number) => [
		{ part: `p${n}`, count: n },
		{ part: `q${n}`, count: n + 5 }
	];
	it.each<[string, string, string, string, Partial<ViewerDoc>]>([
		[
			'items stored by key',
			'{"u1":{"city":"Oslo","n":1},"u2":{"city":"Brno","n":2},"u3":{"city":"Wien","n":3}}',
			'Brno',
			t('table.deleteKeyed'),
			{}
		],
		[
			'a list split into its nested items',
			JSON.stringify([1, 2].map((n) => ({ order: `o${n}`, lines: lines(n) }))),
			'p2',
			t('table.deleteGathered'),
			{ auiOptions: { $: { unnest: [columnKey('lines')] } } }
		],
		[
			'translations side by side',
			'{"en":{"a":"One","b":"Two","c":"Three"},"de":{"a":"Eins","b":"Zwei","c":"Drei"}}',
			'Zwei',
			t('table.deleteGathered'),
			{}
		],
		[
			'a list with an item hidden by a mask',
			STOCK,
			'••••••••',
			t('value.editMasked'),
			{ auiOptions: { $: { view: 'table' }, '$[1]': { mask: 'redact' } } }
		],
		[
			'JSON inside a text',
			JSON.stringify({ title: 'Trip', more: JSON.stringify(lines(1)) }),
			'p1',
			t('table.editNested'),
			{}
		]
	])('is off with its reason in %s', async (_, text, at, why, more) => {
		editing(text, 'a.json', true, more);
		await openMenu(at);
		await expect.element(deleteOption()).toBeDisabled();
		await expect.element(page.getByText(why)).toBeVisible();
	});

	it('is off in a list shown from another file, which it names', async () => {
		editing('[Stock](stock.json "embed")\n', 'a.md', true, {}, undefined, {
			localFile: () => Promise.resolve(new Blob([STOCK]))
		});
		await openMenu('B-2');
		await expect.element(deleteOption()).toBeDisabled();
		await expect
			.element(page.getByText(t('table.editEmbedded', { file: 'stock.json' })))
			.toBeVisible();
		await expect.element(addButton()).not.toBeInTheDocument();
	});
});
