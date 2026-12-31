// Save view on files compared: all the reader set goes into the file that keeps their rules, beside what that holds.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	openPanelGroup,
	openSettings,
	panelClick
} from '@arbitrary-ui/viewer/render/table-testing';
import { EditorView } from '@codemirror/view';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { freshFolder, writeFile } from '#web/workspace/opfs-testing.ts';
import { NOTHING_KEPT, openApp, refreshApp } from './page-testing';

const RULES = 'cities.aui.json';
const MASK = { mask: 'redact' };

let dir: FileSystemDirectoryHandle;
beforeEach(async () => {
	dir = await freshFolder('compared-save-spec');
});

/** Compares a.csv and b.csv, picked in the browser's own picker with the aui files `beside`; the save dialog gives `saveAs` in turn. */
async function compare(
	beside: Record<string, object> = {},
	saveAs: (string | undefined)[] = [],
	kept: Record<string, string> = {}
) {
	const handles = [
		await writeFile(dir, 'a.csv', 'id,city\n1,Brno\n2,Ostrava\n'),
		await writeFile(dir, 'b.csv', 'id,city\n1,Brno\n2,Plzen\n')
	];
	for (const [name, aui] of Object.entries(beside))
		handles.push(await writeFile(dir, name, JSON.stringify(aui)));
	vi.spyOn(window, 'showOpenFilePicker').mockResolvedValue(handles);
	const dialog = vi
		.spyOn(window, 'showSaveFilePicker')
		.mockImplementation(async () => {
			const name = saveAs.shift();
			if (!name) throw new DOMException('no', 'AbortError');
			return writeFile(dir, name, '');
		});
	onTestFinished(() => void vi.restoreAllMocks());
	await openApp(
		{ layout: 'side', panes: 'files,preview' },
		{ ...NOTHING_KEPT, ...kept }
	);
	await page.getByRole('link', { name: t('app.openFiles') }).click();
	await expect.poll(cities).toContain('Plzen');
	return dialog;
}

const cityCells = () => [
	...document.querySelectorAll('.au-table tbody .au-td[data-key="city"]')
];
const cities = () =>
	cityCells()
		.map((td) => td.textContent)
		.join();
const isMasked = () =>
	cityCells().length > 0 && !/Plzen|Ostrava/.test(cities());

/** Masks the cities from the column's settings. */
async function maskCities() {
	await openSettings(cityCells()[0]);
	await openPanelGroup(t('menu.mask'));
	await panelClick(t('menu.maskRedact'));
	await userEvent.keyboard('{Escape}');
	await expect.poll(isMasked).toBe(true);
}

const button = (unsaved: boolean) =>
	page.getByRole('button', {
		name: t(unsaved ? 'app.saveViewUnsaved' : 'app.saveView'),
		exact: true
	});
const held = async (name = RULES) =>
	JSON.parse(
		await (await (await dir.getFileHandle(name)).getFile()).text()
	) as Record<string, object>;
/** Lists the options that `name` holds, whatever keys they are under. */
const options = async () => Object.values(await held().catch(() => ({})));
const pause = () => new Promise((r) => setTimeout(r, 500));

describe('Save view on a comparison', () => {
	it('keeps a mask, there again as the comparison opens again', async () => {
		await compare({}, [undefined, RULES]);
		await maskCities();
		await button(true).click();
		await pause();
		// Cancelled: still to be saved.
		await expect.element(button(true)).toBeVisible();
		await button(true).click();
		await expect.poll(options).toContainEqual(MASK);
		await expect.element(button(false)).toBeVisible();
		await refreshApp(1400);
		await expect.poll(isMasked).toBe(true);
	});

	it('leaves what the file holds of other comparisons, and copies nothing of a compared file’s own aui file', async () => {
		const others = {
			ean: { compare: false, label: 'Code' },
			$: { compare: { trim: true } }
		};
		const dialog = await compare({
			[RULES]: others,
			'a.aui.json': { city: { label: 'Town' } }
		});
		await maskCities();
		await button(true).click();
		await expect.poll(options).toContainEqual(MASK);
		expect(await held()).toMatchObject(others);
		expect(JSON.stringify(await held())).not.toContain('Town');
		expect(dialog).not.toHaveBeenCalled();
	});

	it('takes out a rule the reader takes out, and no other', async () => {
		await compare({
			[RULES]: { $: { compare: { ignoreCase: true } }, ean: { compare: false } }
		});
		document
			.querySelector<HTMLElement>('.au-diff-view button[aria-haspopup]')!
			.click();
		await page.getByRole('checkbox', { name: t('compare.ignoreCase') }).click();
		await userEvent.keyboard('{Escape}');
		await button(true).click();
		await expect
			.poll(async () => JSON.stringify(await held()))
			.not.toContain('ignoreCase');
		expect(await held()).toMatchObject({ ean: { compare: false } });
	});

	it('writes options typed in the tab too, unsaved until then', async () => {
		await compare({ [RULES]: { ean: { compare: false } } });
		await expect.element(button(false)).toBeVisible();
		await userEvent.keyboard('{Alt>}2{/Alt}');
		const editors = () =>
			[...document.querySelectorAll<HTMLElement>('.cm-editor')].map((e) =>
				EditorView.findFromDOM(e)!
			);
		const tab = () =>
			editors().find((v) => v.state.doc.toString().includes('ean'));
		await expect.poll(tab).toBeTruthy();
		tab()!.dispatch({
			changes: { from: 1, insert: '"city":{"mask":"redact"},' }
		});
		await expect.poll(isMasked).toBe(true);
		await expect.element(button(true)).toBeVisible();
		await pause();
		expect(await held()).toEqual({ ean: { compare: false } });
		await button(true).click();
		await expect
			.poll(() => held())
			.toEqual({ city: MASK, ean: { compare: false } });
		await expect.element(button(false)).toBeVisible();
	});

	it('Always save waits for the click that says where, and saves at once from there', async () => {
		const dialog = await compare({}, [RULES], {
			'arbitrary-ui:saves-view': 'on'
		});
		await maskCities();
		await pause();
		expect(dialog).not.toHaveBeenCalled();
		await button(true).click();
		await expect.poll(options).toContainEqual(MASK);
		await openSettings(cityCells()[0]);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskNone'));
		await expect.poll(options).not.toContainEqual(MASK);
		expect(dialog).toHaveBeenCalledOnce();
	});
});
