/**
 * Times a right-click menu on a table cell: from the contextmenu event until the frame that shows
 * the menu, and until the page answers again, on a small table and on the 100k-row one, at full
 * speed and with the CPU slowed down. The menu is the same size on both: a difference is work done
 * over the column's rows. The first open on a column counts its distinct values.
 *
 *   node scripts/check-menu-open.ts            (dev server; URL=http://localhost:5320 for a build)
 *   SLOWDOWN=4 node scripts/check-menu-open.ts (one CPU slowdown only; default 1 then 4)
 *   WAIT=3000 node scripts/check-menu-open.ts  (a pause after the table shows, as a reader takes)
 */
import { chromium, type Page } from 'playwright';
import { APP_URL as URL } from './lib/app.ts';

const CLICKS = 8;

interface Timing {
	/** From the contextmenu event to the frame after the one that painted the menu. */
	shown: number;
	/** Until the page answers again: work the menu left for after it showed included. */
	free: number;
}

async function openOnce(page: Page): Promise<Timing> {
	const cell = page.locator('.au-table tbody td[data-key="customer"]').nth(3);
	const box = (await cell.boundingBox())!;
	// Installed and awaited before the click: an evaluate still on its way can lose the race to
	// the input event.
	await page.evaluate(() => {
		const w = window as unknown as { menuTiming?: Promise<Timing> };
		w.menuTiming = new Promise<Timing>((resolve) => {
			addEventListener(
				'contextmenu',
				(e) => {
					const start = e.timeStamp;
					const wait = () => {
						if (!document.querySelector('[role=menu]'))
							return requestAnimationFrame(wait);
						// A frame starting after the one it was added in: that one has painted it.
						requestAnimationFrame((frame) => {
							const shown = frame - start;
							// Two frames and two tasks later, whatever was queued behind the menu has run.
							requestAnimationFrame(() =>
								setTimeout(() =>
									setTimeout(() =>
										resolve({ shown, free: performance.now() - start })
									)
								)
							);
						});
					};
					wait();
				},
				{ once: true, capture: true }
			);
		});
	});
	await page.mouse.click(box.x + 20, box.y + box.height / 2, {
		button: 'right'
	});
	const t = await page.evaluate(
		() => (window as unknown as { menuTiming: Promise<Timing> }).menuTiming
	);
	await page.keyboard.press('Escape');
	await page.locator('[role=menu]').waitFor({ state: 'detached' });
	return { shown: Math.round(t.shown), free: Math.round(t.free) };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

const browser = await chromium.launch();
try {
	const slowdowns = process.env.SLOWDOWN
		? [Number(process.env.SLOWDOWN)]
		: [1, 4];
	for (const slowdown of slowdowns) {
		for (const example of ['orders', 'huge-table']) {
			console.log(`CPU ÷${slowdown} ${example}: loading…`);
			const page = await browser.newPage({
				viewport: { width: 1400, height: 900 }
			});
			await page.goto(`${URL}?example=${example}`);
			await page
				.locator('.au-table tbody td[data-key="customer"]')
				.nth(3)
				.waitFor({ timeout: 60_000 });
			const cdp = await page.context().newCDPSession(page);
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
			// A reader takes a moment to reach for a cell; the table uses it to read ahead.
			await page.waitForTimeout(Number(process.env.WAIT ?? 0));
			const times: Timing[] = [];
			for (let i = 0; i < CLICKS; i++) times.push(await openOnce(page));
			const shown = times.map((t) => t.shown);
			const free = times.map((t) => t.free);
			console.log(
				`CPU ÷${slowdown} ${example}: shown median ${median(shown)} ms (${shown.join(', ')}); free median ${median(free)} ms (${free.join(', ')})`
			);
			await page.close();
		}
	}
} finally {
	await browser.close();
}
