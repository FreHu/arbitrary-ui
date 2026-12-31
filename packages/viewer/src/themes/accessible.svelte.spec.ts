// Holds each built-in theme to the badges it claims (themes/index.ts): `aa-contrast`, WCAG 2.2 AA
// contrast for every text and every mark that carries meaning, in light and dark; `color-vision`,
// its meanings apart as readers with each common color-vision deficiency see them.
// `VITE_CONTRAST_ALL=1` measures every built-in theme, those that claim nothing too, and writes
// what fails to screenshots/theme-contrast.txt. Each failure names a screenshot in screenshots/theme-contrast/:
// the example with every failing text boxed and its ratio on it, or a sheet of the failing color
// pairs, for roles and meanings that no single element shows.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { commands, page, server, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { examples, loadExample } from '@arbitrary-ui/examples';
import Preview from '../render/Preview.svelte';
import { renderOnce, renderView, rightClick } from '../render/table-testing';
import type { Rendered } from '../render/render-once.svelte';
import { SHADE_MAX } from '../render/table/scale';
import {
	HOVER,
	MARK_ROLES,
	never,
	OWN_PAIRS,
	PLAIN_BACKGROUNDS,
	TEXT_ROLES,
	UNDER_WASH,
	WASHES
} from './contrast-grid';
import {
	badgesOf,
	builtInTheme,
	builtInThemes,
	type Badge,
	type Theme
} from './index';
import {
	contrast,
	deltaE,
	over,
	simulate,
	type Deficiency,
	type Rgb
} from './vision';
import '../render/layout.css';

const ALL = import.meta.env.VITE_CONTRAST_ALL === '1';
/** Saves every example in every theme and mode, not only those with a failure: to review how a theme looks. */
const EVERY_SHOT = import.meta.env.VITE_CONTRAST_SHOTS === '1';
/** Tells whether the theme of this name claims the badge (themes/index.ts). */
const claims = (name: string, badge: Badge) =>
	builtInThemes.some((t) => t.name === name && badgesOf(t).includes(badge));
/** Lists the themes checked: those that claim a badge, or with VITE_CONTRAST_ALL every built-in one. */
const themes: Theme[] = ALL
	? builtInThemes
	: builtInThemes.filter((t) => badgesOf(t).length);
const MODES = ['light', 'dark'] as const;

afterEach(() => {
	delete document.documentElement.dataset.colorScheme;
});

const REPORT = 'screenshots/theme-contrast.txt';
const SHOTS = 'screenshots/theme-contrast';
/** Lists the screenshots a run saved, so the next run can remove them: the browser can't list a folder. */
const MANIFEST = `${SHOTS}/shots.txt`;

/** Collects what fails in every theme, with VITE_CONTRAST_ALL: the browser's console doesn't reach the terminal. */
const written: string[] = [];
/** Collects the screenshots this run saved. */
const taken: string[] = [];

/** Removes a file the last run wrote; one that isn't there is fine. */
const removeIfThere = (path: string) =>
	commands.removeFile(path).catch(() => {});

// Starts from nothing, so every report and screenshot left is this run's.
beforeAll(async () => {
	const last = await commands.readFile(MANIFEST).catch(() => '');
	for (const path of last.split('\n'))
		if (path.startsWith(`${SHOTS}/`)) await removeIfThere(path);
	await removeIfThere(MANIFEST);
	await removeIfThere(REPORT);
});

afterAll(async () => {
	if (ALL) await commands.writeFile(REPORT, written.join('\n'));
	if (taken.length) await commands.writeFile(MANIFEST, taken.join('\n'));
});

const frame = () =>
	new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/** Turns any CSS color (oklch, color-mix…) into sRGB and alpha, by painting it. */
const paint = (() => {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	return (c: string): [Rgb, number] => {
		ctx.clearRect(0, 0, 1, 1);
		ctx.fillStyle = '#000';
		ctx.fillStyle = c;
		ctx.fillRect(0, 0, 1, 1);
		const d = ctx.getImageData(0, 0, 1, 1).data;
		return [[d[0], d[1], d[2]], d[3] / 255];
	};
})();

