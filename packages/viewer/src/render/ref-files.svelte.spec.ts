import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import Preview from './Preview.svelte';
import { renderView, showWithFiles, table, text } from './table-testing';

describe('references to other files', () => {
	it('a $ref to another file in the opened folder opens what it points at there, and that file’s own references', async () => {
		const files: Record<string, Blob> = {
			'defs/common.json': new Blob([
				JSON.stringify({
					money: { $ref: '#/amount' },
					amount: { type: 'number', minimum: 0 }
				})
			])
		};
		await showWithFiles(
			{
				fields: [
					{ name: 'total', schema: { $ref: './defs/common.json#/money' } },
					{ name: 'tax', schema: { $ref: 'defs/gone.json#/money' } },
					{ name: 'note', schema: { $ref: 'defs/common.json#/nothing' } },
					{ name: 'web', schema: { $ref: 'https://example.com/a.json#/x' } }
				]
			},
			files
		);
		const refs = () => [
			...table().querySelectorAll<HTMLButtonElement>('button.au-ref')
		];
		await expect
			.poll(() => refs().map((b) => b.textContent?.trim()))
			.toEqual(['money']);
		// A file or a place the folder lacks is not found; a URL stays unread.
		expect(
			[...table().querySelectorAll('.au-ref .badge')].map((b) =>
				b.textContent?.trim()
			)
		).toEqual([
			t('value.refNotFound'),
			t('value.refNotFound'),
			t('value.refExternal')
		]);
		refs()[0].click();
		// What `money` holds is itself a reference, into its own file.
		const opened = () => table().querySelector('td[colspan]');
		const inner = () =>
			opened()?.querySelector<HTMLButtonElement>('.au-ref button');
		await expect.poll(() => inner()?.textContent?.trim()).toBe('amount');
		inner()!.click();
		await expect.poll(() => opened()?.textContent).toMatch(/Minimum\s*0/);
	});

	it('without a folder, a $ref to another file stays one', async () => {
		await renderView(Preview, {
			value: { name: 'total', schema: { $ref: 'defs/common.json#/money' } }
		});
		await expect.poll(text).toContain(t('value.refExternal'));
		expect(text()).not.toContain(t('value.refNotFound'));
	});
});
