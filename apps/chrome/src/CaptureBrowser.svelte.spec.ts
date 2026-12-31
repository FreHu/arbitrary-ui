// The picked capture shows through the document layer every host shares, as the other hosts show it.
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { aliasBomb } from '@arbitrary-ui/core/infer/infer-testing';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
import { VIEW_KEY } from '@arbitrary-ui/viewer/render/views';
import {
	heading,
	rightClick,
	table,
	tooltipOf
} from '@arbitrary-ui/viewer/render/table-testing';
import CaptureBrowser from './CaptureBrowser.svelte';
import type { Capture } from './capture';
import './panel.css';

/** Stores nothing: each spec starts from the default settings. */
const nowhere = { load: () => null, save: () => {} };

const empty = createRawSnippet(() => ({ render: () => '<p>none</p>' }));

/** Shows one captured response, picked, as the panel does. */
function show(
	text: string,
	more: Partial<Capture> = {},
	captures = [capture(text, more)]
) {
	return render(CaptureBrowser, {
		captures,
		settings: new DisplaySettings(nowhere),
		empty
	});
}

/** Makes a captured response. */
function capture(text: string, more: Partial<Capture>): Capture {
	return {
		id: 1,
		method: 'GET',
		url: `https://shop.test/api/${more.name ?? 'orders'}`,
		status: 200,
		text,
		at: 0,
		count: 1,
		...more
	};
}

const alerts = () =>
	[...document.querySelectorAll('[role=alert]')].map((a) => a.textContent);
const keys = () =>
	[...table().querySelectorAll('thead th[data-key]')].map((th) =>
		th.getAttribute('data-key')
	);

