/**
 * Re-renders a table nested three deep and fails if it takes long. The MIDI song's notes,
 * grouped by pitch with a group open, once took two minutes per re-render (see the comment on
 * `inputRows` in TableView): every change of the formatting settings, and once a minute the
 * clock for relative dates, froze the page.
 *
 *   node scripts/check-nested-rerender.ts
 */
import { chromium } from 'playwright';
import { APP_URL as URL, loadExample } from './lib/app.ts';

/** It runs in about 0.2 s, against 129 s in the case above; anything near a second is a regression. */
const LIMIT_MS = 2000;

const browser = await chromium.launch();
// Tall enough for the column menu to open whole under the heading.
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
try {
	await page.goto(URL);
	await loadExample(page, '32-midi-song');
	await page.locator('.au-expand', { hasText: '47 items' }).click();
	const th = page.locator('th[data-key="midi"]').first();
	await th.waitFor();
	// The menu opens where the pointer is, so the event carries the heading's position.
	const box = (await th.boundingBox())!;
	await th.dispatchEvent('contextmenu', {
		bubbles: true,
		cancelable: true,
		clientX: box.x + 5,
		clientY: box.y + 5
	});
	// Clicked as an event: where the menu lands on screen doesn't matter here.
	await page
		.getByRole('menuitemradio', { name: 'Group', exact: true })
		.dispatchEvent('click');
	// The largest group, listed first, opened: a table and a piano roll inside the grouped table.
	await page.locator('.au-grouped ~ * .au-expand').first().click();
	await page.locator('.au-piano-roll').nth(2).waitFor();

	const start = Date.now();
	await page
		.locator('select[aria-label="Date style"]')
		.selectOption('relative', { timeout: 300_000 });
	await page.evaluate(
		() => new Promise<void>((r) => requestAnimationFrame(() => r()))
	);
	const ms = Date.now() - start;
	console.log(`re-render with tables nested three deep: ${ms} ms`);
	if (ms > LIMIT_MS) {
		console.error(`slower than ${LIMIT_MS} ms`);
		process.exitCode = 1;
	}
} finally {
	await browser.close();
}
