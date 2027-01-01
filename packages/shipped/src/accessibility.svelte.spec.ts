// Audits with axe the states only a reader's action opens: menus, dialogs, the search, the outline.
// The examples themselves are audited by accessibility-examples-*.svelte.spec.ts.
import { afterAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { t as musicT } from '@arbitrary-ui/music/i18n/index';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import problemChild from '@arbitrary-ui/examples/fixtures/problem-child.json';
import Outline from '@arbitrary-ui/viewer/render/diagram/Outline.svelte';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import DocumentStructure from '@arbitrary-ui/viewer/render/diagram/DocumentStructure.svelte';
import MarkdownStructure from '@arbitrary-ui/viewer/render/diagram/MarkdownStructure.svelte';
import { PICKS, pagePicks } from '@arbitrary-ui/viewer/render/picks.svelte.ts';
import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
import {
	fromMore,
	heading,
	renderOnce,
	renderView,
	rightClick,
	settingsPanel,
	show,
	showReporting
} from '@arbitrary-ui/viewer/render/table-testing';
import {
	check,
	example,
	knownStillHappen,
	scheme,
	showExample
} from './accessibility-testing';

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
		// Where the view can be saved, a column's menu has its settings too.
		renderOnce(() => showReporting(orders));

		inLightAndDark(
			'a column’s menu',
			'state-column-menu',
			async () => {
				rightClick(heading('City'));
				await expect
					.element(
						page.getByRole('menuitemradio', { name: t('common.settings') })
					)
					.toBeVisible();
			},
			() => escape('[role=menu]')
		);

		inLightAndDark(
			'a cell’s menu',
			'state-cell-menu',
			async () => {
				rightClick(
					document.querySelector('.au-table tbody .au-td[data-key="city"]')!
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
		renderOnce(() => showReporting(nested));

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
					.poll(() => settingsPanel()?.querySelectorAll('.summary').length)
					.toBeGreaterThan(0);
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

	describe.each(['list', 'diagram'] as const)(
		'in the files a markdown file links to, as a %s',
		(mode) => {
			renderOnce(() => {
				pagePicks.set(PICKS.linkedMode, mode);
				return renderView(MarkdownStructure, {
					doc: parseMarkdown(
						'![M](map.png) [m](method.md) [old](old.csv) [w](https://x.example/)\n\n```csv #orders\na\n1\n```\n'
					),
					name: 'report.md',
					settings: { auiOptions: {}, format: {} },
					localFile: () => Promise.resolve(undefined),
					linkPlaces: (hrefs) =>
						Promise.resolve(
							hrefs.map((path) => ({
								kind: path === 'old.csv' ? 'missing' : 'file',
								path
							}))
						),
					onjump() {}
				});
			});
			afterAll(() => pagePicks.set(PICKS.linkedMode, 'list'));

			inLightAndDark(
				`the linked files as a ${mode}`,
				`state-linked-${mode}`,
				async () => {}
			);
		}
	);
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

knownStillHappen(10);
