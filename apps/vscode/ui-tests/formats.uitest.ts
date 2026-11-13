// Formats beyond JSON, opened from the Explorer as the web app's sidebar opens them, and text
// that is in no file yet: the web app's paste.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	example,
	explorerMenu,
	explorerRow,
	headings,
	preview,
	previewShows,
	runCommand,
	withVSCode
} from './harness.ts';

const notes = `---
title: Release notes
version: 2.4.0
---

# What changed

| Area   | Change              |
| ------ | ------------------- |
| Export | Pages open offline  |
| Tables | Columns pin to edge |
`;

void test('a markdown file opens from the Explorer: front matter as fields, its table as a table', () =>
	withVSCode(
		'markdown',
		{ files: { 'notes.md': notes } },
		async ({ page, step }) => {
			await step('right-click notes.md → Open Preview to the Side');
			await explorerMenu(page, 'notes.md', 'Open Preview to the Side');

			await step('the front matter, the heading, and the table');
			const view = preview(page);
			await previewShows(view, 'Release notes');
			await previewShows(view, 'What changed');
			assert.deepEqual(await headings(view), ['Area', 'Change']);
		}
	));

void test('a lyrics file opens from the Explorer; a sound file is not offered', () =>
	withVSCode(
		'lyrics',
		{
			files: {
				'song.lrc':
					'[ti:Morning]\n[00:01.00]Wake up, the kettle sings\n[00:04.50]Light on the window\n',
				'song.wav': 'RIFF'
			}
		},
		async ({ page, step }) => {
			await step('right-click song.wav: no Open Preview to the Side');
			await explorerRow(page, 'song.wav').click({ button: 'right' });
			await page.locator('.context-view .monaco-menu').waitFor();
			assert.equal(
				await page
					.locator('.context-view .action-label', {
						hasText: 'Open Preview to the Side'
					})
					.count(),
				0
			);
			await page.keyboard.press('Escape');

			await step('right-click song.lrc → Open Preview to the Side');
			await explorerMenu(page, 'song.lrc', 'Open Preview to the Side');

			await step('the lyrics, line by line');
			const view = preview(page);
			await previewShows(view, 'Wake up, the kettle sings');
			await previewShows(view, 'Light on the window');
		}
	));

void test('JSON pasted into a new, unsaved editor previews, as pasting into the web app does', () =>
	withVSCode('untitled', {}, async ({ page, step, replaceText }) => {
		await step('a new editor (Ctrl+N), JSON pasted in');
		await page.keyboard.press('Control+N');
		await page.locator('.tab.active', { hasText: 'Untitled-1' }).waitFor();
		await replaceText(
			JSON.stringify([
				{ sku: 'A-1', price: 10 },
				{ sku: 'B-2', price: 20 }
			])
		);

		await step(
			'Arbitrary UI: Open Preview to the Side from the Command Palette'
		);
		await runCommand(page, 'Arbitrary UI: Open Preview to the Side');

		await step('a table of the pasted rows');
		const view = preview(page);
		assert.deepEqual(await headings(view), ['SKU', 'Price']);
		await previewShows(view, 'B-2');

		// It has no saved text to wait for: the preview follows what's typed.
		await step('paste other rows: the preview follows, with nothing to save');
		await page
			.locator('.editor-group-container')
			.first()
			.locator('.tab')
			.click();
		await replaceText(JSON.stringify([{ sku: 'C-3', price: 30 }]));
		await previewShows(view, 'C-3');
	}));

void test('a table in the preview sorts by a column, as in the web app', () =>
	withVSCode(
		'sort',
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step('right-click 01-orders.json → Open Preview to the Side');
			await explorerRow(page, '01-tables').click();
			await explorerMenu(page, '01-orders.json', 'Open Preview to the Side');
			const view = preview(page);
			await previewShows(view, 'ORD-202600001');

			await step(
				'click the Amount heading twice: each currency together, largest first'
			);
			const table = view.locator('.au-table').first();
			const amount = table
				.locator(':scope > thead th', { hasText: /^\s*Amount\s*$/ })
				.locator('.au-th-sort');
			await amount.click();
			await amount.click();

			const column = (key: string) =>
				table.locator(`:scope > tbody td[data-key="${key}"]`).allInnerTexts();
			const amounts = await column('amount');
			const currencies = (await column('currency')).map((c) => c.trim());
			const numbers = amounts.map((a) => Number(a.replace(/[^\d.]/g, '')));
			assert.ok(numbers.length > 2, amounts.join(' | '));
			// Money in several currencies sorts by currency, then by amount (as sort.spec.ts says).
			const runs = currencies.filter((c, i) => c !== currencies[i - 1]);
			assert.deepEqual(runs, [...new Set(currencies)], currencies.join(' | '));
			for (const c of runs) {
				const own = numbers.filter((_, i) => currencies[i] === c);
				assert.deepEqual(
					own,
					[...own].sort((a, b) => b - a),
					c
				);
			}
		}
	));
