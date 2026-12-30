// What a click on a value says, with Edit on, where the value can't be changed: always something, and what is so.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import type { NotEditable } from '../render/edit-mode.svelte.ts';
import '../render/layout.css';
import { rightClick } from '../render/table-testing';
import type { ViewerDoc } from '../types';
import { editing } from './value-edits-testing';

const said = () =>
	[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;
const field = () => document.querySelector<HTMLInputElement>('.rename .field');
const problem = () =>
	document.querySelector('[role=alert]')?.textContent.trim();

/** Clicks the text `text` of the document, once it shows. */
const click = (text: string) =>
	page.getByText(text, { exact: true }).first().click();

const FIRESTORE = JSON.stringify({
	documents: [1, 2].map((n) => ({
		name: `projects/p/databases/(default)/documents/users/${n}`,
		fields: { city: { stringValue: `Brno ${n}` } },
		createTime: '2026-03-15T08:30:00Z',
		updateTime: '2026-03-15T08:30:00Z'
	}))
});

describe('a click on a value of a document that can’t be changed', () => {
	it.each<[string, string, string, string, NotEditable]>([
		['YAML', 'a.yaml', 'city: Brno\ndays: 3\n', 'Brno', 'format'],
		[
			'a log that isn’t JSON lines',
			'a.log',
			'level=info city=Brno\nlevel=info city=Oslo\n',
			'Oslo',
			'format'
		],
		['plain text', 'a.txt', 'Hello there\n', 'Hello there', 'format'],
		['a Firestore export', 'a.json', FIRESTORE, 'Brno 1', 'unwrapped']
	])('of %s says why, as its pencil does', async (_, name, text, at, why) => {
		let told: NotEditable | undefined;
		editing(text, name, true, {}, undefined, {
			canEdit: (_, w) => (told = w)
		});
		await click(at);
		await expect
			.poll(said)
			.toBe(
				t(why === 'unwrapped' ? 'table.editUnwrapped' : 'table.editFormat')
			);
		expect(told).toBe(why);
	});

	it('of JSON lines says why where the host saves over lines added since', async () => {
		let told: NotEditable | undefined;
		const { changes } = editing(
			'{"city":"Brno"}\n{"city":"Oslo"}\n',
			'a.ndjson',
			true,
			{ savesOver: true },
			undefined,
			{ canEdit: (_, w) => (told = w) }
		);
		await click('Oslo');
		await expect.poll(said).toBe(t('table.editFormat'));
		expect(told).toBe('format');
		expect(changes).toEqual([]);
	});

	it('says nothing with Edit off', async () => {
		editing('city: Brno\ndays: 3\n', 'a.yaml', false);
		await click('Brno');
		await new Promise((r) => setTimeout(r, 60));
		expect(said()).toBeUndefined();
	});

	it('says that a part shows, where one was selected', async () => {
		editing('{"trip":{"city":"Brno","days":3},"n":1}', 'a.json', true, {
			auiOptions: { $: { select: '$.trip' } }
		});
		await click('Brno');
		await expect.poll(said).toBe(t('table.editPart'));
	});
});

describe('a value that can’t be changed among others that can', () => {
	it('the key of an item says that it is one', async () => {
		const item = (city: string) => ({ city, age: 3 });
		editing(
			JSON.stringify({ u1: item('Oslo'), u2: item('Brno'), u3: item('Wien') }),
			'a.json'
		);
		await click('u1');
		await expect.poll(said).toBe(t('table.editKey'));
	});

	it('JSON inside a text says so', async () => {
		editing(
			'{"title":"Trip","more":"{\\"zip\\":\\"0150\\",\\"n\\":1}"}',
			'a.json'
		);
		await click('0150');
		await expect.poll(said).toBe(t('table.editNested'));
	});

	it('a file shown in a markdown one is named', async () => {
		editing('[Stock](stock.csv "embed")\n', 'a.md', true, {}, undefined, {
			localFile: () => Promise.resolve(new Blob(['sku,qty\nA-1,2\nB-2,3\n']))
		});
		await click('A-1');
		await expect
			.poll(said)
			.toBe(t('table.editEmbedded', { file: 'stock.csv' }));
	});

	it.each(['table.renameColumn', 'table.addColumnAfter'] as const)(
		'a name the table has is said to be taken (%s)',
		async (command) => {
			const { host } = editing('sku,qty\nA-1,2\nB-2,3\n');
			await expect.element(page.getByText('A-1')).toBeVisible();
			rightClick(document.querySelector('.au-td[data-key="sku"]')!);
			await page.getByRole('menuitemradio', { name: t(command) }).click();
			await expect.poll(field).toBeTruthy();
			await userEvent.keyboard('{Control>}a{/Control}qty{Enter}');
			await expect
				.poll(problem)
				.toBe(t('formula.columnExists', { name: 'qty' }));
			expect(host.text).toBe('sku,qty\nA-1,2\nB-2,3\n');
		}
	);

	it('an amount a last row without a label adds up says what the total is told by', async () => {
		const text =
			'Item,Qty,Amount\nRent,1,500.00\nFood,2,250.00\nPower,3,100.00\nWater,1,50.00\n,,900.00\n';
		const { host } = editing(text);
		await click('500.00');
		await expect.poll(field).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}600{Enter}');
		await expect.poll(problem).toBe(t('table.editTotals'));
		expect(host.text).toBe(text);
	});
});

