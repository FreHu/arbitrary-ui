// The picker of number and date formats, as the settings and the document's menu open it.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import './layout.css';
import { FORMATS } from '../locales';
import { DisplaySettings, type SettingsStore } from '../settings.svelte';
import { ViewStatus } from '../document/view-status.svelte';
import DisplaySettingsMenu from './DisplaySettingsMenu.svelte';
import DisplaySettingsFields from './DisplaySettingsFields.svelte';
import ViewMenu from './ViewMenu.svelte';

const NOWHERE: SettingsStore = { load: () => null, save: () => {} };
const picker = () => document.querySelector('.au-format-picker');
const lines = () => [
	...document.querySelectorAll('.au-format-picker [role=option]')
];
const tags = () => lines().map((l) => (l as HTMLElement).dataset.tag);
/** Gives the tag of the line the keys are on, as the field tells a screen reader. */
const active = () => {
	const id = document.activeElement?.getAttribute('aria-activedescendant');
	return id ? document.getElementById(id)?.dataset.tag : undefined;
};
/** Gives the tag of the line with the check mark. */
const checked = () =>
	lines()
		.filter((l) => l.querySelector('svg'))
		.map((l) => (l as HTMLElement).dataset.tag);
const inView = (tag: string) => {
	const line = document.querySelector(`[data-tag="${tag}"]`)!;
	const [box, list] = [line, line.parentElement!].map((e) =>
		e.getBoundingClientRect()
	);
	return box.top >= list.top && box.bottom <= list.bottom;
};
/** Finds the closed field in the settings, whose name ends with the format picked. */
const field = () =>
	page.getByRole('button', { name: new RegExp(t('settings.dataFormat')) });
/** Finds the menu's line for the file's format, whose name ends with the one stated. */
const menuLine = () =>
	page.getByRole('menuitem', { name: new RegExp(t('app.fileLocale')) });

/** Shows the settings with `pickedLocale` picked, and opens their picker. */
async function inSettings(pickedLocale = '') {
	const settings = new DisplaySettings(NOWHERE);
	settings.pickedLocale = pickedLocale;
	await render(DisplaySettingsFields, { settings });
	await field().click();
	await expect.poll(() => document.activeElement?.role).toBe('combobox');
	return settings;
}

/** Shows the menu beside Save view for a file stated in `current`, and opens its picker. */
async function inMenu(current?: string) {
	const status = new ViewStatus();
	const picked: (string | undefined)[] = [];
	status.fileLocale = { current, set: (tag) => picked.push(tag) };
	await render(ViewMenu, { status });
	await page.getByRole('button', { name: t('app.viewMenu') }).click();
	await menuLine().click();
	await expect.poll(() => document.activeElement?.role).toBe('combobox');
	return picked;
}

describe('the picker of formats', () => {
	it('offers the same formats in the settings and for a file', async () => {
		await inMenu();
		const forFile = tags().slice(1).sort();
		expect(forFile).toEqual([...FORMATS].sort());
		await userEvent.keyboard('{Escape}');
		await expect.poll(picker).toBeNull();
		await inSettings();
		expect(
			tags()
				.slice(1)
				.filter((tag) => tag !== 'ar-EG')
				.sort()
		).toEqual(forFile);
	});

	it('opens in the settings at the one picked, after the browser’s own', async () => {
		await inSettings('sv-SE');
		expect(checked()).toEqual(['sv-SE']);
		expect(active()).toBe('sv-SE');
		await expect.poll(() => inView('sv-SE')).toBe(true);
		expect(lines()[0].textContent).toContain(t('settings.formatsAsLanguage'));
		expect(tags()[1]).toBe(
			new Intl.Locale(navigator.language).maximize().region
				? `${new Intl.Locale(navigator.language).language}-${new Intl.Locale(navigator.language).maximize().region}`
				: undefined
		);
	});

	it('takes typing at once, finds a format by a number, and picks it with Enter', async () => {
		const settings = await inSettings();
		await userEvent.keyboard("1'234");
		await expect.poll(tags).toContain('de-CH');
		expect(tags()).not.toContain('de-DE');
		await userEvent.keyboard('{Control>}a{/Control}switzerland');
		await expect.poll(() => tags()).toContain('fr-CH');
		const [first, second] = tags();
		expect(active()).toBe(first);
		await userEvent.keyboard('{ArrowDown}');
		expect(active()).toBe(second);
		await userEvent.keyboard('{ArrowUp}{Control>}a{/Control}Schweiz{Enter}');
		expect(settings.pickedLocale).toBe('de-CH');
		await expect.poll(picker).toBeNull();
		await expect.element(field()).toHaveTextContent('German (Switzerland)');
		expect(document.activeElement?.textContent).toContain('German');
	});

	it('goes round the ends, and says where nothing matches', async () => {
		const settings = await inSettings('de-DE');
		await userEvent.keyboard('polish{ArrowDown}');
		await expect.poll(tags).toEqual(['pl-PL']);
		expect(active()).toBe('pl-PL');
		await userEvent.keyboard('zzz');
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent(t('settings.formatNone'));
		await userEvent.keyboard('{Enter}');
		expect(settings.pickedLocale).toBe('de-DE');
	});

	it('goes back to the language with its first line', async () => {
		const settings = await inSettings('de-DE');
		await page
			.getByRole('option', { name: t('settings.formatsAsLanguage') })
			.click();
		expect(settings.pickedLocale).toBe('');
	});

	it('lists one a host set that it doesn’t offer', async () => {
		await inSettings('sw-KE');
		expect(checked()).toEqual(['sw-KE']);
		await userEvent.keyboard('{Escape}');
		await expect.element(field()).toHaveTextContent('Swahili');
	});

	it('states a file’s format, and takes it off', async () => {
		const picked = await inMenu('de-de');
		expect(checked()).toEqual(['de-DE']);
		await userEvent.keyboard('hungar{Enter}');
		await expect.poll(() => picked).toEqual(['hu-HU']);
		await page.getByRole('button', { name: t('app.viewMenu') }).click();
		await expect
			.element(menuLine())
			.toHaveTextContent(`${t('app.fileLocale')} German (Germany)`);
		await menuLine().click();
		await page
			.getByRole('option', { name: t('app.fileLocaleGuessed') })
			.click();
		expect(picked).toEqual(['hu-HU', undefined]);
	});

	it('closes alone with Esc where the settings are a popup too', async () => {
		await render(DisplaySettingsMenu, {
			settings: new DisplaySettings(NOWHERE)
		});
		await page.getByRole('button', { name: t('app.displaySettings') }).click();
		await field().click();
		await expect.poll(() => document.activeElement?.role).toBe('combobox');
		await userEvent.keyboard('{Escape}');
		await expect.poll(picker).toBeNull();
		await expect.element(field()).toBeVisible();
	});

	it('fits a phone and a narrow pane, no line wider than it', async () => {
		await page.viewport(320, 560);
		await inSettings('de-CH');
		const box = picker()!.getBoundingClientRect();
		expect(box.left).toBeGreaterThanOrEqual(0);
		expect(box.right).toBeLessThanOrEqual(320);
		expect(box.bottom).toBeLessThanOrEqual(560);
		const list = lines()[0].parentElement!;
		expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
		await page.viewport(1280, 720);
	});
});
