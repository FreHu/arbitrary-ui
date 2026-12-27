// Covers: CSV columns in the text editor
// A CSV file's text in VS Code's own editor, its columns colored as the web app's editor colors
// them: each column in its own color, the delimiters muted. The language mode reads CSV.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Page } from 'playwright';
import { openFile, session } from './harness.ts';

/** Reads the colors of the pieces of the editor's line that holds `text`, in order. */
const colorsOn = (page: Page, text: string) =>
	page
		.locator('.editor-group-container.active .view-line', { hasText: text })
		.first()
		.evaluate((line) =>
			[...line.querySelectorAll('span > span')].map((s) => ({
				text: s.textContent,
				color: getComputedStyle(s).color
			}))
		);

describe('CSV columns in the text editor', () => {
	const vs = session('column-colors', {
		files: {
			'colors.csv':
				'sku,name,price,stock,note,extra\nA-1,"Desk, oak",549,3,ok,x\n'
		}
	});

	test("a CSV file's columns each take a color, the delimiters another, and its language reads CSV", () =>
		vs.run('csv-columns', async ({ page, step }) => {
			await step('open colors.csv as text');
			await openFile(page, 'colors.csv');
			await page
				.locator('.statusbar-item', { hasText: /^CSV$/ })
				.first()
				.waitFor();

			await step(
				'the second line: five colors for five columns, then the first again'
			);
			let pieces: { text: string | null; color: string }[] = [];
			for (let i = 0; i < 50; i++) {
				pieces = await colorsOn(page, 'A-1');
				if (new Set(pieces.map((p) => p.color)).size >= 5) break;
				await page.waitForTimeout(100);
			}
			const of = (t: string) => pieces.find((p) => p.text === t)?.color;
			const fields = ['A-1', '"Desk, oak"', '549', '3', 'ok'].map(of);
			assert.equal(new Set(fields).size, 5, JSON.stringify(pieces));
			assert.equal(of('x'), of('A-1'));
			const delimiter = pieces.find((p) => p.text === ',')?.color;
			assert.ok(delimiter && !fields.includes(delimiter));
			await page.screenshot({
				path: join(
					import.meta.dirname,
					'../../../screenshots/vscode-ui-tests/column-colors.png'
				)
			});
		}));
});
