// Holds the scenarios `scripts/measure.ts` runs: a reader's visit to N orders (the 100k-row example
// repeated, fresh ids), as steps for lib/measure.ts.
import { createWriteStream, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CDPSession, Page } from 'playwright';
import { painted, tableShown } from './app.ts';
import { summarizeSnapshot } from './heap-snapshot.ts';
import { MILLION_DIR, writeOrdersFile } from './huge-table.ts';
import type { Scenario, Step } from './measure.ts';

/** Holds how long a big table's waits may take: a million rows open in about a minute unthrottled. */
const LONG = 600_000;

const open = (rows: number, ...files: string[]): Step => ({
	name: `open ${rows.toLocaleString('en')} rows`,
	run: async ({ page }) => {
		await page.locator('input[type=file]').first().setInputFiles(files);
		await tableShown(page, rows, LONG);
	}
});

/**
 * Runs `act` and gives the main thread's busy time meanwhile (script, style, layout, paint), in ms.
 * A pass paced by frames takes the same wall time however busy each frame is, until frames drop.
 */
async function busy(cdp: CDPSession, act: () => Promise<unknown>) {
	await cdp.send('Performance.enable');
	const task = async () =>
		(await cdp.send('Performance.getMetrics')).metrics.find(
			(m) => m.name === 'TaskDuration'
		)!.value;
	const before = await task();
	await act();
	return { ms: Math.round(((await task()) - before) * 1000) };
}

/** Clicks Next page `pages` times, each once the page before is painted: every click draws a new page of rows. */
const pageThrough = (pages: number): Step => ({
	name: `next page ×${pages}, busy`,
	run: ({ page, cdp }) =>
		busy(cdp, async () => {
			const next = page.getByRole('button', { name: 'Next page' }).first();
			for (let i = 0; i < pages; i++) {
				await next.click();
				await painted(page);
			}
		})
});

/**
 * Scrolls an unpaged table down `screens` screens, a fifth of a screen a frame: the window draws
 * the rows that come into view each frame.
 */
const scrollThrough = (screens: number): Step => ({
	name: `scroll ${screens} screens, busy`,
	run: ({ page, cdp }) =>
		busy(cdp, () =>
			page.evaluate(async (screens) => {
				const body = document.querySelector('table.windowed tbody');
				if (!body)
					throw new Error(
						"No unpaged table: the aui file beside the data wasn't applied."
					);
				let box = body.parentElement;
				const scrolls = (el: HTMLElement) =>
					el.scrollHeight > el.clientHeight + 1
					&& /auto|scroll/.test(getComputedStyle(el).overflowY);
				while (box && !scrolls(box)) box = box.parentElement;
				const scroller = box ?? document.scrollingElement!;
				const step = scroller.clientHeight / 5;
				const frame = () => new Promise((r) => requestAnimationFrame(r));
				for (let i = 0; i < screens * 5; i++) {
					scroller.scrollTop += step;
					await frame();
				}
				await frame();
			}, screens)
		)
});

/**
 * Leaves the page alone for 10 s, named by the time alone so far (`total`): a table reads its
 * columns ahead in idle moments, and the heap shows it.
 */
const idle = (total: number): Step => ({
	name: `left idle ${total} s`,
	untimed: true,
	run: ({ page }) => page.waitForTimeout(10_000)
});

/** Reads the heap of the app with no file open, as a baseline. */
const noFile: Step = {
	name: 'app open, no file',
	untimed: true,
	run: async () => {}
};

// The table's own box, by its placeholder ("Search 1,000,000 items…"): the header's searches the document.
const searchBox = (page: Page) =>
	page.getByPlaceholder(/^Search [\d,]+ items?…$/).first();

/** Finds a search's count once it's done ("1,234 of 100,000"); while streaming it says it's searching. */
const doneCount = (page: Page) => page.getByText(/^[\d,]+ of [\d,]+$/).first();

/**
 * Searches for `query` and waits until its count is done and differs from the one before: the
 * previous search's count is still on screen as the next one starts. `query` must match a
 * different number of items than the search before it.
 */
