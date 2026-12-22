// What axe (Deque's accessibility engine) can check of WCAG 2.0, 2.1 and 2.2, levels A and AA: every
// example rendered as a host renders it, in light and dark, and the states only a reader's action
// opens (menus, dialogs, the search, the outline). What axe can't judge is listed for a person with
// a screen reader.
//
// The examples show in the color-blind-safe theme, the one that promises AA: there color contrast
// is held to too. Every other theme runs on request (`npm run test:a11y:themes`, vitest's mode
// `themes`), its contrast reported. The dark pass checks contrast alone: switching the scheme
// restyles the page and changes nothing axe's other rules read.
//
// The examples are split over several spec files (`accessibility-examples-*.svelte.spec.ts`), each an
// even share, so they run side by side: in one file they took as long as all other rendering specs.
import './install';
import axe from 'axe-core';
import { beforeAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { examples, loadExample, type Example } from '@arbitrary-ui/examples';
import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
import {
	builtInName,
	builtInTheme,
	builtInThemes
} from '@arbitrary-ui/viewer/themes/index';
import { followColorScheme } from '@arbitrary-ui/viewer/colorScheme';
import {
	renderOnce,
	renderView
} from '@arbitrary-ui/viewer/render/table-testing';
import { shippedExamples } from './examples';
import './layout.css';

const TAGS = [
	'wcag2a',
	'wcag2aa',
	'wcag21a',
	'wcag21aa',
	'wcag22a',
	'wcag22aa'
];

/** Lists violations left open on purpose, by rule and page: each needs a design decision first. */
const KNOWN: { rule: string; pages: RegExp; why: string }[] = [];

/** Names the theme that promises AA contrast: axe holds its pages to color-contrast too. */
const AA_THEME = 'color-blind-safe';

/** Lists the themes the examples show in: the AA one, or every built-in one in mode `themes`. */
const THEMES =
	import.meta.env.MODE === 'themes'
		? builtInThemes.map((t) => builtInName(t) ?? t.id)
		: [AA_THEME];

/** Lists rules reported, not held to, on a page in another theme than AA_THEME. */
const REPORTED = new Set(['color-contrast']);

/** Waits until the page stops changing: a select option, a schema check or a chart may land a frame late. */
function settled(quiet = 150, most = 5000) {
	return new Promise<void>((done) => {
		let timer = setTimeout(finish, quiet);
		const cap = setTimeout(finish, most);
		const watch = new MutationObserver(() => {
			clearTimeout(timer);
			timer = setTimeout(finish, quiet);
		});
		watch.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			characterData: true
		});
		function finish() {
			watch.disconnect();
			clearTimeout(timer);
			clearTimeout(cap);
			done();
		}
	});
}

/**
 * Says what changed since the page was last audited: `changed` waits for it to settle; `restyled` (only
 * the color scheme switched on a page already settled) waits for the canvases to redraw, the
 * frame after the switch.
 */
type Since = 'changed' | 'restyled';

const nextFrames = () =>
	new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/**
 * Returns the page's violations as lines (`rule: element — what's wrong`), less the known ones and the
 * reported ones, which go to `report`.
 */
async function audit(
	name: string,
	report: (line: string) => void,
	since: Since,
	holdContrast: boolean
) {
	await (since === 'restyled' ? nextFrames() : settled());
	// Restyled, only colors changed: contrast is all there is to check again.
	const r = await axe.run(document, {
		runOnly:
			since === 'restyled'
				? { type: 'rule', values: ['color-contrast'] }
				: { type: 'tag', values: TAGS },
		resultTypes: ['violations']
	});
	const lines: string[] = [];
	for (const v of r.violations) {
		const known = KNOWN.find((k) => k.rule === v.id && k.pages.test(name));
		if (known) happened.add(known);
		for (const n of v.nodes) {
			const line = `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.replace(/\s+/g, ' ')}`;
			if (REPORTED.has(v.id) && !holdContrast) report(line);
			else if (!known) lines.push(line);
		}
	}
	return lines;
}

/** Holds the known violations found so far, and the pages checked, in the spec file running: each has its own page. */
const happened = new Set<(typeof KNOWN)[number]>();
const seen = new Set<string>();

