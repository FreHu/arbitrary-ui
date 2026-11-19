// Audits what axe (Deque's accessibility engine) can check of WCAG 2.0, 2.1 and 2.2, levels A and AA: every
// example rendered as a host renders it, in light and dark, and the states only a reader's action
// opens (menus, dialogs, the search, the outline). Colour contrast is reported, not held to here:
// the themes' spec owns it. What axe can't judge is listed for a person with a screen reader.
import './install';
import axe from 'axe-core';
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { sidecarHints } from '@arbitrary-ui/core/input/sidecar-hints';
import { examples, loadExample, type Example } from '@arbitrary-ui/examples';
import orders from '@arbitrary-ui/examples/01-tables/01-orders.json';
import nested from '@arbitrary-ui/examples/01-tables/02-orders-with-nested-objects.json';
import mixed from '@arbitrary-ui/examples/02-objects/13-mixed-bag.json';
import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
import Outline from '@arbitrary-ui/viewer/render/Outline.svelte';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import StructureView from '@arbitrary-ui/viewer/render/StructureView.svelte';
import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
import { followColorScheme } from '@arbitrary-ui/viewer/colorScheme';
import {
	heading,
	renderOnce,
	renderView,
	rightClick,
	show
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
const KNOWN: { rule: string; pages: RegExp; why: string }[] = [
	{
		rule: 'target-size',
		pages: /^(state-filter-menu|state-document-search)$/,
		why: 'WCAG 2.5.8: the heading funnel (12px) and a cell’s { … } button (20px high) are smaller than 24px; growing them changes the table’s density'
	}
];

/** Lists rules reported, not held to (see the file's first comment). */
const REPORTED = new Set(['color-contrast']);

/** Waits until the page stops changing: a select hint, a schema check or a chart may land a frame late. */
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
 * the colour scheme switched on a page already settled) waits for the canvases to redraw, the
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
	since: Since
) {
	await (since === 'restyled' ? nextFrames() : settled());
	const r = await axe.run(document, {
		runOnly: { type: 'tag', values: TAGS },
		resultTypes: ['violations']
	});
	const lines: string[] = [];
	for (const v of r.violations) {
		const known = KNOWN.find((k) => k.rule === v.id && k.pages.test(name));
		if (known) happened.add(known);
		for (const n of v.nodes) {
			const line = `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.replace(/\s+/g, ' ')}`;
			if (REPORTED.has(v.id)) report(line);
			else if (!known) lines.push(line);
		}
	}
	return lines;
}

/** Holds the known violations found so far, and the pages checked. */
const happened = new Set<(typeof KNOWN)[number]>();
const seen = new Set<string>();

async function check(
	name: string,
	annotate: (message: string) => Promise<unknown>,
	since: Since = 'changed'
) {
	const reported: string[] = [];
	const lines = await audit(name, (l) => reported.push(l), since);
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
});

/** Lists every example but the 20 MB one, which tests how large data behaves, not how it reads. */
const all = examples(Object.values(shippedExamples).flat()).filter(
	(e) => e.id !== '07-huge-table'
);

/** Shows an example as a host shows it: its hints, labels, schema and CSS. */
async function showExample(e: Example, mode: 'light' | 'dark') {
	await page.viewport(1400, 1000);
	const l = await loadExample(e);
	const { hints, schemaHints } = sidecarHints({ ...l, language: 'en' });
	await renderView(Viewer, {
		doc: {
			text: l.text,
			name: e.file,
			hints,
			schemaHints,
			schema: l.schema,
			schemaFiles: l.schemaFiles,
			css: l.css,
			theme: '',
			language: 'en',
			mode,
			format: { locale: 'en-US', timeZone: 'UTC' }
		}
	});
	await expect
		.poll(() => document.querySelector('.au-root')?.childElementCount)
		.toBeGreaterThan(1);
}

const example = (id: string) => all.find((e) => e.id === id)!;

/**
 * Sets the colour scheme as a host's mode does (`data-theme`; the CSS and the canvases follow it),
 * so a page rendered once is audited in light and then in dark. The listener it adds for printing
 * goes at once.
 */
const scheme = (mode: 'light' | 'dark') => followColorScheme(mode)();

// Renders each example once, audited in light, then in dark on the same page.
describe.for(all.map((e) => [e.id, e] as const))(
	'every example, %s',
	([id, e]) => {
		renderOnce(() => showExample(e, 'light'), 60_000);

		it('light', { timeout: 60_000 }, async ({ annotate }) => {
			scheme('light');
			await check(id, annotate);
		});

		it('dark', { timeout: 60_000 }, async ({ annotate }) => {
			scheme('dark');
			await check(id, annotate, 'restyled');
		});
	}
);

/**
 * Audits a state a reader's action opens, in light, then in dark: `open` brings it about on the
 * page its `describe` rendered, once; `close` puts the page back for the next state.
 */
function inLightAndDark(
	title: string,
	name: string,
	open: () => Promise<unknown>,
	close?: () => Promise<unknown>
) {
	it(`${title}, light`, async ({ annotate }) => {
		scheme('light');
		await open();
		await check(name, annotate);
	});

	// The state the light test opened.
	it(`${title}, dark`, async ({ annotate }) => {
		scheme('dark');
		await check(name, annotate, 'restyled');
		await close?.();
	});
}

/** Presses Esc and expects what it closes to be gone. */
async function escape(gone: string) {
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => document.querySelector(gone)).toBeNull();
}

