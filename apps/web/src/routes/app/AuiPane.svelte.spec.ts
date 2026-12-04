import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import AuiPane from './AuiPane.svelte';
import { auiStarters } from './editor-starters.ts';

/** Holds a shop's orders: a field outside the table, and a table with a number column. */
const ORDERS = {
	shop: 'North',
	orders: [
		{ id: 1, customer: 'Ada', total: 12.5, note: '' },
		{ id: 2, customer: 'Bo', total: 7, note: 'gift' }
	]
};
import '@arbitrary-ui/viewer/render/layout.css';

beforeEach(() => localStorage.clear());

/** Shows the aui file's tab holding `text`, with the reference or without, `width` px wide. */
async function show(text: string, reference: boolean, width = 900) {
	await page.viewport(width, 700);
	return render(AuiPane, {
		text,
		reference,
		dark: false,
		measureKey: '',
		format: { locale: 'en-US', timeZone: 'UTC' },
		theme: '',
		starters: () => auiStarters(structureOf(ORDERS))
	});
}

const split = () => document.querySelector<HTMLElement>('.aui-split')!;

describe("the aui file's tab", () => {
	it('over empty options, says what they do and offers first ones naming the data’s fields', async () => {
		await show('', false);
		await expect.element(page.getByText(t('app.auiIntroTitle'))).toBeVisible();
		const starters = page.getByRole('button', { name: /Show|Total|Hide/ });
		expect(starters.elements().map((b) => b.textContent?.trim())).toEqual([
			`${t('app.starterColumns')} "$.orders": { "columns": ["id", "customer", "total", "..."] }`,
			`${t('app.starterTotal')} "total": { "aggregate": "sum" }`,
			`${t('app.starterHidden')} "shop": { "hidden": true }`
		]);
		// A click puts it into the editor, and the intro goes.
		await page
			.getByRole('button', { name: new RegExp(`^${t('app.starterHidden')}`) })
			.click();
		await expect
			.poll(() => document.querySelector('.cm-content')?.textContent)
			.toContain('"hidden": true');
		expect(page.getByText(t('app.auiIntroTitle')).query()).toBeNull();
	});

	it('shows the reference beside the options, with a line to size it by', async () => {
		await show('{}', true);
		await expect
			.poll(() => split().classList.contains('referenced'))
			.toBe(true);
		expect(split().classList.contains('stacked')).toBe(false);
		expect(document.querySelector('.option-reference')).not.toBeNull();
		expect(split().querySelector('[role=separator]')).not.toBeNull();
	});

	it('puts the reference under the options where the tab is narrow', async () => {
		await show('{}', true, 500);
		await expect.poll(() => split().classList.contains('stacked')).toBe(true);
	});
});
