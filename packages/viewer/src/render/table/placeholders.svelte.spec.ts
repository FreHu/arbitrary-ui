import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import environments from '@arbitrary-ui/examples/fixtures/environment-config.json';
import translations from '@arbitrary-ui/examples/comparisons/translations.json';
import {
	auiOf,
	bodyRows,
	openHeadingMenu,
	show,
	showReporting
} from '../table-testing';

const marked = () => [
	...document.querySelectorAll<HTMLElement>('.au-td.au-wrong-placeholders')
];
const sources = () =>
	[...document.querySelectorAll<HTMLElement>('th.au-source-language')].map(
		(th) => th.dataset.key
	);
const MISSPELLED = 'English (en) has no {cout}. Did you mean {count}?';

describe('translations with wrong placeholders', () => {
	it('are marked, say what is wrong, and are counted on their group', async () => {
		await show(translations);
		await expect.poll(() => marked().length).toBe(1);
		const [cell] = marked();
		expect(cell.textContent).toContain('{cout}');
		expect(cell.getAttribute('data-tooltip')).toBe(MISSPELLED);
		await expect
			.element(
				page.getByRole('img', {
					name: t('table.wrongPlaceholdersMark', { problems: MISSPELLED })
				})
			)
			.toBeVisible();
		await expect
			.element(
				page.getByText(t('table.groupWrongPlaceholders', { count: 1, n: '1' }))
			)
			.toBeVisible();
		// Marked apart from a missing one.
		expect(cell.querySelector('.au-missing')).toBeNull();
		expect(sources()).toEqual(['en']);
	});

	it('show alone with their toggle, or beside the missing ones', async () => {
		await show(translations);
		const leaves = () =>
			bodyRows().filter((r) => !r.matches('.au-group')).length;
		const only = page.getByRole('button', {
			name: t('table.wrongPlaceholdersOnly', { n: '1' })
		});
		await userEvent.click(only);
		await expect.poll(leaves).toBe(1);
		await userEvent.click(
			page.getByRole('button', { name: t('table.missingOnly', { n: '10' }) })
		);
		await expect.poll(leaves).toBe(11);
	});

	it('say nothing where there is nothing to say', async () => {
		await show({ en: { a: '{n}', b: 'x' }, cs: { a: '{n}', b: 'y' } });
		expect(marked()).toEqual([]);
		expect(document.body.textContent).not.toContain('Wrong placeholders');
	});

	it('are none in a comparison of settings', async () => {
		await show(environments);
		expect(marked()).toEqual([]);
		expect(sources()).toEqual([]);
	});
});

describe('the source language', () => {
	it('is picked in a language’s menu, written by Save view, and put back by a second click', async () => {
		const edits = await showReporting(translations);
		const item = t('table.sourceLanguage');
		expect(await openHeadingMenu('French (fr)')).toContain(item);
		await userEvent.click(page.getByText(item, { exact: true }));
		await expect.poll(sources).toEqual(['fr']);
		// English and German are held to French now, whose placeholder is the odd one.
		await expect
			.poll(() => marked().map((td) => td.dataset.key))
			.toEqual(['en', 'de']);
		expect(marked()[0].dataset.tooltip).toContain(
			t('placeholders.allAlike', { source: 'French (fr)' })
		);
		expect(edits()).toEqual([
			{ pattern: '$', option: 'sourceLanguage', value: 'fr' }
		]);
		await openHeadingMenu('French (fr)');
		await userEvent.click(page.getByText(item, { exact: true }));
		await expect.poll(sources).toEqual(['en']);
		expect(edits()).toEqual([]);
	});

	it('named in the aui file holds', async () => {
		await show(translations, auiOf('{ "$": { "sourceLanguage": "de" } }'));
		expect(sources()).toEqual(['de']);
	});
});
