/**
 * Checks exported pages and the web app through WebDriver. A press here is the element's own
 * click(): on the simulator, touches made by safaridriver land beside their target. The UI tests in
 * ui-tests/ put a real finger on the page.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import type { Session } from '../lib/webdriver.ts';
import { MANY, PRICES } from './data.ts';
import type { Result } from './summary.ts';

/** Reaches what the checks need of the phone besides its Safari. */
export interface Phone {
	safari: Pick<Session, 'goto' | 'run'>;
	/** Keeps a picture of the screen under `name`. */
	picture(name: string): Promise<void>;
	/** Switches the phone between light and dark. */
	appearance(mode: 'light' | 'dark'): Promise<void>;
}

/** Names the pages the build exports (pages.ts), with the type of the file each is made of. */
export const PAGES = {
	prices: 'csv',
	orders: 'csv',
	report: 'md',
	pictures: 'md',
	compared: 'json'
} as const;

declare const pageErrors: string[];

/** Makes the checks one after another: one that fails is noted, and the next still runs. */
export async function checkPages(phone: Phone, pages: string, app: string) {
	const { safari } = phone;
	const results: Result[] = [];

	/** Runs one check, pictures the screen however it ends, and fails it on an error in the page too. */
	async function check(name: string, run: () => Promise<string | void>) {
		const result: Result = { name, outcome: 'passed' };
		const wrong: string[] = [];
		try {
			result.note = (await run()) ?? undefined;
		} catch (e) {
			wrong.push(e instanceof Error ? e.message : String(e));
		}
		try {
			const errors = await safari.run(() => pageErrors);
			if (errors.length) wrong.push(`the page says: ${errors.join('; ')}`);
		} catch (e) {
			wrong.push(`the page's errors can't be read: ${String(e)}`);
		}
		if (wrong.length) {
			result.outcome = 'failed';
			result.note = wrong.join('. ');
		}
		results.push(result);
		console.log(
			`${result.outcome}: ${name}${result.note ? ` (${result.note})` : ''}`
		);
		await phone
			.picture(`${String(results.length).padStart(2, '0')} ${name}`)
			.catch((e: unknown) => console.warn(`No picture: ${String(e)}`));
	}

	/** Waits until `fn` gives something other than false, null or undefined, and gives that. */
	async function until<A extends unknown[], T>(
		what: string,
		fn: (...args: A) => T,
		...args: A
	): Promise<Exclude<T, false | null | undefined>> {
		for (const end = Date.now() + 60_000; ; await sleep(200)) {
			const got = await safari.run(fn, ...args);
			if (got !== false && got !== null && got !== undefined)
				return got as Exclude<T, false | null | undefined>;
			if (Date.now() > end) throw new Error(`${what}: not within 60 s`);
		}
	}

	/** Clicks what `css` finds first, once it is there. */
	const press = (css: string) =>
		until(
			`something to press at ${css}`,
			(css) => {
				const found = document.querySelector<HTMLElement>(css);
				found?.click();
				return found !== null;
			},
			css
		);
	/** Waits until the column `key` reads `values`, top to bottom. */
	const column = (key: string, values: string[]) =>
		until(
			`${key} reading ${values.join(', ')}`,
			(key, wanted) =>
				[...document.querySelectorAll(`tbody .au-td[data-key="${key}"]`)]
					.map((td) => td.textContent.trim())
					.join() === wanted,
			key,
			values.join()
		);
	const text = (wanted: string) =>
		until(
			`the text “${wanted}”`,
			(wanted) => document.body.innerText.includes(wanted),
			wanted
		);
	const open = (page: keyof typeof PAGES) =>
		safari.goto(`${pages}/${page}.html`);

	const byPrice = PRICES.toSorted((a, b) => a.price - b.price);

	await check('Exported page: a small table opens', async () => {
		await open('prices');
		await column(
			'item',
			PRICES.map((p) => p.item)
		);
	});
	await check('Exported page: sorts by a column', async () => {
		await press('th[data-key="price"] .au-th-sort');
		await column(
			'item',
			byPrice.map((p) => p.item)
		);
	});
	await check('Exported page: filters a column', async () => {
		await press('th[data-key="city"] .au-th-filter');
		await press('[role="dialog"] button.only[aria-label*="Brno"]');
		// The filter applies once a tap beside it closes it.
		await safari.run(() => {
			document.body.dispatchEvent(
				new PointerEvent('pointerdown', { bubbles: true })
			);
		});
		await column(
			'item',
			byPrice.filter((p) => p.city === 'Brno').map((p) => p.item)
		);
	});
	await check('Exported page: follows the phone into dark mode', async () => {
		const background = () =>
			safari.run(() => getComputedStyle(document.body).backgroundColor);
		const light = await background();
		await phone.appearance('dark');
		await until(
			'dark colors',
			(light) =>
				document.documentElement.dataset.colorScheme === 'dark'
				&& getComputedStyle(document.body).backgroundColor !== light,
			light
		);
	});
	await phone
		.appearance('light')
		.catch((e: unknown) => console.warn(`Still dark: ${String(e)}`));
	await check(`Exported page: ${MANY} rows open`, async () => {
		const start = Date.now();
		await open('orders');
		await text(`of ${MANY.toLocaleString('en')}`);
		return `${Date.now() - start} ms on the Mac's processor`;
	});
	await check(
		'Exported page: a wide table scrolls to its last column',
		async () => {
			const page = await until('the last column in view', () => {
				const box = document.querySelector('.au-table-box');
				const last = box?.querySelector('tbody .au-td[data-key="last"]');
				if (!box || !last || box.scrollWidth <= box.clientWidth) return false;
				box.scrollLeft = box.scrollWidth;
				const { left, right } = last.getBoundingClientRect();
				return (
					left >= 0
					&& right <= innerWidth + 1 && {
						wide: document.documentElement.scrollWidth,
						screen: innerWidth
					}
				);
			});
			if (page.wide > page.screen)
				throw new Error(
					`the page itself is ${page.wide} px wide on a ${page.screen} px screen`
				);
		}
	);
	await check(
		'Exported page: the pager scrolls clear of the bar of Safari',
		async () => {
			const place = () =>
				until('the pager', () => {
					const pager = document.querySelector('.au-table-block .pager');
					if (!pager) return false;
					const { top, bottom } = pager.getBoundingClientRect();
					return {
						top: Math.round(top),
						bottom: Math.round(bottom),
						shown: innerHeight,
						scrolled: Math.round(scrollY)
					};
				});
			const opened = await place();
			await safari.run(() =>
				scrollTo(0, document.documentElement.scrollHeight - innerHeight)
			);
			// Safari settles where the page is only after the script has ended.
			await sleep(2000);
			const { top, bottom, shown, scrolled } = await place();
			const told = `ends at ${opened.bottom} of ${opened.shown} px when the page opens, at ${bottom} of ${shown} px scrolled down by ${scrolled} px`;
			if (top < 0 || bottom > shown) throw new Error(`it ${told}`);
			return told;
		}
	);
	await check('Exported page: searches all rows', async () => {
		await press('.search-rows');
		await until('the search field', () => {
			const field = document.querySelector<HTMLInputElement>(
				'.au-table-toolbar input[type="search"]'
			);
			if (!field) return false;
			field.value = 'ORD-09876';
			field.dispatchEvent(new Event('input', { bubbles: true }));
			return true;
		});
		await column('id', ['ORD-09876']);
	});
	await check('Exported page: a report draws its chart', async () => {
		await open('report');
		await text('Sales by region');
		const bars = await until('bars', () => {
			const drawn = [
				...document.querySelectorAll('figure.au-bars .chart-svg rect')
			].filter((bar) => {
				const { width, height } = bar.getBoundingClientRect();
				return width > 1 && height > 1;
			}).length;
			return drawn > 0 && drawn;
		});
		// Four regions, each split into two channels.
		if (bars < 8) throw new Error(`${bars} bars, not 8`);
	});
	await check('Exported page: a comparison opens', async () => {
		await open('compared');
		await column('name', [
			'Desk lamp',
			'Office chair',
			'Headphone hook',
			'Bookshelf'
		]);
	});
	await check('Exported page: pictures show', async () => {
		await open('pictures');
		await until('two pictures', () => {
			const images = [...document.querySelectorAll('img')];
			return images.length === 2 && images.every((i) => i.naturalWidth > 0);
		});
	});

	await check(
		'Exported page: nothing is left of the copy for where no script runs',
		async () => {
			for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
				await open(page);
				await until(
					`${page} drawn`,
					() => document.querySelector('.au-root') !== null
				);
				// Hidden or not: a saved page would hold everything twice.
				const left = await until('the page', () =>
					String(
						document.getElementById('au-plain') !== null
							|| document.body.innerText.includes('This is a plain copy')
					)
				);
				if (left === 'true') throw new Error(`${page} still holds it`);
			}
		}
	);

	/** Opens the app's home page, and waits for its tiles. */
	const home = async () => {
		await safari.goto(`${app}/app`);
		await until(
			'the tiles',
			() => document.querySelector('a[href="open-files"]') !== null
		);
	};
	/** Hands the page a file as its file picker does, through the same field. */
	const give = (name: string, content: string) =>
		safari.run(
			(name, content) => {
				const files = new DataTransfer();
				files.items.add(new File([content], name));
				const field = document.querySelector<HTMLInputElement>('#file-input')!;
				field.files = files.files;
				field.dispatchEvent(new Event('change', { bubbles: true }));
			},
			name,
			content
		);
	await check('App: Home opens', async () => {
		await home();
	});
	await check('App: opens a CSV file', async () => {
		await home();
		await give('towns.csv', 'town,people\nTelč,5200\nLitomyšl,10300\n');
		await column('town', ['Telč', 'Litomyšl']);
	});
	await check('App: opens a log', async () => {
		await home();
		await give(
			'service.log',
			'2026-01-05T08:00:00Z INFO order stored\n2026-01-05T08:01:00Z ERROR card expired\n2026-01-05T08:02:00Z INFO order stored\n'
		);
		await column('message', ['order stored', 'card expired', 'order stored']);
	});
	await check('App: opens an example', async () => {
		await safari.goto(`${app}/app?example=charts`);
		await until(
			'a chart',
			() => document.querySelector('figure.au-bars .chart-svg rect') !== null
		);
	});
	return results;
}