/** Resolves any CSS color as the preview does, keeping its alpha. */
function resolve(css: string): [Rgb, number] {
	const probe = document.createElement('span');
	probe.style.color = css;
	document.querySelector('.au-root')!.append(probe);
	const c = paint(getComputedStyle(probe).color);
	probe.remove();
	return c;
}

const roleCss = (name: string) => `var(--color-${name}, var(--${name}))`;

/** Resolves a role's color as the preview does, e.g. `good` for `--color-good`. */
const role = (name: string): Rgb => resolve(roleCss(name))[0];

/** Resolves a background role as it shows: a translucent one over the surface. */
function solid(name: string): Rgb {
	const [c, a] = resolve(roleCss(name));
	return a >= 1 ? c : over(c, a, role('surface'));
}

/** Reads the wash a cell with these classes carries, as the theme sets it. */
function washOf(w: (typeof WASHES)[number]): [Rgb, number] {
	const table = document.createElement('table');
	table.innerHTML = `<tbody><tr class="au-row ${w.row}"><td class="au-td ${w.cell}"></td></tr></tbody>`;
	document.querySelector('.au-root')!.append(table);
	const c = paint(
		getComputedStyle(table.querySelector('.au-td')!).getPropertyValue('--wash')
	);
	table.remove();
	return c;
}

interface Background {
	name: string;
	rgb: Rgb;
	/** Limits the text checked on it: a scaled cell's text inherits the cell's color. */
	textOnly?: string[];
}

/** Lists every background in the grid, in the theme and mode now shown. */
function backgrounds(): Background[] {
	const out: Background[] = PLAIN_BACKGROUNDS.map((name) => ({
		name,
		rgb: solid(name)
	}));
	const [hover, hoverAlpha] = resolve(HOVER);
	const andHovered = (name: string, rgb: Rgb): Background[] => [
		{ name, rgb },
		{ name: `${name}, hovered`, rgb: over(hover, hoverAlpha, rgb) }
	];
	for (const under of UNDER_WASH) {
		out.push(...andHovered(under, solid(under)).slice(1));
		for (const w of WASHES) {
			const [c, a] = washOf(w);
			out.push(
				...andHovered(`${w.name} on ${under}`, over(c, a, solid(under)))
			);
		}
	}
	for (const tone of ['pos', 'neg']) {
		const [c, a] = resolve(
			`color-mix(in oklab, var(--scale-${tone}) ${SHADE_MAX}%, transparent)`
		);
		out.push(
			...andHovered(
				`strongest ${tone} scale shade`,
				over(c, a, solid('surface'))
			).map((b) => ({ ...b, textOnly: ['ink'] }))
		);
	}
	return out;
}

const TEXT = 4.5;
const MARK = 3;

/** Lists every text role on every background at 4.5:1 and every mark at 3:1, less the pairs that never meet. */
function grid(): [string, Background, number][] {
	return backgrounds().flatMap((bg) =>
		[
			...(bg.textOnly ?? TEXT_ROLES).map(
				(fg) => [fg, bg, TEXT] as [string, Background, number]
			),
			...(bg.textOnly ? [] : MARK_ROLES).map(
				(fg) => [fg, bg, MARK] as [string, Background, number]
			)
		].filter(([fg]) => !never(fg, bg.name))
	);
}

interface Failure {
	theme: string;
	mode: string;
	what: string;
	ratio: number;
	need: number;
	/** Names the screenshot that shows it. */
	shot?: string;
}