describe('a captured response', () => {
	it('shows a file too complex for its parser as its text, saying so, not the parser’s error', async () => {
		await show(aliasBomb, { name: 'bomb.yaml' });
		await expect
			.poll(() => document.querySelector('.au-too-complex')?.textContent)
			.toBe(t('document.tooComplex'));
		expect(document.querySelector('[role=alert]')).toBeNull();
	});

	it('names a CSV row wider than its header', async () => {
		await show('id,name\n1,a\n2,Smith, John\n3,c\n', { name: 'people.csv' });
		await expect
			.element(page.getByText(t('document.longRows', { count: 1, n: '1' })))
			.toBeVisible();
	});

	it('says that the schema it names isn’t loaded, with its address', async () => {
		const url = 'https://shop.test/orders.schema.json';
		await show(`{"$schema": "${url}", "total": 5}`);
		await expect.element(page.getByRole('link', { name: url })).toBeVisible();
	});

	it('marks a key written twice', async () => {
		await show('{"id": 7, "name": "first", "name": "last"}');
		await expect
			.poll(() => document.querySelector('.au-repeated'))
			.toBeTruthy();
	});

	it('puts its own options over the text’s comments', async () => {
		await show(
			'shop:\n  # From the comment\n  name: Northwind\n  city: Oslo\n',
			{
				name: 'shop.yaml',
				options: { '$.shop.name': { description: 'From the options' } }
			}
		);
		await expect.poll(() => tooltipOf('Name')).toBe('From the options');
	});

	it('shows numbers in the outline as written in the text', async () => {
		localStorage.setItem(VIEW_KEY, 'outline');
		try {
			await show('{"price": 1.50, "count": 2}');
			await expect.element(page.getByText('1.50')).toBeVisible();
		} finally {
			localStorage.removeItem(VIEW_KEY);
		}
	});

	it('keeps the table’s sort while its outline shows', async () => {
		await show('[{"sku": "A-1", "qty": 2}, {"sku": "B-2", "qty": 5}]');
		await expect.poll(() => table()).toBeTruthy();
		heading('Qty').querySelector('button')!.click();
		const sorted = () => table() && heading('Qty').getAttribute('aria-sort');
		await expect.poll(sorted).toMatch(/ending/);
		const was = sorted();
		const view = page.getByRole('combobox', { name: t('common.showAs') });
		await view.selectOptions(t('app.paneOutline'));
		await expect.poll(() => table()).toBeNull();
		await view.selectOptions(t('app.preview'));
		await expect.poll(sorted).toBe(was);
	});

	it('asks whether a CSV’s first line is its header, and splits a column into lists', async () => {
		await page.viewport(1000, 900);
		await show('101,102\n5,"red, blue"\n3,green\n8,"blue, green"\n', {
			name: 'stores.csv'
		});
		await page
			.getByRole('button', { name: t('document.useFirstLine') })
			.click();
		await expect.poll(() => table() && keys()).toEqual(['101', '102']);
		rightClick(heading('102'));
		await page
			.getByText(t('menu.splitList', { separator: ',' }), { exact: false })
			.click();
		await expect
			.poll(() => document.querySelectorAll('.au-table .au-chip').length)
			.toBeGreaterThan(3);
	});

	it('goes by what the content type says of a CSV’s first line', async () => {
		await show('sku,name\nA-1,Mug\nB-2,Jar\n', {
			name: 'items.csv',
			type: 'text/csv; header=absent'
		});
		await expect
			.poll(() => table() && keys())
			.toEqual(['column 1', 'column 2']);
	});

	it('reads a response once, for the list and the page both', async () => {
		const text = JSON.stringify([
			{ sku: 'read-once', qty: 1 },
			{ sku: 'B-2', qty: 2 }
		]);
		const parse = vi.spyOn(JSON, 'parse');
		await show(text);
		await expect.poll(() => table()).toBeTruthy();
		expect(parse.mock.calls.filter(([t]) => t === text)).toHaveLength(1);
		parse.mockRestore();
	});

	it('marks the keys it has notes on', async () => {
		await show('{"title": "Mug", "canonical": "https://shop.test/mug"}', {
			notes: [{ path: ['canonical'], text: 'Names another address.' }]
		});
		await expect
			.poll(() => document.querySelectorAll('.au-key-note').length)
			.toBe(1);
	});

	it('starts afresh on another response, and stays while the list grows', async () => {
		const list = (n: number) =>
			Array.from({ length: n }, (_, i) =>
				capture(`[{"sku": "A", "qty": ${i}}, {"sku": "B", "qty": 5}]`, {
					id: i + 1,
					name: `r${i + 1}`
				})
			);
		const sorted = () => table() && heading('Qty').getAttribute('aria-sort');
		const view = await show('', {}, list(2));
		const open = (name: string) =>
			page.getByRole('button', { name: new RegExp(name) }).click();
		await open('r1');
		await expect.poll(() => table()).toBeTruthy();
		const plain = sorted();
		heading('Qty').querySelector('button')!.click();
		await expect.poll(sorted).not.toBe(plain);
		const chosen = sorted();
		await view.rerender({ captures: list(3) });
		await expect
			.element(page.getByRole('button', { name: /r3/ }))
			.toBeVisible();
		expect(sorted()).toBe(chosen);
		await open('r2');
		await expect.poll(sorted).toBe(plain);
	});

	it('shows a body that doesn’t read as its text, saying why', async () => {
		await show('{"a": 1,, "b": 2}');
		await expect
			.element(page.getByText(/doesn't read as data, so it shows as text/))
			.toBeVisible();
		await expect.element(page.getByText('{"a": 1,, "b": 2}')).toBeVisible();
		expect(document.querySelector('[role=alert]')).toBeNull();
	});

	it('shows a body cut off partway as far as it goes', async () => {
		await show(
			'{"orders": [{"sku": "A-1", "qty": 2}, {"sku": "B-2", "qty": 5}, {"sku": "C'
		);
		await expect.element(page.getByText(t('extension.cutOff'))).toBeVisible();
		await expect.element(page.getByText('B-2')).toBeVisible();
	});

	it.each([
		['a trailing comma', '{"@type": "Broken",}'],
		['a line break in a text', '{"@type": "Product", "name": "Big\nmug"}'],
		['an unescaped quote', '{"@type": "Product", "name": "A 5" mug"}'],
		['HTML entities', '{&quot;@type&quot;: &quot;Product&quot;}'],
		[
			'an HTML comment around it',
			'<!--\n{"@type": "Product", "name": "Mug"}\n-->'
		],
		[
			'a template left unfilled',
			'{"@type": "Product", "price": {{ product.price }}}'
		],
		['a cut end', '{"@type": "Product", "name": "Mug", "offers": {"pri']
	])(
		'shows a JSON-LD block with %s as written, under why search engines ignore it',
		async (_, text) => {
			await show(text, { invalidJson: 'the reason' });
			await expect
				.poll(alerts)
				.toEqual([expect.stringContaining('the reason')]);
			await expect
				.poll(() => document.querySelector('pre.code-block')?.textContent)
				.toBe(text);
		}
	);

	it('says why an empty JSON-LD block is ignored', async () => {
		await show('', { invalidJson: 'the reason' });
		await expect.poll(alerts).toEqual([expect.stringContaining('the reason')]);
	});
});
