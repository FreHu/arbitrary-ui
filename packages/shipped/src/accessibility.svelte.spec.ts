// What axe (Deque's accessibility engine) can check of WCAG 2.0, 2.1 and 2.2, levels A and AA: every
// example rendered as a host renders it, in light and dark, and the states only a reader's action
// opens (menus, dialogs, the search, the outline). What axe can't judge is listed for a person with
// a screen reader.
//
// The examples show in the color-blind-safe theme, the one that promises AA: there color contrast
// is held to too. Every other theme runs on request (`npm run test:a11y:themes`, vitest's mode
// `themes`), its contrast reported. The dark pass checks contrast alone: switching the scheme
// restyles the page and changes nothing axe's other rules read.
import './install';
import axe from 'axe-core';
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { t as musicT } from '@arbitrary-ui/music/i18n/index';
import { examples, loadExample, type Example } from '@arbitrary-ui/examples';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import problemChild from '@arbitrary-ui/examples/fixtures/problem-child.json';
import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
import Outline from '@arbitrary-ui/viewer/render/diagram/Outline.svelte';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import DocumentStructure from '@arbitrary-ui/viewer/render/diagram/DocumentStructure.svelte';
import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
import {
	builtInName,
	builtInTheme,
	builtInThemes
} from '@arbitrary-ui/viewer/themes/index';
import { followColorScheme } from '@arbitrary-ui/viewer/colorScheme';
import {
	fromMore,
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

/** Holds the known violations found so far, and the pages checked. */
const happened = new Set<(typeof KNOWN)[number]>();
const seen = new Set<string>();

async function check(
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
async function showExample(e: Example, mode: 'light' | 'dark', theme: string) {
	await page.viewport(1400, 1000);
	const l = await loadExample(e);
	const { auiOptions, schemaOptions } = documentOptions({
		aui: l.auiText,
		folders: l.folderAui,
		parts: l.parts,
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

const example = (id: string) => all.find((e) => e.id === id)!;

/**
 * Sets the color scheme as a host's mode does (`data-color-scheme`; the CSS and the canvases follow it),
 * so a page rendered once is audited in light and then in dark. The listener it adds for printing
 * goes at once.
 */
const scheme = (mode: 'light' | 'dark') => followColorScheme(mode)();

/** Names a page by its example, and its theme when that isn't the AA one. */
const pageName = (id: string, theme: string) =>
	theme === AA_THEME ? id : `${id} (${theme})`;

// Renders each example once per theme, audited in light, then in dark on the same page.
describe.for(
	THEMES.flatMap((theme) =>
		all.map((e) => [pageName(e.id, theme), e, theme] as const)
	)
)('every example, %s', ([name, e, theme]) => {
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
				await page
					.getByRole('button', { name: t('filter.title', { column: 'City' }) })
					.click();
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
				// The list of matches too: the bar opens without it, and its button stays as last left.
				const list = page.getByRole('button', { name: t('find.list') });
				if (list.element().getAttribute('aria-pressed') !== 'true')
					await list.click();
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
				await fromMore(t('table.selectItems'));
				await userEvent.keyboard('{ArrowDown}{Shift>}{ArrowDown}{/Shift}');
				await fromMore('Maximize', document.querySelector('.au-table-block')!);
			}
		);
	});

	describe('with labels turned off', () => {
		// A field and a card's field with `"labelHidden": true`: their names stay for screen readers.
		renderOnce(() =>
			show(
				{
					title: 'Team',
					owner: 'Ann',
					people: [
						{ name: 'Ann', role: 'Lead' },
						{ name: 'Bo', role: 'Design' }
					]
				},
				{
					title: { labelHidden: true },
					people: { cards: true },
					name: { labelHidden: true }
				}
			)
		);

		inLightAndDark('an object’s field and cards', 'state-labels-off', () =>
			expect
				.poll(() => document.querySelectorAll('.detail-label.sr-only').length)
				.toBeGreaterThan(0)
		);
	});

	describe('in a table with a computed column', () => {
		renderOnce(() =>
			show(
				orders,
				parseAui(
					JSON.stringify({ $: { compute: { doubled: 'items * 2' } } }),
					'en'
				).auiOptions
			)
		);

		inLightAndDark(
			'its formula in the formula row, written in, with a mistake said under it',
			'state-formula-row',
			async () => {
				await page
					.getByRole('button', { name: t('formula.editColumn') })
					.click();
				const field = page.getByRole('combobox', {
					name: t('formula.editTitle', { name: 'doubled' })
				});
				await field.click();
				await userEvent.keyboard('{Control>}a{/Control}itemz * 2');
				await expect.element(field).toHaveAttribute('aria-invalid', 'true');
			},
			async () => {
				await userEvent.keyboard('{Escape}');
			}
		);
	});

	describe('in a table of nested objects', () => {
		renderOnce(() => show(nested));

		inLightAndDark(
			'the side panel, its columns and a column’s settings',
			'state-side-panel',
			async () => {
				await page
					.getByRole('button', {
						name: new RegExp(`^${t('table.chooseColumns')}`)
					})
					.click();
				await page
					.getByRole('button', { name: 'Status', exact: true })
					.last()
					.click();
				await expect
					.element(page.getByRole('complementary').first())
					.toBeVisible();
			},
			async () => {
				await page.getByRole('button', { name: t('sidePanel.close') }).click();
				await expect
					.poll(() => document.querySelector('.au-side-panel'))
					.toBeNull();
			}
		);

		inLightAndDark(
			'a nested cell open, and the table’s search',
			'state-cell-open-search',
			async () => {
				document
					.querySelector<HTMLButtonElement>('.au-table .au-expand')!
					.click();
				await page
					.getByRole('button', { name: t('table.searchItems') })
					.click();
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
					`.au-find-opener button[aria-label="${t('find.open')}"]`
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
				await page.getByRole('button', { name: musicT('music.play') }).click();
				await expect.element(page.getByRole('dialog')).toBeVisible();
			},
			// Mounted on its own, so it outlives the page that asked.
			() => escape('dialog')
		);
	});

	describe('in the outline', () => {
		renderOnce(async () => {
			await renderView(Outline, { value: problemChild });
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
		renderOnce(() => renderView(DocumentStructure, { value: nested }));

		inLightAndDark('the structure', 'state-structure', async () => {});
	});

	describe('in a comparison', () => {
		renderOnce(() =>
			showExample(example('api-responses-and-their-noise'), 'light', 'slate')
		);

		inLightAndDark(
			'a comparison’s Ignore… menu',
			'state-compare-ignore',
			async () => {
				await page
					.getByRole('button', { name: new RegExp(`^${t('compare.ignore')}`) })
					.click();
				await expect
					.element(page.getByRole('dialog', { name: t('compare.ignoreMenu') }))
					.toBeVisible();
			},
			() => escape('[role=dialog]')
		);

		inLightAndDark(
			'a comparison’s Copy differences… menu',
			'state-compare-copy',
			async () => {
				await page.getByRole('button', { name: t('patch.copy') }).click();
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
		skip(seen.size < all.length * THEMES.length + 10, 'not every page ran');
		expect(
			KNOWN.filter((k) => !happened.has(k)).map((k) => `${k.rule} ${k.pages}`)
		).toEqual([]);
	});
});