const hex = (c: Rgb) =>
	`#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const line = (f: Failure) =>
	`${f.theme} (${f.mode}): ${f.what} ${f.ratio.toFixed(2)}:1, needs ${f.need}${f.shot ? ` → ${f.shot}` : ''}`;

const slug = (...parts: string[]) =>
	parts
		.join('-')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Saves a screenshot of `element` under SHOTS and returns its path from the repo root. */
async function shoot(name: string, element: Element): Promise<string> {
	const path = `${SHOTS}/${name}.png`;
	await page.screenshot({ path: `${server.config.root}/${path}`, element });
	taken.push(path);
	return path;
}

const MARKER = '#ff00ff';

/** Boxes each failing element with its ratio, over the page; returns a function that removes the boxes. */
function annotate(found: { el: Element; ratio: number }[]): () => void {
	const layer = document.createElement('div');
	layer.style.cssText =
		'position:absolute;left:0;top:0;pointer-events:none;z-index:2147483647';
	for (const { el, ratio } of found) {
		const r = el.getBoundingClientRect();
		const x = r.left + window.scrollX;
		const y = r.top + window.scrollY;
		const box = document.createElement('div');
		box.style.cssText = `position:absolute;left:${x - 2}px;top:${y - 2}px;width:${r.width + 4}px;height:${r.height + 4}px;outline:2px solid ${MARKER};box-sizing:border-box`;
		const tag = document.createElement('div');
		tag.textContent = ratio.toFixed(2);
		tag.style.cssText = `position:absolute;left:${x - 2}px;top:${y - 15}px;background:${MARKER};color:#fff;font:bold 10px/13px monospace;padding:0 3px`;
		layer.append(box, tag);
	}
	document.body.append(layer);
	return () => layer.remove();
}

/**
 * Saves a screenshot of the preview with each failing element boxed. The window grows to the
 * preview's height for it: the browser paints only what is in the window, so a failure further
 * down would show on a blank.
 */
async function shootMarked(
	name: string,
	found: { el: Element; ratio: number }[]
): Promise<string> {
	const root = document.querySelector('.au-root')!;
	await page.viewport(
		1400,
		Math.ceil(root.getBoundingClientRect().height) + 50
	);
	await frame();
	const clear = annotate(found);
	try {
		return await shoot(name, root);
	} finally {
		clear();
		await page.viewport(1400, 1000);
		await frame();
	}
}

/** Shows `fg` text and a mark on `bg`, as a swatch for a sheet. */
const pairSwatch = (fg: string, bg: string) =>
	`<span style="display:inline-flex;align-items:center;gap:8px;padding:6px 12px;background:${bg};color:${fg};font:14px system-ui">Aa 123 <span style="display:inline-block;width:12px;height:12px;background:${fg}"></span></span>`;

/** Shows a plain block of color, as a swatch for a sheet. */
const chip = (c: string) =>
	`<span style="display:inline-block;width:48px;height:28px;background:${c}"></span>`;

/**
 * Lays out rows of swatches inside the preview's root (so a theme's variables apply), saves a
 * screenshot of them and removes them again.
 */
async function shootSheet(
	name: string,
	title: string,
	rows: { label: string; html: string }[]
): Promise<string> {
	const sheet = document.createElement('div');
	sheet.style.cssText =
		'display:grid;grid-template-columns:auto auto;gap:6px 16px;align-items:center;padding:12px;background:#fff;color:#000;font:13px system-ui;width:max-content';
	const cells = rows
		.map(
			(r) =>
				`<span style="display:flex;gap:4px;align-items:center">${r.html}</span><span>${r.label}</span>`
		)
		.join('');
	sheet.innerHTML = `<strong style="grid-column:1/-1;font-size:15px">${title}</strong>${cells}`;
	document.querySelector('.au-root')!.append(sheet);
	try {
		return await shoot(name, sheet);
	} finally {
		sheet.remove();
	}
}

/** Writes down every theme's failures and returns those of themes that claim AA contrast, for the assertion. */
function report(title: string, failures: Failure[]): string[] {
	written.push(`${title}\n${failures.map(line).join('\n') || 'none'}\n`);
	return failures.filter((f) => claims(f.theme, 'aa-contrast')).map(line);
}

const orders = [
	{
		id: 1,
		customer: 'Ann',
		amount: 12.5
	},
	{
		id: 2,
		customer: 'Bob',
		amount: 99
	}
];

