// The picked capture shows through the document layer every host shares, as the other hosts show it.
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { aliasBomb } from '@arbitrary-ui/core/infer/infer-testing';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
import { VIEW_KEY } from '@arbitrary-ui/viewer/render/views';
import {
	heading,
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
	more: { name?: string; options?: AuiOptions; invalidJson?: string } = {}
) {
	const capture: Capture = {
		id: 1,
		method: 'GET',
		url: `https://shop.test/api/${more.name ?? 'orders'}`,
		status: 200,
		text,
		at: 0,
		count: 1,
		...more
	};
	return render(CaptureBrowser, {
		captures: [capture],
		settings: new DisplaySettings(nowhere),
		empty
	});
}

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

	it('announces why a JSON-LD block search engines ignore doesn’t show', async () => {
		await show('{"@type": "Broken",}', { invalidJson: 'trailing comma' });
		await expect.element(page.getByRole('alert')).toBeVisible();
	});
});
