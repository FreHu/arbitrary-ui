/**
 * Checks WCAG text contrast in both themes: loads examples, and for every element with text of its
 * own measures its color against the background actually behind it (translucent layers
 * composited), then lists the pairs under 4.5:1 (3:1 for large or bold text) with a sample.
 * Covers the page, open sections, a column's context menu and its filter popup.
 * Background images (row washes, color scales) are not composited; check those cells by eye.
 * Each place with a failure is screenshotted, the failing text outlined, into
 * screenshots/contrast/<theme>-<place>.png.
 *
 * Needs the dev server (`npm run dev`), then `node scripts/check-contrast.ts`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import {
	APP_URL as URL,
	loadExample,
	newAppPage,
	withBrowser
} from './lib/app.ts';
import { screenshotDir } from './lib/screenshot-dir.ts';

const EXAMPLES = [
	'Orders with options and CSS',
	'Large table',
	'Translations',
	'User profile',
	'Strings with content',
	'GraphQL shop',
	'Numbers in disguise',
	'API versions'
];

interface Finding {
	theme: string;
	fg: string;
	bg: string;
	ratio: number;
	need: number;
	cls: string;
	text: string;
	where: string;
}

/** Runs in the page: every element with text of its own, against what is behind it. */
function measure({
	theme,
	where
}: {
	theme: string;
	where: string;
}): Finding[] {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	/** Turns any CSS color (oklch, color-mix…) into sRGB 0–255 and alpha, by painting it. */
	const rgba = (c: string): number[] => {
		ctx.clearRect(0, 0, 1, 1);
		ctx.fillStyle = '#000';
		ctx.fillStyle = c;
		ctx.fillRect(0, 0, 1, 1);
		const d = ctx.getImageData(0, 0, 1, 1).data;
		return [d[0], d[1], d[2], d[3] / 255];
	};
	const over = (top: number[], under: number[]) =>
		[0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
	const lum = (c: number[]) => {
		const f = (v: number) => {
			v /= 255;
			return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
		};
		return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
	};
	const ratio = (a: number[], b: number[]) => {
		const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
		return (x + 0.05) / (y + 0.05);
	};
	const backdrop = (el: Element): number[] => {
		const layers: number[][] = [];
		for (let e: Element | null = el; e; e = e.parentElement) {
			const c = rgba(getComputedStyle(e).backgroundColor);
			if (c[3] > 0) layers.push(c);
			if (c[3] >= 1) break;
		}
		let bg = [255, 255, 255, 1];
		for (const l of layers.reverse()) bg = over(l, bg);
		return bg;
	};
	const hex = (c: number[]) =>
		`#${c
			.slice(0, 3)
			.map((v) => Math.round(v).toString(16).padStart(2, '0'))
			.join('')}`;
	/**
	 * Tells whether an element shows text of its own that WCAG asks to be readable: not disabled,
	 * not hidden, and not read by screen readers only (sr-only, SvelteKit's route announcer:
	 * clipped to 1×1, never seen). Its own here: this function runs in the page, importing nothing.
	 */
	const showsText = (el: Element, s: CSSStyleDeclaration) => {
		const own = [...el.childNodes].some(
			(n) => n.nodeType === 3 && n.textContent!.trim()
		);
		const disabled =
			(el as HTMLButtonElement).disabled || !!el.closest(':disabled');
		const hidden =
			s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0;
		const r = el.getBoundingClientRect();
		return own && !disabled && !hidden && r.width > 1 && r.height > 1;
	};
	const out: Finding[] = [];
	for (const el of document.querySelectorAll('body *')) {
		const s = getComputedStyle(el);
		if (!showsText(el, s)) continue;
		const bg = backdrop(el);
		const fg = over(rgba(s.color), bg);
		const px = parseFloat(s.fontSize);
		const need = px >= 24 || (+s.fontWeight >= 700 && px >= 18.66) ? 3 : 4.5;
		const k = ratio(fg, bg);
		// Marked for the screenshot (see shoot).
		if (k < need) el.setAttribute('data-contrast-fail', '');
		if (k < need)
			out.push({
				theme,
				fg: hex(fg),
				bg: hex(bg),
				ratio: Math.round(k * 100) / 100,
				need,
				cls: String((el as HTMLElement).className).slice(0, 90),
				text: el.textContent.trim().slice(0, 30),
				where
			});
	}
	return out;
}

/** Holds where the screenshots of what fails go: one per theme and place, the failing text outlined. */
const SHOTS = screenshotDir('contrast');
mkdirSync(SHOTS, { recursive: true });
const shots = new Set<string>();

/** Measures the page as it is; when anything fails, a screenshot with it outlined. */
async function check(
	page: Page,
	theme: string,
	where: string
): Promise<Finding[]> {
	const found = await page.evaluate(measure, { theme, where });
	if (found.length) {
		const outline = await page.addStyleTag({
			content:
				'[data-contrast-fail] { outline: 2px solid #e11d48 !important; outline-offset: 1px; }'
		});
		const file = join(
			SHOTS,
			`${theme}-${where
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/-$/, '')}.png`
		);
		await page.screenshot({ path: file });
		shots.add(file);
		await outline.evaluate((s) => (s as Element).remove());
	}
	await page.evaluate(() =>
		document
			.querySelectorAll('[data-contrast-fail]')
			.forEach((e) => e.removeAttribute('data-contrast-fail'))
	);
	return found;
}

const all = await withBrowser(async (browser) => {
	const page = await newAppPage(browser, {
		viewport: { width: 1440, height: 1000 }
	});
	await page.waitForTimeout(1500);
	const all: Finding[] = [];
	for (const theme of ['light', 'dark']) {
		await page.evaluate(
			(t) => localStorage.setItem('arbitrary-ui:color-scheme', t),
			theme
		);
		for (const where of EXAMPLES) {
			console.error(`${theme}: ${where}`);
			await page.goto(URL);
			await page.waitForTimeout(1200);
			await loadExample(page, { label: where });
			await page.waitForTimeout(1200);
			for (const d of (
				await page.locator('details:not([open]) > summary').all()
			).slice(0, 6))
				await d.click().catch(() => {});
			await page.waitForTimeout(300);
			all.push(...(await check(page, theme, where)));
			// Popups exist only while open.
			const th = page.locator('.au-root thead th[data-key]').first();
			if (!(await th.count())) continue;
			await th.click({ button: 'right' });
			await page.waitForTimeout(200);
			all.push(...(await check(page, theme, `${where} (menu)`)));
			await page.keyboard.press('Escape');
			await th.hover();
			const funnel = th.getByRole('button', { name: /^Filter/ });
			if (await funnel.count()) {
				await funnel.click();
				await page.waitForTimeout(200);
				all.push(...(await check(page, theme, `${where} (filter)`)));
				await page.keyboard.press('Escape');
			}
		}
	}
	return all;
});

// Groups the findings into one line per theme, color pair and class, worst first.
const groups = new Map<string, Finding & { count: number }>();
for (const f of all) {
	const key = `${f.theme} ${f.fg} ${f.bg} ${f.cls}`;
	const g = groups.get(key);
	if (g) g.count++;
	else groups.set(key, { ...f, count: 1 });
}
const rows = [...groups.values()].sort((a, b) => a.ratio - b.ratio);
for (const g of rows)
	console.log(
		`${g.theme.padEnd(5)} ${g.ratio.toFixed(2).padStart(5)}:1 (need ${g.need}) ${g.fg} on ${g.bg} ×${g.count}  "${g.text}" in ${g.where}  .${g.cls.split(' ').slice(0, 6).join('.')}`
	);
console.log(rows.length ? `${rows.length} failing pairs` : 'all text passes');
for (const s of shots) console.log(`screenshot: ${s}`);
