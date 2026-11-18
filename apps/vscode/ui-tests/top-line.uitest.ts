// The preview's top line holds the document's search beside Show as and the display settings, in
// one row; the preview keeps no corner of its own for it.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	example,
	openFile,
	preview,
	previewShows,
	runCommand,
	withVSCode
} from './harness.ts';

const shots = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'..',
	'.scratch',
	'frederik',
	'vscode-top-line'
);
mkdirSync(shots, { recursive: true });

/** The top of the preview, the pointer over it (a corner shows on hover). */
async function shootTop(page: Page, name: string) {
	const frame = page
		.locator('iframe.webview.ready')
		.filter({ visible: true })
		.first();
	const box = (await frame.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + 200);
	await page.waitForTimeout(300);
	await page.screenshot({
		path: join(shots, `${name}.png`),
		clip: {
			x: box.x,
			y: box.y,
			width: box.width,
			height: 160
		}
	});
}

/** Each of the top line's controls: its height and its middle. */
const controls = (view: FrameLocator) =>
	view.locator('.top-line > :is(button, select)').evaluateAll((els) =>
		els.map((e) => {
			const r = e.getBoundingClientRect();
			return {
				name: e.getAttribute('aria-label') ?? e.textContent?.trim(),
				height: r.height,
				middle: r.top + r.height / 2
			};
		})
	);

test("the top line holds the document's search, level with Show as and the display settings", () =>
	withVSCode(
		'top-line',
		{ examples: [example('01-tables'), example('13-markdown')] },
		async ({ page, step }) => {
			await step('a markdown file and its preview');
			await openFile(page, '88-commonmark-and-tables.md');
			// Markdown's editor title has VS Code's own preview button, not this one.
			await runCommand(page, 'Open Arbitrary UI Preview to the Side');
			let view = preview(page);
			await previewShows(view, 'Receiving');
			await shootTop(page, 'markdown');

			await step('a JSON file and its preview');
			await page
				.locator('.tab[data-resource-name="88-commonmark-and-tables.md"]')
				.click();
			await openFile(page, '01-orders.json');
			view = preview(page);
			await previewShows(view, 'ORD-202600001');
			await shootTop(page, 'json');

			await step('the search is on the top line, the preview has no corner');
			const search = view
				.locator('.top-line')
				.getByRole('button', { name: 'Search the document' });
			await search.waitFor();
			assert.equal(await view.locator('.au-root .corner-tools').count(), 0);
			const row = await controls(view);
			assert.equal(row.length, 3, JSON.stringify(row));
			for (const c of row) {
				assert.equal(c.height, row[0].height, JSON.stringify(row));
				assert.ok(
					Math.abs(c.middle - row[0].middle) <= 0.5,
					JSON.stringify(row)
				);
			}

			await step('click it: the search opens, the box focused');
			await search.click();
			const box = view.getByRole('searchbox', { name: /Search keys/ });
			await box.waitFor();
			assert.equal(
				await box.evaluate((e) => e === document.activeElement),
				true
			);
			await box.fill('Jan Horvat');
			await view
				.getByRole('search')
				.getByText('Jan Horvat')
				.first()
				.waitFor({ timeout: 10_000 });
			await shootTop(page, 'json-search-open');

			await step('Escape closes it, the keyboard back on the button');
			await page.keyboard.press('Escape');
			await view.getByRole('search').waitFor({ state: 'hidden' });
			assert.equal(
				await search.evaluate((e) => e === document.activeElement),
				true
			);

			await step('Ctrl+F in the preview opens it too');
			await view.locator('.au-table').first().click();
			await page.keyboard.press('Control+F');
			await box.waitFor();

			await step(
				'Show as → Outline: no search button, the outline has its own'
			);
			await page.keyboard.press('Escape');
			await view
				.getByRole('combobox', { name: 'Show as' })
				.selectOption('outline');
			await view.getByRole('tree', { name: 'Outline' }).waitFor();
			assert.equal(await search.count(), 0);
		}
	));
