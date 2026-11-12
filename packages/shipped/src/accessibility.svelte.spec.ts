// What axe (Deque's accessibility engine) can check of WCAG 2.0, 2.1 and 2.2, levels A and AA: every
// example rendered as a host renders it, in light and dark, and the states only a reader's action
// opens (menus, dialogs, the search, the outline). Colour contrast is reported, not held to here:
// the themes' spec owns it. What axe can't judge is listed for a person with a screen reader.
import './install';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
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
import { heading, show } from '@arbitrary-ui/viewer/render/table-testing';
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

/** Violations left open on purpose, by rule and page: each needs a design decision first. */
const KNOWN: { rule: string; pages: RegExp; why: string }[] = [
	{
		rule: 'target-size',
		pages: /^(state-filter-menu|state-document-search)$/,
		why: 'WCAG 2.5.8: the heading funnel (12px) and a cell’s { … } button (20px high) are smaller than 24px; growing them changes the table’s density'
	}
];

/** Rules reported, not held to (see the file's first comment). */
const REPORTED = new Set(['color-contrast']);

/** Until the page stops changing: a select hint, a schema check or a chart may land a frame late. */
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
 * The page's violations as lines (`rule: element — what's wrong`), less the known ones and the
 * reported ones, which go to `report`.
 */
async function audit(name: string, report: (line: string) => void) {
	await settled();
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

/** The known violations found so far, and the pages checked. */
const happened = new Set<(typeof KNOWN)[number]>();
const seen = new Set<string>();

async function check(
	name: string,
	annotate: (message: string) => Promise<unknown>
) {
	const reported: string[] = [];
	const lines = await audit(name, (l) => reported.push(l));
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

/** Every example but the 20 MB one, which tests how large data behaves, not how it reads. */
const all = examples(Object.values(shippedExamples).flat()).filter(
	(e) => e.id !== '07-huge-table'
);

/** An example as a host shows it: its hints, labels, schema and CSS. */
async function showExample(e: Example, mode: 'light' | 'dark') {
	await page.viewport(1400, 1000);
	const l = await loadExample(e);
	const { hints, schemaHints } = sidecarHints({ ...l, language: 'en' });
	await render(Viewer, {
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

describe.each(['light', 'dark'] as const)('every example, %s', (mode) => {
	it.for(all.map((e) => [e.id, e] as const))(
		'%s',
		{ timeout: 60_000 },
		async ([id, e], { annotate }) => {
			await showExample(e, mode);
			await check(id, annotate);
		}
	);
});

/** Right-clicks `el` near its top left corner. */
function contextMenu(el: Element) {
	const r = el.getBoundingClientRect();
	el.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: r.left + 5,
			clientY: r.top + 5
		})
	);
}

describe.each(['light', 'dark'] as const)('what a reader opens, %s', (mode) => {
	let stop = () => {};
	afterEach(() => {
		stop();
		// A dialog a failed test left open would cover the next one's buttons.
		document.querySelectorAll('dialog').forEach((d) => d.remove());
	});
	const colours = () => (stop = followColorScheme(mode));

	it('a column’s menu', async ({ annotate }) => {
		await show(orders);
		colours();
		contextMenu(heading('City'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		await check('state-column-menu', annotate);
	});

	it('a cell’s menu', async ({ annotate }) => {
		await show(orders);
		colours();
		contextMenu(document.querySelector('.au-table tbody td[data-key="city"]')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await check('state-cell-menu', annotate);
	});

	it('the filter menu', async ({ annotate }) => {
		await show(orders);
		colours();
		await page.getByRole('button', { name: 'Filter City' }).click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		await check('state-filter-menu', annotate);
	});

	it('the column chooser', async ({ annotate }) => {
		await show(nested);
		colours();
		await page.getByRole('button', { name: /^Choose columns/ }).click();
		await expect.element(page.getByRole('menu')).toBeVisible();
		await check('state-column-chooser', annotate);
	});

	it('a nested cell open, and the table’s search', async ({ annotate }) => {
		await show(nested);
		colours();
		document.querySelector<HTMLButtonElement>('.au-table .au-expand')!.click();
		await page.getByRole('button', { name: 'Search rows' }).click();
		await userEvent.keyboard('a');
		await check('state-cell-open-search', annotate);
	});

	it('the document search, with what it found', async ({ annotate }) => {
		await show(orders);
		colours();
		await userEvent.keyboard('{Control>}f{/Control}');
		await userEvent.keyboard('Vienna');
		await expect
			.poll(() => document.querySelectorAll('.au-find-hit').length)
			.toBeGreaterThan(0);
		await check('state-document-search', annotate);
	});

	it('two documents’ searches open, nothing typed', async ({ annotate }) => {
		await page.viewport(1400, 1000);
		const format = { locale: 'en-US', timeZone: 'UTC' };
		await render(Preview, { value: orders, format });
		await render(Preview, { value: nested, format });
		colours();
		for (const b of document.querySelectorAll<HTMLButtonElement>(
			'.au-find-opener button'
		))
			b.click();
		await expect
			.poll(() => document.querySelectorAll('.au-find').length)
			.toBe(2);
		await check('state-two-searches', annotate);
	});

	it('the dialog before a sound loads from the web', async ({ annotate }) => {
		await render(Preview, {
			value: { title: 'Intro', preview: 'https://cdn.example.com/intro.mp3' }
		});
		colours();
		await page.getByRole('button', { name: 'Play' }).click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		await check('state-web-media-dialog', annotate);
	});

	it('the outline', async ({ annotate }) => {
		await render(Outline, { value: mixed });
		colours();
		await expect
			.poll(() => document.querySelectorAll('[data-outline]').length)
			.toBeGreaterThan(3);
		await check('state-outline', annotate);
	});

	it('a line’s menu in the outline', async ({ annotate }) => {
		await render(Outline, { value: mixed });
		colours();
		await expect
			.poll(() => document.querySelectorAll('[data-outline]').length)
			.toBeGreaterThan(3);
		contextMenu(document.querySelectorAll('[role=treeitem]')[1]);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await check('state-outline-menu', annotate);
	});

	it('rows selectable, two selected, the table maximized', async ({
		annotate
	}) => {
		await show(orders);
		colours();
		await page.getByRole('button', { name: 'Select rows' }).click();
		await userEvent.keyboard('{ArrowDown}{Shift>}{ArrowDown}{/Shift}');
		await page.getByRole('button', { name: 'Maximize table' }).click();
		await check('state-selecting-maximized', annotate);
	});

	it('the structure', async ({ annotate }) => {
		await render(StructureView, { value: nested });
		colours();
		await check('state-structure', annotate);
	});

	it('a comparison’s Ignore… menu', async ({ annotate }) => {
		await showExample(example('71-api-responses-with-comparison-rules'), mode);
		await page.getByRole('button', { name: /^Ignore…/ }).click();
		await expect
			.element(page.getByRole('dialog', { name: 'Differences to ignore' }))
			.toBeVisible();
		await check('state-compare-ignore', annotate);
	});

	it('a comparison’s Copy differences… menu', async ({ annotate }) => {
		await showExample(example('71-api-responses-with-comparison-rules'), mode);
		await page.getByRole('button', { name: 'Copy differences…' }).click();
		await expect.element(page.getByRole('menu')).toBeVisible();
		await check('state-compare-copy', annotate);
	});

	it('the display settings', async ({ annotate }) => {
		await render(DisplaySettingsMenu, { settings: new DisplaySettings() });
		colours();
		await page.getByRole('button').first().click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		await check('state-display-settings', annotate);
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
