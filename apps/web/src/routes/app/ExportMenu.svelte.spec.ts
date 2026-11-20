import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import ExportMenu from './ExportMenu.svelte';

afterEach(() => localStorage.clear());

/** Returns the Export button: named by what it does now, the choice picked last. */
const exportButton = () =>
	page.elementLocator(document.querySelector('.export-now')!);

describe('Export', () => {
	it('exports the page until another way is picked, then that way, remembered for the next visit', async () => {
		const onexport = vi.fn();
		const can = { fields: true, schema: true };
		const first = await render(ExportMenu, {
			can,
			disabled: false,
			onexport
		});
		await exportButton().click();
		expect(onexport).toHaveBeenLastCalledWith('page');
		await page.getByRole('button', { name: 'Export as…' }).click();
		await page.getByRole('menuitemradio', { name: /^JSON Schema/ }).click();
		expect(onexport).toHaveBeenLastCalledWith('schema');
		await first.unmount();
		await render(ExportMenu, {
			can,
			disabled: false,
			onexport
		});
		await exportButton().click();
		expect(onexport).toHaveBeenLastCalledWith('schema');
	});

	it('exports the page where this document can’t be exported the way picked last', async () => {
		localStorage.setItem('arbitrary-ui:export-as', 'schema');
		const onexport = vi.fn();
		await render(ExportMenu, {
			can: { fields: true, schema: false },
			disabled: false,
			onexport
		});
		await exportButton().click();
		expect(onexport).toHaveBeenLastCalledWith('page');
	});
});
