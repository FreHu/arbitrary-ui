import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { readText } from '../source';
import Preview from './Preview.svelte';
import { bodyRows, renderView, rightClick } from './table-testing';
import './layout.css';

/** Reads `text` as a host reads it (`name` says markdown) and shows it with its text; the edits Save to hints would write. */
async function showText(text: string, hints: Hints = {}, name?: string) {
	let edits: HintEdit[] = [];
	const r = readText(text, name);
	await renderView(Preview, {
		value: r.value,
		text: r.text,
		hints,
		format: { locale: 'en-US', timeZone: 'UTC' },
		onviewedits: (e: HintEdit[]) => (edits = e)
	});
	return () => edits;
}

const code = () =>
	document.querySelector<HTMLElement>('.au-code-view pre')?.textContent;

const orders = `{
	"orders": [
		// the first one
		{ "id": 1, "city": "Brno" },
		{ "id": 2, "city": "Vienna" }
	]
}`;

describe('a table shown as code', () => {
	it('the menu switches it to the file’s text and back, each written as a hint', async () => {
		const edits = await showText(orders);
		await expect.poll(() => bodyRows().length).toBe(2);
		rightClick(bodyRows()[0].querySelector('td')!);
		await page.getByRole('menuitem', { name: 'Show as code' }).click();
		await expect
			.poll(code)
			.toBe(
				'[\n\t// the first one\n\t{ "id": 1, "city": "Brno" },\n\t{ "id": 2, "city": "Vienna" }\n]'
			);
		expect(document.querySelector('.au-table')).toBeNull();
		await expect.poll(edits).toEqual([
			{
				pattern: '$.orders',
				option: 'view',
				value: 'code'
			}
		]);

		await page.getByRole('button', { name: 'Show as table' }).click();
		await expect.poll(() => bodyRows().length).toBe(2);
		await expect.poll(edits).toEqual([]);
	});

	it('the columns button offers it too, under the column list', async () => {
		const many = JSON.stringify({
			orders: Array.from({ length: 30 }, (_, i) => ({
				id: i + 1,
				city: 'Brno'
			}))
		});
		await showText(many);
		await expect.poll(() => bodyRows().length).toBeGreaterThan(5);
		await page.getByRole('button', { name: /^Choose columns/ }).click();
		await page.getByRole('menuitem', { name: 'Show as code' }).click();
		// The file's own text: written without spaces.
		await expect.poll(code).toContain('"city":"Brno"');
		expect(document.querySelector('.au-table')).toBeNull();
	});

	it('a markdown table hinted as code shows its pipes; back to a table takes the hint off', async () => {
		const md = '# Prices\n\n| Item | Price |\n|:--|--:|\n| Tea | 3.50 |\n';
		const edits = await showText(
			md,
			{ '$.blocks[1].rows': { view: 'code' } },
			'prices.md'
		);
		await expect.poll(code).toBe('| Item | Price |\n|:--|--:|\n| Tea | 3.50 |');
		await page.getByRole('button', { name: 'Show as table' }).click();
		await expect.poll(() => bodyRows().length).toBe(1);
		await expect.poll(edits).toEqual([
			{
				pattern: '$.blocks[1].rows',
				option: 'view',
				value: undefined
			}
		]);
	});

	it('view json writes a YAML file’s list out as JSON, coloured, with Copy and no way to a table', async () => {
		await showText('orders:\n  - id: 1 # first\n', {
			'$.orders': { view: 'json' }
		});
		await expect.poll(code).toBe('[{"id":1}]');
		const pre = document.querySelector('.au-code-view pre')!;
		expect(pre.classList).toContain('au-json');
		expect(pre.querySelector('.au-syntax-number')).toBeTruthy();
		expect(
			page.getByRole('button', { name: 'Copy', exact: true }).query()
		).toBeTruthy();
		expect(
			page.getByRole('button', { name: 'Show as table' }).query()
		).toBeNull();
	});

	it('a masked value never shows as written: the masked values as JSON instead', async () => {
		await showText('{"keys": [{"name": "ci", "token": "sk_live_123456"}]}', {
			'$.keys': { view: 'code' },
			token: { mask: 'redact' }
		});
		await expect.poll(code).toBe('[{"name":"ci","token":"••••••••"}]');
		expect(code()).not.toContain('sk_live');
	});
});