describe('themes that claim a badge', () => {
	/** Lists the examples that show the most kinds of text: chips, flags, differences, badges, totals. */
	const SHOWN = [
		'Orders with options and CSS',
		'Codes named by a schema',
		'Price list changes',
		'Translations',
		'API versions',
		'API responses and their noise',
		'Problem child',
		'How values show',
		'Chart types'
	];

	it('meets WCAG AA in every text the examples show, light and dark', async () => {
		await page.viewport(1400, 1000);
		// The page around the preview, as the hosts paint it: Slate sets no background.
		document.body.style.background = 'var(--color-canvas)';
		const all = examples();
		const failures: Failure[] = [];
		for (const name of SHOWN) {
			const e = all.find((x) => x.name === name);
			expect(e, name).toBeDefined();
			const l = await loadExample(e!);
			const parsed = parseResponse(l.text, e!.file);
			const { rerender, unmount } = await render(Preview, {
				value: parsed.value,
				// The example's own CSS is the file's choice, over any theme: left out.
				auiOptions: parseAui(l.auiText || '{}').auiOptions,
				schema: l.schema || undefined,
				schemaFiles: l.schemaFiles,
				format: { locale: 'en-US', timeZone: 'UTC' },
				// The view can be saved: a column's menu has its settings too.
				onviewedits: () => {}
			});
			await expect
				.poll(() => document.querySelector('.au-root')?.textContent)
				.toBeTruthy();
			// A schema's flags come from a worker; an example may have none.
			if (l.schema)
				await expect
					.poll(() => document.querySelector('.au-invalid'), {
						timeout: 3000
					})
					.toBeTruthy()
					.catch(() => {});
			for (const d of [
				...document.querySelectorAll<HTMLElement>(
					'details:not([open]) > summary'
				)
			].slice(0, 6))
				d.click();
			// A column's menu too, in the first: menus exist only while open, and close on a
			// change of theme.
			const menu = name === SHOWN[0];
			for (const theme of themes) {
				await rerender({ theme: theme.css });
				for (const mode of MODES) {
					document.documentElement.dataset.colorScheme = mode;
					await frame();
					if (menu) await openColumnMenu();
					const found = measureText();
					const shot =
						found.length || EVERY_SHOT
							? await shootMarked(slug(theme.name, mode, name), found)
							: undefined;
					for (const f of found)
						failures.push({
							theme: theme.name,
							mode,
							what: `${f.fg} on ${f.bg} "${f.text}" (.${f.cls}) in ${name}`,
							ratio: f.ratio,
							need: f.need,
							shot
						});
					if (menu) await userEvent.keyboard('{Escape}');
				}
			}
			await unmount();
		}
		document.body.style.background = '';
		// One line per theme, mode and color pair: the first sample stands for the rest.
		const seen = new Set<string>();
		const distinct = failures
			.sort((a, b) => a.ratio - b.ratio)
			.filter((f) => {
				const key = `${f.theme} ${f.mode} ${f.what.split(' "')[0]}`;
				return !seen.has(key) && !!seen.add(key);
			});
		expect(report('Text in the examples under WCAG AA', distinct)).toEqual([]);
	}, 120_000);

	/**
	 * Sets the distance meanings must keep: Machado et al.'s simulation at full severity, then the distance in OKLab. 0.1 is five times
	 * the 0.02 CSS Color 4 takes for a just-noticeable difference: these are small marks (a sign,
	 * a check, a word) read at a glance, not swatches compared side by side.
	 */
	const APART = 0.1;
	const VISION: ('normal' | Deficiency)[] = [
		'normal',
		'protanopia',
		'deuteranopia',
		'tritanopia'
	];
	const MEANINGS: [string, string][] = [
		['good', 'bad'],
		['added', 'removed'],
		['warn', 'info'],
		// A row that differs is marked; one that doesn't isn't.
		['changed', 'surface']
	];

	describe('on one table', () => {
		let rerender: Rendered<{ theme?: string }>['rerender'];
		renderOnce(async () => {
			({ rerender } = await renderView(Preview, { value: orders }));
		});

		/**
		 * Lists each meaning pair's distance in each kind of vision, under the threshold. With
		 * `shots`, saves a sheet per mode showing each pair as the reader sees it.
		 */
		async function tooClose(theme: Theme, shots = false) {
			await rerender({ theme: theme.css });
			const close: string[] = [];
			const rgb = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`;
			for (const mode of MODES) {
				document.documentElement.dataset.colorScheme = mode;
				await frame();
				const here: { text: string; html: string }[] = [];
				for (const [a, b] of MEANINGS)
					for (const v of VISION) {
						const seen = (c: Rgb) => (v === 'normal' ? c : simulate(c, v));
						const d = deltaE(seen(role(a)), seen(role(b)));
						if (d < APART)
							here.push({
								text: `${theme.name} (${mode}): ${a}/${b} in ${v} ${d.toFixed(3)}`,
								html: `${chip(rgb(role(a)))}${chip(rgb(role(b)))}<span style="padding:0 6px">→</span>${chip(rgb(seen(role(a))))}${chip(rgb(seen(role(b))))}`
							});
					}
				if (!here.length) continue;
				const shot = shots
					? await shootSheet(
							slug(theme.name, mode, 'meanings'),
							`${theme.name} (${mode}): meanings closer than ${APART} in OKLab (as designed → as seen)`,
							here.map((h) => ({
								label: h.text.slice(h.text.indexOf(': ') + 2),
								html: h.html
							}))
						)
					: undefined;
				close.push(...here.map((h) => (shot ? `${h.text} → ${shot}` : h.text)));
			}
			return close;
		}

		it('the check tells: Slate’s red and green come too close for a reader without red or green cones', async () => {
			const close = await tooClose(builtInTheme('slate')!);
			expect(close).toEqual(
				expect.arrayContaining([
					expect.stringMatching(/^Slate \(light\): good\/bad in deuteranopia/)
				])
			);
		});

		it('meets WCAG AA in every text and mark on every background, light and dark', async () => {
			const failures: Failure[] = [];
			const css = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`;
			for (const theme of themes) {
				await rerender({ theme: theme.css });
				for (const mode of MODES) {
					document.documentElement.dataset.colorScheme = mode;
					await frame();
					const here: { failure: Failure; fg: Rgb; bg: Rgb }[] = [];
					const check = (fg: string, bg: Background, need: number) => {
						const color = role(fg);
						const ratio = contrast(color, bg.rgb);
						if (ratio < need)
							here.push({
								failure: {
									theme: theme.name,
									mode,
									what: `${fg} on ${bg.name} (${hex(color)} on ${hex(bg.rgb)})`,
									ratio,
									need
								},
								fg: color,
								bg: bg.rgb
							});
					};
					for (const [fg, bg, need] of grid()) check(fg, bg, need);
					for (const [fg, bg] of OWN_PAIRS)
						check(fg, { name: bg, rgb: solid(bg) }, TEXT);
					// The chosen one of several buttons is told apart without color: its fill or its
					// edge is a mark on the surface.
					const surface = { name: 'surface', rgb: solid('surface') };
					const apart = (name: string) => contrast(role(name), surface.rgb);
					check(
						apart('control-on-border') > apart('control-on-background')
							? 'control-on-border'
							: 'control-on-background',
						surface,
						MARK
					);
					// Chart colors are marks on the chart's surface. On light, Okabe–Ito's sky blue
					// and yellow can't reach 3:1; the theme puts them last.
					const charts = mode === 'light' ? 6 : 8;
					const chartSurface = {
						name: 'cat-surface',
						rgb: solid('cat-surface')
					};
					for (let i = 1; i <= charts; i++)
						check(`cat-${i}`, chartSurface, MARK);
					if (!here.length) continue;
					const shot = await shootSheet(
						slug(theme.name, mode, 'role-pairs'),
						`${theme.name} (${mode}): roles under WCAG AA`,
						here.map(({ failure: f, fg, bg }) => ({
							label: `${f.what} ${f.ratio.toFixed(2)}:1, needs ${f.need}`,
							html: pairSwatch(css(fg), css(bg))
						}))
					);
					for (const { failure } of here) failures.push({ ...failure, shot });
				}
			}
			expect(report('Roles under WCAG AA', failures)).toEqual([]);
		});

		it('keeps good from bad, added from removed, warnings from notes, a change from none, in every kind of color vision', async () => {
			const close: string[] = [];
			for (const theme of themes) close.push(...(await tooClose(theme, true)));
			written.push(
				`Meanings closer than ${APART} in OKLab\n${close.join('\n') || 'none'}\n`
			);
			expect(
				close.filter((c) => claims(c.slice(0, c.indexOf(' (')), 'color-vision'))
			).toEqual([]);
		});
	});
});

