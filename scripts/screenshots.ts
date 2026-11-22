/**
 * Regenerate the VS Code extension screenshots.
 *
 * The annotation library is vendored in ./screenshots/lib (from FreHu/annotated-screenshots,
 * MIT); the VS Code build is the same pinned one the UI tests use
 * (apps/vscode/ui-tests/harness.ts). The PNGs land in screenshots/vscode-screenshot/.
 *
 *   npm run screenshots
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { FrameLocator, Locator, Page } from 'playwright';
import {
	clickOpenPreview,
	example,
	openFile,
	preview,
	withVSCode
} from '../apps/vscode/ui-tests/harness.ts';
import { annotate } from './screenshots/lib/annotate.mjs';
import { screenshotDir } from './lib/screenshot-dir.ts';

const outDir = screenshotDir('vscode-screenshot');
mkdirSync(outDir, { recursive: true });

/** Describes one callout: an element to point at, its text, and where the label sits. */
interface Callout {
	target: { locator: Locator };
	text: string;
	labelX?: number;
}

async function capture(
	name: string,
	file: string,
	callouts: (page: Page, view: FrameLocator) => Callout[]
) {
	await withVSCode(
		`screenshots-${name}`,
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step(`open ${file}`);
			await openFile(page, file);

			await step('open the preview to the side');
			await clickOpenPreview(page);

			const view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
			await page.waitForTimeout(1200);
			// Drop the harness's step banner so the frame is only VS Code and the extension.
			await page.evaluate(() =>
				document.getElementById('ui-test-step')?.remove()
			);

			await annotate(page, callouts(page, view));

			const out = join(outDir, `${name}.png`);
			await page.screenshot({ path: out });
			console.log(`wrote ${out}`);
		}
	);
}

await capture('preview-annotated', '01-orders.json', (page, view) => [
	{
		target: {
			locator: page.locator('.tab', { hasText: '01-orders.json' }).first()
		},
		text: 'the source file',
		labelX: 300
	},
	{
		target: { locator: view.locator('.au-table thead th').first() },
		text: 'columns become headings',
		labelX: 700
	}
]);

await capture(
	'hints-css-annotated',
	'04-orders-with-hints-and-css.json',
	(_page, view) => [
		{
			target: { locator: view.locator('.au-table thead th').first() },
			text: 'hints rename, reorder and date-format the columns',
			labelX: 640
		}
	]
);
