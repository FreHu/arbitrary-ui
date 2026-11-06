/**
 * Proves a styling refactor (classes moved into CSS rules, scoped styles made global) didn't change
 * the look: records the computed style of every element in the preview, for several examples in
 * light and dark, then compares a later run against it and lists what differs.
 *
 *   node scripts/check-styles-unchanged.ts --save    (before: writes .scratch/styles-before.json)
 *   node scripts/check-styles-unchanged.ts           (after: compares with it)
 *
 * Needs the dev server. Hover and focus states aren't covered.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { APP_URL as URL, loadExample } from './lib/app.ts';

const EXAMPLES: (string | { label: string })[] = [
	'01-orders',
	'02-orders-with-nested-objects',
	'04-orders-with-hints-and-css',
	'06-large-table',
	'13-mixed-bag',
	'14-translations',
	'21-graphql-shop',
	{ label: 'Price list changes' }
];
const PROPS = [
	'display',
	'position',
	'z-index',
	'top',
	'left',
	'width',
	'height',
	'margin-top',
	'margin-right',
	'margin-bottom',
	'margin-left',
	'padding-top',
	'padding-right',
	'padding-bottom',
	'padding-left',
	'border-top-width',
	'border-right-width',
	'border-bottom-width',
	'border-left-width',
	'border-top-color',
	'border-bottom-color',
	'border-left-color',
	'border-right-color',
	'border-radius',
	'box-shadow',
	'outline-style',
	'color',
	'background-color',
	'background-image',
	'opacity',
	'font-family',
	'font-size',
	'font-weight',
	'font-style',
	'font-variant-numeric',
	'line-height',
	'letter-spacing',
	'text-align',
	'vertical-align',
	'white-space',
	'text-decoration-line',
	'text-transform',
	'overflow-x',
	'overflow-y',
	'cursor',
	'flex-wrap',
	'align-items',
	'gap',
	'fill',
	'stroke'
];

const file = join(import.meta.dirname, '..', '.scratch', 'styles-before.json');
type Styles = Record<string, Record<string, string>>;
const now: Styles = {};

const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1400, height: 900 }
	});
	for (const example of EXAMPLES)
		for (const theme of ['light', 'dark']) {
			await page.goto(URL);
			await loadExample(page, example);
			await page.locator('.au-root').first().waitFor();
			await page.evaluate(
				(t) => (document.documentElement.dataset.theme = t),
				theme
			);
			await page.waitForTimeout(300);
			const styles = await page.evaluate((props) => {
				const out: Record<string, Record<string, string>> = {};
				const root = document.querySelector('.au-root')!;
				const path = (el: Element): string => {
					const parts: string[] = [];
					for (let e: Element | null = el; e && e !== root; e = e.parentElement)
						parts.unshift(
							`${e.tagName.toLowerCase()}:${[...e.parentElement!.children].indexOf(e)}`
						);
					return parts.join('/');
				};
				for (const el of root.querySelectorAll('*')) {
					const cs = getComputedStyle(el);
					out[path(el)] = Object.fromEntries(
						props.map((p) => [p, cs.getPropertyValue(p)])
					);
				}
				return out;
			}, PROPS);
			const name = typeof example === 'string' ? example : example.label;
			for (const [p, s] of Object.entries(styles))
				now[`${name} ${theme} ${p}`] = s;
		}
} finally {
	await browser.close();
}

if (process.argv.includes('--save')) {
	mkdirSync(join(file, '..'), { recursive: true });
	writeFileSync(file, JSON.stringify(now));
	console.log(`saved ${Object.keys(now).length} elements`);
} else {
	const before = JSON.parse(readFileSync(file, 'utf8')) as Styles;
	const diffs: string[] = [];
	for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
		const a = before[key];
		const b = now[key];
		if (!a || !b) {
			diffs.push(`${key}: ${a ? 'gone' : 'new'}`);
			continue;
		}
		for (const p of PROPS)
			if (a[p] !== b[p]) diffs.push(`${key} ${p}: ${a[p]} → ${b[p]}`);
	}
	console.log(
		`${Object.keys(now).length} elements, ${diffs.length} differences`
	);
	for (const d of diffs.slice(0, 40)) console.log(`  ${d}`);
	const all = join(file, '..', 'styles-diff.txt');
	writeFileSync(all, diffs.join('\n'));
	if (diffs.length > 40) console.log(`  … all of them in ${all}`);
	if (diffs.length) process.exitCode = 1;
}
