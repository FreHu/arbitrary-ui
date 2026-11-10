// Save to hints: what the reader sets in the preview's tables, written into the hints file beside
// the data, as the web app writes it into its Hints tab.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { clickOpenPreview, openFile, preview, withVSCode } from './harness.ts';

const people = JSON.stringify([
	{ name: 'Cleo', age: 41 },
	{ name: 'Ann', age: 29 },
	{ name: 'Bob', age: 35 }
]);

void test('a sort set in the preview is saved into the hints file, which then opens sorted', () =>
	withVSCode(
		'save-view',
		{ files: { 'people.json': people } },
		async ({ page, folder, step }) => {
			await step('open people.json and its preview');
			await openFile(page, 'people.json');
			await clickOpenPreview(page);
			const view = preview(page);

			await step('sort by Age: the strip offers to save it');
			await view
				.locator('th', { hasText: 'Age' })
				.locator('button')
				.first()
				.click();
			await view.locator('.au-save-view').waitFor();

			await step('Save to hints: people.hints.json is written');
			await view.getByRole('button', { name: 'Save to hints' }).click();
			await view.locator('.au-save-view').waitFor({ state: 'detached' });
			const hints = JSON.parse(
				readFileSync(join(folder, 'people.hints.json'), 'utf8')
			) as unknown;
			assert.deepEqual(hints, { $: { sort: { by: 'age', dir: 'asc' } } });

			await step('the preview keeps it sorted, now from the hints');
			assert.equal(
				await view.locator('th', { hasText: 'Age' }).getAttribute('aria-sort'),
				'ascending'
			);
		}
	));
