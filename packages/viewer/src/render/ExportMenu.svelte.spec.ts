import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { pageStorage } from '../settings.svelte';
import ExportMenu from './ExportMenu.svelte';

afterEach(() => localStorage.clear());

/** Returns the Export button: named by what it does now, the choice picked last. */
const exportButton = () =>
	page.elementLocator(document.querySelector('.export-now')!);

describe('Export', () => {
	it('exports the page until another way is picked, then that way, remembered for the next visit', async () => {
		const onexport = vi.fn();
		const can = { files: true, fields: true, schema: true };
		const first = await render(ExportMenu, {
			store: pageStorage,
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
			store: pageStorage,
			can,
			disabled: false,
			onexport
		});
		await exportButton().click();
		expect(onexport).toHaveBeenLastCalledWith('schema');
	});

	it('opens from the keyboard on the choice Export makes; arrows skip one that is off', async () => {
		const onexport = vi.fn();
		await render(ExportMenu, {
			store: pageStorage,
			can: { files: false, fields: true, schema: true },
			disabled: false,
			onexport
		});
		const item = (name: RegExp) => page.getByRole('menuitemradio', { name });
		const arrow = page.getByRole('button', { name: 'Export as…' });
		arrow.element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(item(/^Interactive page/)).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		await expect
			.element(item(/^The data with the added columns/))
			.toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(onexport).toHaveBeenLastCalledWith('fields');
		await expect.element(arrow).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect
			.element(item(/^The data with the added columns/))
			.toHaveFocus();
		await userEvent.keyboard('{Escape}');
	});

	it('says under a choice what this document makes of it, off or on', async () => {
		await render(ExportMenu, {
			store: pageStorage,
			can: { files: false, fields: true, schema: true },
			hints: { files: 'Not for this file.' },
			disabled: false,
			onexport: vi.fn()
		});
		await page.getByRole('button', { name: 'Export as…' }).click();
		const zip = page.getByRole('menuitemradio', { name: /^Data and settings/ });
		await expect.element(zip).toBeDisabled();
		expect(zip.element().textContent).toContain('Not for this file.');
	});

	it('exports the page where this document can’t be exported the way picked last', async () => {
		localStorage.setItem('arbitrary-ui:export-as', 'schema');
		const onexport = vi.fn();
		await render(ExportMenu, {
			store: pageStorage,
			can: { files: true, fields: true, schema: false },
			disabled: false,
			onexport
		});
		await exportButton().click();
		expect(onexport).toHaveBeenLastCalledWith('page');
	});
});