export async function check(
	name: string,
	annotate: (message: string) => Promise<unknown>,
	since: Since = 'changed',
	theme = ''
) {
	const reported: string[] = [];
	const lines = await audit(
		name,
		(l) => reported.push(l),
		since,
		theme === AA_THEME
	);
	if (reported.length)
		await annotate(`${reported.length} reported:\n${reported.join('\n')}`);
	expect(lines).toEqual([]);
	seen.add(name);
}

// The page behind the preview, as a host paints it: light text on a white body would fail every
// dark page.
beforeAll(() => {
	document.body.style.background = 'var(--color-canvas)';
	document.body.style.color = 'var(--color-ink)';
	// Audits each page as it settles, not partway through a fade: a tooltip opening as axe runs
	// showed its background half blended into the page, a contrast no reader ever sees.
	const still = document.createElement('style');
	still.textContent =
		'*, *::before, *::after { transition: none !important; animation: none !important; }';
	document.head.append(still);
});

/** Lists every example but the 20 MB one, which tests how large data behaves, not how it reads. */
const all = examples(Object.values(shippedExamples).flat()).filter(
	(e) => e.id !== 'huge-table'
);

/** Shows an example as a host shows it: its options, labels, schema and CSS. */
export async function showExample(
	e: Example,
	mode: 'light' | 'dark',
	theme: string
) {
	await page.viewport(1400, 1000);
	const l = await loadExample(e);
	const { auiOptions, schemaOptions } = documentOptions({
		aui: l.auiText,
		folders: l.folderAui,
		parts: l.parts,
		stated: l.stated,
		schema: l.schema,
		schemaFiles: l.schemaFiles,
		language: 'en'
	});
	await renderView(Viewer, {
		doc: {
			text: l.text,
			name: e.file,
			auiOptions,
			schemaOptions,
			schema: l.schema,
			schemaFiles: l.schemaFiles,
			css: l.css,
			theme: builtInTheme(theme)?.css ?? '',
			language: 'en',
			colorScheme: mode,
			format: { locale: 'en-US', timeZone: 'UTC' }
		}
	});
	await expect
		.poll(() => document.querySelector('.au-root')?.childElementCount)
		.toBeGreaterThan(1);
}

export const example = (id: string) => all.find((e) => e.id === id)!;

/**
 * Sets the color scheme as a host's mode does (`data-color-scheme`; the CSS and the canvases follow it),
 * so a page rendered once is audited in light and then in dark. The listener it adds for printing
 * goes at once.
 */
export const scheme = (mode: 'light' | 'dark') => followColorScheme(mode)();

/** Names a page by its example, and its theme when that isn't the AA one. */
const pageName = (id: string, theme: string) =>
	theme === AA_THEME ? id : `${id} (${theme})`;

/** Counts the spec files the examples are split over: `accessibility-split.spec.ts` holds the files to it. */
export const SHARES = 4;

/**
 * Audits every `SHARES`th example from the `share`th on (from 0), in every theme: each rendered once,
 * audited in light, then in dark on the same page.
 */
export function auditExamples(share: number) {
	const pages = THEMES.flatMap((theme) =>
		all.map((e) => [pageName(e.id, theme), e, theme] as const)
	).filter((_, i) => i % SHARES === share);

	describe.for(pages)('every example, %s', ([name, e, theme]) => {
		renderOnce(() => showExample(e, 'light', theme), 60_000);

		it('light', { timeout: 60_000 }, async ({ annotate }) => {
			scheme('light');
			await check(name, annotate, 'changed', theme);
		});

		it('dark', { timeout: 60_000 }, async ({ annotate }) => {
			scheme('dark');
			await check(name, annotate, 'restyled', theme);
		});
	});

	knownStillHappen(pages.length);
}

/**
 * Holds the known violations to the pages this file audited: one fixed there comes off the list. Called
 * last, and only when all `pages` ran, not one picked out with -t.
 */
export function knownStillHappen(pages: number) {
	describe('the known violations', () => {
		it('each still happens', ({ skip }) => {
			skip(seen.size < pages, 'not every page ran');
			expect(
				KNOWN.filter(
					(k) =>
						!happened.has(k) && [...seen].some((name) => k.pages.test(name))
				).map((k) => `${k.rule} ${k.pages}`)
			).toEqual([]);
		});
	});
}