const search = (query: string, label: string): Step => ({
	name: `search "${query}" (${label})`,
	run: async ({ page }) => {
		if (!(await searchBox(page).isVisible()))
			await page.getByRole('button', { name: 'Search items' }).first().click();
		const shown = (await doneCount(page).isVisible())
			? await doneCount(page).elementHandle()
			: null;
		const before = await shown?.textContent();
		await searchBox(page).fill(query);
		if (!shown) return doneCount(page).waitFor({ timeout: LONG });
		await page.waitForFunction(
			([count, before]) => {
				const text = count.textContent?.trim() ?? '';
				return /^[\d,]+ of [\d,]+$/.test(text) && text !== before?.trim();
			},
			[shown, before] as const,
			{ timeout: LONG, polling: 'raf' }
		);
	}
});

const sort = (column: string): Step => ({
	name: `sort by ${column}`,
	run: ({ page }) =>
		page.locator(`th[data-key="${column}"] button`).first().click()
});

const groupMenuItem = (page: Page) =>
	page.locator('[role^=menuitem]', { hasText: /^\s*Group\s*$/ }).first();

/**
 * Writes a heap snapshot to MILLION_DIR and prints what holds the heap, by kind of object, so a cut
 * can be aimed and its effect checked. A million rows' snapshot is several GB: take it at 100k.
 */
const heapSnapshot = (rows: number): Step => ({
	name: 'heap snapshot',
	untimed: true,
	run: async ({ cdp }) => {
		const out = join(MILLION_DIR, `heap-${rows}.heapsnapshot`);
		const stream = createWriteStream(out);
		const write = ({ chunk }: { chunk: string }) => stream.write(chunk);
		cdp.on('HeapProfiler.addHeapSnapshotChunk', write);
		await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
		cdp.off('HeapProfiler.addHeapSnapshotChunk', write);
		await new Promise((r) => stream.end(r));
		console.log(`snapshot: ${out}`);
		summarizeSnapshot(out);
	}
});

export interface ScenarioOptions {
	rows: number;
	format: 'json' | 'csv';
	/** Takes a heap snapshot where the scenario holds the most (`visit`: once grouped). */
	snapshot: boolean;
}

export const scenarios = {
	/** Opens the file, then leaves the page alone: time to a shown table, and the memory it holds. */
	open: ({ rows, format, snapshot }: ScenarioOptions): Scenario => {
		const file = writeOrdersFile(rows, format);
		return {
			name: `open-${rows}-${format}`,
			steps: [
				noFile,
				open(rows, file),
				...(snapshot ? [heapSnapshot(rows)] : []),
				idle(10),
				idle(20),
				idle(30)
			]
		};
	},
	/** Opens the file and pages through it: each page mounts a new page of rows, the default reader's way down. */
	page: ({ rows, format }: ScenarioOptions): Scenario => ({
		name: `page-${rows}-${format}`,
		steps: [noFile, open(rows, writeOrdersFile(rows, format)), pageThrough(20)]
	}),
	/** Opens the file unpaged (`pager: none`, from an aui file beside it) and scrolls down it. */
	scroll: ({ rows, format }: ScenarioOptions): Scenario => {
		const file = writeOrdersFile(rows, format);
		const aui = file.replace(/\.\w+$/, '.aui.json');
		writeFileSync(aui, '{ "$": { "pager": "none" } }');
		return {
			name: `scroll-${rows}-${format}`,
			steps: [noFile, open(rows, file, aui), scrollThrough(40)]
		};
	},
	/** Opens the file, searches twice, sorts three columns, groups and ungroups, then leaves it alone. */
	visit: ({ rows, format, snapshot }: ScenarioOptions): Scenario => {
		const file = writeOrdersFile(rows, format);
		return {
			name: `visit-${rows}-${format}`,
			steps: [
				noFile,
				open(rows, file),
				search('vienna', 'first'),
				search('vienna ship', 'next'),
				{
					name: 'clear the search',
					untimed: true,
					run: ({ page }) => searchBox(page).fill('')
				},
				sort('customer'),
				sort('amount'),
				sort('createdAt'),
				{
					name: 'open the status column menu',
					run: async ({ page }) => {
						await page
							.locator('th[data-key="status"]')
							.first()
							.click({ button: 'right' });
						await groupMenuItem(page).waitFor();
					}
				},
				{
					name: 'group by status',
					run: async ({ page }) => {
						await groupMenuItem(page).click();
						await page.getByRole('combobox', { name: 'Grouped by' }).waitFor();
					}
				},
				...(snapshot ? [heapSnapshot(rows)] : []),
				{
					name: 'ungroup',
					run: ({ page }) =>
						page.getByRole('button', { name: 'Ungroup' }).click()
				},
				idle(10),
				idle(20),
				idle(30)
			]
		};
	}
};
