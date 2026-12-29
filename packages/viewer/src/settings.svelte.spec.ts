import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { flushSync } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	DEFAULT_SAMPLE_SIZE,
	sampleSize,
	setSampleSize
} from '@arbitrary-ui/core/infer/sample.svelte';
import './render/layout.css';
import DisplaySettingsFields from './render/DisplaySettingsFields.svelte';
import DisplaySettingsMenu from './render/DisplaySettingsMenu.svelte';
import { DisplaySettings, type SettingsStore } from './settings.svelte';

/** Builds a store of the host's own (VS Code's) and tracks what was saved to it. */
function hostStore(values: Record<string, string> = {}) {
	const saved: [string, string][] = [];
	const store: SettingsStore = {
		load: (key) => values[key] ?? null,
		save(key, value) {
			values[key] = value;
			saved.push([key, value]);
		}
	};
	return {
		store,
		values,
		saved
	};
}

describe('display settings kept by the host', () => {
	it('start from its store, save each change there, and read it again when told', () => {
		const { store, values, saved } = hostStore({
			'arbitrary-ui:page-size': '10'
		});
		const settings = new DisplaySettings(store);
		expect(settings.paging.pageSize).toBe(10);
		const stop = $effect.root(() => settings.keep());
		onTestFinished(stop);
		flushSync();

		settings.pager = 'top';
		flushSync();
		expect(saved).toContainEqual(['arbitrary-ui:pager', 'top']);

		values['arbitrary-ui:page-size'] = '50';
		settings.load();
		expect(settings.paging.pageSize).toBe(50);
		expect(settings.pager).toBe('top');
	});

	it('set how many items a guess reads, where core reads it, and 5,000 until changed', () => {
		const { store, values } = hostStore();
		const settings = new DisplaySettings(store);
		const stop = $effect.root(() => settings.keep());
		onTestFinished(() => {
			stop();
			setSampleSize(DEFAULT_SAMPLE_SIZE);
		});
		flushSync();
		expect(sampleSize()).toBe(5000);
		settings.sampleSize = '20000';
		flushSync();
		expect(sampleSize()).toBe(20_000);
		expect(values['arbitrary-ui:sample-size']).toBe('20000');
		// What isn't a choice falls back to the default.
		values['arbitrary-ui:sample-size'] = '7';
		settings.load();
		flushSync();
		expect(sampleSize()).toBe(5000);
	});

	it('start on Slate from a theme no host offers, such as light or dark kept under the theme key, and keep a folder’s own', () => {
		const { store, values } = hostStore({ 'arbitrary-ui:theme': 'system' });
		const settings = new DisplaySettings(store);
		expect(settings.theme).toBe('builtin:slate');
		values['arbitrary-ui:theme'] = 'folder:abc:themes/mine.theme.css';
		settings.load();
		expect(settings.theme).toBe('folder:abc:themes/mine.theme.css');
	});

	it('keep the words for a missing value as typed: the usual ones until changed', () => {
		const { store, values } = hostStore();
		const settings = new DisplaySettings(store);
		expect(settings.missing).toContain('NULL');
		expect(settings.missing).toContain('NA');
		const stop = $effect.root(() => settings.keep());
		onTestFinished(stop);
		settings.missingText = ' NULL  -\t#N/A ';
		flushSync();
		expect(settings.missing).toEqual(['NULL', '-', '#N/A']);
		expect(values['arbitrary-ui:missing']).toBe(' NULL  -\t#N/A ');
		// Emptied, there are none: only an empty cell is missing.
		values['arbitrary-ui:missing'] = '';
		settings.load();
		expect(settings.missing).toEqual([]);
	});

	it('keep the sites web media loads from, reading "on" kept before the list as every site', () => {
		const { store, values } = hostStore({ 'arbitrary-ui:web-media': 'on' });
		const settings = new DisplaySettings(store);
		expect(settings.webMediaSites).toEqual(['*']);
		expect(settings.webMediaOn).toBe(true);
		const stop = $effect.root(() => settings.keep());
		onTestFinished(stop);
		settings.webMediaOn = false;
		settings.webMedia.allow?.(['cdn.example.com']);
		settings.webMedia.allow?.(['cdn.example.com', 'example.org']);
		flushSync();
		expect(settings.webMedia.sites).toEqual(['cdn.example.com', 'example.org']);
		expect(values['arbitrary-ui:web-media']).toBe(
			'["cdn.example.com","example.org"]'
		);
		values['arbitrary-ui:web-media'] = 'off';
		settings.load();
		expect(settings.webMediaSites).toEqual([]);
	});

	it('list the allowed sites under the checkbox, each to take off', async () => {
		const settings = new DisplaySettings(
			hostStore({
				'arbitrary-ui:web-media': '["cdn.example.com","*.example.org"]'
			}).store
		);
		await render(DisplaySettingsMenu, { settings });
		await page.getByRole('button', { name: t('app.displaySettings') }).click();
		const remove = page.getByRole('button', {
			name: t('webMedia.removeSite', { site: '*.example.org' })
		});
		await expect.element(remove).toBeVisible();
		// The button stays a line high: an icon with no size of its own fills the menu.
		expect(remove.element().getBoundingClientRect().height).toBeLessThan(40);
		await remove.click();
		expect(settings.webMediaSites).toEqual(['cdn.example.com']);
	});

	it('export pages in the system’s fonts until the reader turns that off', async () => {
		const { store } = hostStore();
		const settings = new DisplaySettings(store);
		await render(DisplaySettingsFields, { settings, exportsPages: true });
		const box = page.getByRole('checkbox', {
			name: t('settings.exportSystemFonts')
		});
		await expect.element(box).toBeChecked();
		expect(settings.exportFonts).toBe('system');
		await box.click();
		expect(settings.exportFonts).toBe('app');
		// Drawn in the system's fonts, the app has no others to export.
		settings.fonts = 'system';
		await expect.element(box).not.toBeInTheDocument();
		expect(settings.exportFonts).toBe('system');
	});

	it.each([
		{ savesView: true, exportsPages: true },
		{ savesView: true, exportsPages: false },
		{ savesView: false, exportsPages: true },
		{ savesView: false, exportsPages: false }
	])(
		'put under Saving and exporting what the host has: %o',
		async ({ savesView, exportsPages }) => {
			await render(DisplaySettingsFields, {
				settings: new DisplaySettings(hostStore().store),
				savesView,
				exportsPages
			});
			const section = page.getByRole('group', {
				name: t('settings.sectionSaving')
			});
			expect(section.elements()).toHaveLength(
				savesView || exportsPages ? 1 : 0
			);
			const inSection = (name: string) =>
				section.getByRole('checkbox', { name }).elements().length;
			if (savesView || exportsPages)
				expect([
					inSection(t('app.saveViewSetting')),
					inSection(t('settings.exportSystemFonts'))
				]).toEqual([Number(savesView), Number(exportsPages)]);
		}
	);

	it('leave out of the menu what the host sets in its own place', async () => {
		await render(DisplaySettingsMenu, {
			settings: new DisplaySettings(hostStore().store),
			omit: ['colorScheme', 'theme', 'fonts', 'language', 'webMedia']
		});
		await page.getByRole('button', { name: t('app.displaySettings') }).click();
		const menu = page.getByRole('dialog', { name: t('app.displaySettings') });
		await expect
			.element(menu.getByRole('combobox', { name: t('common.itemsPerPage') }))
			.toBeVisible();
		// The number and date format's is a button: its list has a search.
		expect(menu.getByRole('combobox').elements()).toHaveLength(8);
		expect(menu.getByRole('checkbox').elements()).toHaveLength(0);
	});
});