describe('what a reader opens', () => {
	describe('in a table', () => {
		renderOnce(() => show(orders));

		inLightAndDark(
			'a column’s menu',
			'state-column-menu',
			async () => {
				rightClick(heading('City'));
				await expect.element(page.getByRole('menu')).toBeVisible();
			},
			() => escape('[role=menu]')
		);

		inLightAndDark(
			'a cell’s menu',
			'state-cell-menu',
			async () => {
				rightClick(
					document.querySelector('.au-table tbody td[data-key="city"]')!
				);
				await expect.element(page.getByRole('menu')).toBeVisible();
			},
			() => escape('[role=menu]')
		);

		inLightAndDark(
			'the filter menu',
			'state-filter-menu',
			async () => {
				await page.getByRole('button', { name: 'Filter City' }).click();
				await expect.element(page.getByRole('dialog')).toBeVisible();
			},
			() => escape('[role=dialog]')
		);

		inLightAndDark(
			'the document search, with what it found',
			'state-document-search',
			async () => {
				await userEvent.keyboard('{Control>}f{/Control}');
				await userEvent.keyboard('Vienna');
				await expect
					.poll(() => document.querySelectorAll('.au-find-hit').length)
					.toBeGreaterThan(0);
			},
			() => escape('.au-find')
		);

		inLightAndDark(
			'rows selectable, two selected, the table maximized',
			'state-selecting-maximized',
			async () => {
				await page.getByRole('button', { name: 'Select rows' }).click();
				await userEvent.keyboard('{ArrowDown}{Shift>}{ArrowDown}{/Shift}');
				await page
					.elementLocator(
						document.querySelector<HTMLElement>('.au-table-block')!
					)
					.getByRole('button', { name: 'Maximize' })
					.click();
			}
		);
	});

	describe('in a table of nested objects', () => {
		renderOnce(() => show(nested));

		inLightAndDark(
			'the column chooser',
			'state-column-chooser',
			async () => {
				await page.getByRole('button', { name: /^Choose columns/ }).click();
				await expect.element(page.getByRole('menu')).toBeVisible();
			},
			() => escape('[role=menu]')
		);

		inLightAndDark(
			'a nested cell open, and the table’s search',
			'state-cell-open-search',
			async () => {
				document
					.querySelector<HTMLButtonElement>('.au-table .au-expand')!
					.click();
				await page.getByRole('button', { name: 'Search rows' }).click();
				await userEvent.keyboard('a');
			}
		);
	});

	describe('in two documents', () => {
		renderOnce(async () => {
			await page.viewport(1400, 1000);
			const format = { locale: 'en-US', timeZone: 'UTC' };
			await renderView(Preview, { value: orders, format });
			await renderView(Preview, { value: nested, format });
		});

		inLightAndDark(
			'two documents’ searches open, nothing typed',
			'state-two-searches',
			async () => {
				for (const b of document.querySelectorAll<HTMLButtonElement>(
					'.au-find-opener button[aria-label="Search the document"]'
				))
					b.click();
				await expect
					.poll(() => document.querySelectorAll('.au-find').length)
					.toBe(2);
			}
		);
	});

	describe('a sound from the web', () => {
		renderOnce(() =>
			renderView(Preview, {
				value: { title: 'Intro', preview: 'https://cdn.example.com/intro.mp3' }
			})
		);

		inLightAndDark(
			'the dialog before a sound loads from the web',
			'state-web-media-dialog',
			async () => {
				await page.getByRole('button', { name: 'Play' }).click();
				await expect.element(page.getByRole('dialog')).toBeVisible();
			},
			// Mounted on its own, so it outlives the page that asked.
			() => escape('dialog')
		);
	});

	describe('in the outline', () => {
		renderOnce(async () => {
			await renderView(Outline, { value: mixed });
			await expect
				.poll(() => document.querySelectorAll('[data-outline]').length)
				.toBeGreaterThan(3);
		});

		inLightAndDark('the outline', 'state-outline', async () => {});

		inLightAndDark(
			'a line’s menu in the outline',
			'state-outline-menu',
			async () => {
				rightClick(document.querySelectorAll('[role=treeitem]')[1]);
				await expect.element(page.getByRole('menu')).toBeVisible();
			}
		);
	});

	describe('in the structure', () => {
		renderOnce(() => renderView(StructureView, { value: nested }));

		inLightAndDark('the structure', 'state-structure', async () => {});
	});

	describe('in a comparison', () => {
		renderOnce(() =>
			showExample(example('71-api-responses-with-comparison-rules'), 'light')
		);

		inLightAndDark(
			'a comparison’s Ignore… menu',
			'state-compare-ignore',
			async () => {
				await page.getByRole('button', { name: /^Ignore…/ }).click();
				await expect
					.element(page.getByRole('dialog', { name: 'Differences to ignore' }))
					.toBeVisible();
			},
			() => escape('[role=dialog]')
		);

		inLightAndDark(
			'a comparison’s Copy differences… menu',
			'state-compare-copy',
			async () => {
				await page.getByRole('button', { name: 'Copy differences…' }).click();
				await expect.element(page.getByRole('menu')).toBeVisible();
			}
		);
	});

	describe('in the display settings', () => {
		renderOnce(() =>
			renderView(DisplaySettingsMenu, { settings: new DisplaySettings() })
		);

		inLightAndDark(
			'the display settings',
			'state-display-settings',
			async () => {
				await page.getByRole('button').first().click();
				await expect.element(page.getByRole('dialog')).toBeVisible();
			}
		);
	});
});

describe('the known violations', () => {
	// Runs after the pages above: a known violation fixed comes off the list. Only when every page
	// ran, not one picked out with -t.
	it('each still happens', ({ skip }) => {
		skip(seen.size < all.length + 10, 'not every page ran');
		expect(
			KNOWN.filter((k) => !happened.has(k)).map((k) => `${k.rule} ${k.pages}`)
		).toEqual([]);
	});
});