describe('a text that opens with a bracket', () => {
	it.each(['{count} items', '[draft] Trip'])(
		'can be changed: %s',
		async (text) => {
			const { host } = editing(
				JSON.stringify({ empty: 'None', items: text }),
				'en.json'
			);
			await click(text);
			await expect.poll(() => field()?.value).toBe(text);
			await userEvent.keyboard('{End}!{Enter}');
			await expect.poll(() => host.text).toContain(JSON.stringify(`${text}!`));
		}
	);
});

describe('the items of a group', () => {
	const ORDERS =
		'sku,status,qty\nA-1,open,1\nB-2,done,2\nC-3,open,3\nD-4,open,4\n';
	const GROUPED: Partial<ViewerDoc> = {
		auiOptions: { $: { groupBy: columnKey('status') } }
	};
	const items = () => page.getByText(/3 items/);
	const inner = (row: number, key: string) =>
		document.querySelectorAll<HTMLElement>(
			`.au-table .au-table .au-td[data-key="${key}"]`
		)[row];

	it('are changed in place, by the keys too', async () => {
		const { host } = editing(ORDERS, 'a.csv', true, GROUPED);
		await items().click();
		await expect.poll(() => inner(1, 'qty')).toBeTruthy();
		await page.elementLocator(inner(1, 'sku')).click();
		await expect.poll(() => field()?.value).toBe('C-3');
		await userEvent.keyboard('X-9{Tab}');
		await expect.poll(() => host.text).toContain('X-9,open,3');
		await expect.poll(() => field()?.value).toBe('open');
	});

	it('go to another group as the change says, and Enter on to the next of theirs', async () => {
		const { host } = editing(ORDERS, 'a.csv', true, GROUPED);
		await items().click();
		await expect.poll(() => inner(0, 'status')).toBeTruthy();
		await page.elementLocator(inner(0, 'status')).click();
		await expect.poll(field).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}done{Enter}');
		await expect.poll(() => host.text).toContain('A-1,done,1');
		await expect.poll(() => inner(0, 'sku')?.textContent.trim()).toBe('C-3');
		await userEvent.keyboard('{Enter}{Control>}a{/Control}late{Enter}');
		await expect.poll(() => host.text).toContain('C-3,late,3');
		expect(document.querySelector('.au-toast')).toBeNull();
	});

	it('what stands for the group says so', async () => {
		editing(ORDERS, 'a.csv', true, GROUPED);
		await click('open');
		await expect.poll(said).toBe(t('table.editGroup'));
	});
});