/** Right-clicks the first table's first heading. */
async function openColumnMenu() {
	const th = document.querySelector('.au-root thead th[data-key]')!;
	rightClick(th);
	await expect.element(page.getByRole('menu')).toBeVisible();
}

/** Measures every element with text of its own, HTML or SVG, against what is behind it (translucent layers and a differing cell's wash composited). */
function measureText() {
	const out: {
		el: Element;
		fg: string;
		bg: string;
		ratio: number;
		need: number;
		cls: string;
		text: string;
	}[] = [];
	const backdrop = (el: Element): Rgb => {
		const layers: [Rgb, number][] = [];
		let wash: Element | null = null;
		for (let e: Element | null = el; e; e = e.parentElement) {
			const s = getComputedStyle(e);
			if (!wash && e.classList.contains('au-diff')) wash = e;
			const c = paint(s.backgroundColor);
			if (c[1] > 0) layers.push(c);
			if (c[1] >= 1) break;
		}
		let bg: Rgb = [255, 255, 255];
		for (const [c, a] of layers.reverse()) bg = over(c, a, bg);
		if (wash) {
			const w = paint(getComputedStyle(wash).getPropertyValue('--wash'));
			bg = over(w[0], w[1], bg);
		}
		return bg;
	};
	/** Finds what SVG text is drawn on: the topmost filled shape under its middle, else the page behind the drawing. */
	const svgBackdrop = (el: SVGGraphicsElement): Rgb => {
		const svg = el.ownerSVGElement!;
		const under = backdrop(svg);
		const r = el.getBoundingClientRect();
		const middle = new DOMPoint(r.x + r.width / 2, r.y + r.height / 2);
		const shapes = [
			...svg.querySelectorAll<SVGGeometryElement>(
				'rect, path, circle, ellipse, polygon'
			)
		].filter(
			(s) => s.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
		);
		for (const shape of shapes.reverse()) {
			const s = getComputedStyle(shape);
			if (s.fill === 'none' || s.fill.startsWith('url')) continue;
			const local = middle.matrixTransform(shape.getScreenCTM()!.inverse());
			if (!shape.isPointInFill(local)) continue;
			const [c, a] = paint(s.fill);
			const alpha = a * +s.fillOpacity * +s.opacity;
			if (alpha > 0) return over(c, alpha, under);
		}
		return under;
	};
	for (const el of document.querySelectorAll('.au-root, .au-root *')) {
		if (
			![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
		)
			continue;
		// Exempt in WCAG: disabled controls, and pure decoration (the dot between a caption's facets).
		if ((el as HTMLButtonElement).disabled || el.closest(':disabled')) continue;
		if (el.textContent.trim() === '·') continue;
		const s = getComputedStyle(el);
		if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0)
			continue;
		const r = el.getBoundingClientRect();
		if (!r.width || !r.height) continue;
		// SVG text takes its color from fill and sits on whatever shape is drawn under it.
		const svg = el instanceof SVGTextContentElement;
		const bg = svg ? svgBackdrop(el) : backdrop(el);
		const [c, a] = paint(svg ? s.fill : s.color);
		const fg = over(c, svg ? a * +s.fillOpacity : a, bg);
		const px = parseFloat(s.fontSize);
		const need = px >= 24 || (+s.fontWeight >= 700 && px >= 18.66) ? 3 : 4.5;
		const ratio = contrast(fg, bg);
		if (ratio < need)
			out.push({
				el,
				fg: hex(fg),
				bg: hex(bg),
				ratio,
				need,
				cls: (el.getAttribute('class') ?? '').split(' ').slice(0, 4).join('.'),
				text: el.textContent.trim().slice(0, 30)
			});
	}
	return out;
}
