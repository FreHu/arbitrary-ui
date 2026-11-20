import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { flushSync } from 'svelte';
import './render/layout.css';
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

	it('leave out of the menu what the host sets in its own place', async () => {
		await render(DisplaySettingsMenu, {
			settings: new DisplaySettings(hostStore().store),
			omit: ['theme', 'look', 'fonts', 'language', 'webMedia']
		});
		await page.getByRole('button', { name: 'Display settings' }).click();
		const menu = page.getByRole('dialog', { name: 'Display settings' });
		await expect
			.element(menu.getByRole('combobox', { name: 'Items per page' }))
			.toBeVisible();
		expect(menu.getByRole('combobox').elements()).toHaveLength(7);
		expect(menu.getByRole('checkbox').elements()).toHaveLength(0);
	});
});
