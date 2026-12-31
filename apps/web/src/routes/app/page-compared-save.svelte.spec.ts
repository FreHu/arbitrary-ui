// Save view on files compared: all the reader set goes into the file that keeps their rules, beside what that holds.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	openPanelGroup,
	openSettings,
	panelChoices,
	panelClick
} from '@arbitrary-ui/viewer/render/table-testing';
import { EditorView } from '@codemirror/view';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup } from 'vitest-browser-svelte';
import { freshFolder, writeFile } from '#web/workspace/opfs-testing.ts';
import { openFiles } from './open-files-testing';
import {
	dropOnPage,
	NOTHING_KEPT,
	openApp,
	refreshApp,
	rememberFolder
} from './page-testing';

const RULES = 'cities.aui.json';
const MASK = { mask: 'redact' };

let dir: FileSystemDirectoryHandle;
beforeEach(async () => {
	dir = await freshFolder('compared-save-spec');
});

/** Answers the browser's save dialogs with `names` in turn, none for Cancel. */
function saveInto(names: (string | undefined)[]) {
	onTestFinished(() => void vi.restoreAllMocks());
	return vi.spyOn(window, 'showSaveFilePicker').mockImplementation(async () => {
		const name = names.shift();
		if (!name) throw new DOMException('no', 'AbortError');
		return writeFile(dir, name, '');
	});
}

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
	const dialog = saveInto(saveAs);
	await openApp(
		{ layout: 'side', panes: 'files,preview' },
		{ ...NOTHING_KEPT, ...kept }
	);
	await page.getByRole('link', { name: t('app.openFiles') }).click();
	await expect.poll(() => cityCells().length).toBeGreaterThan(0);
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

/** Saves the view, and checks that the mask is in the rules file and there again after a reload. */
async function keepsMask() {
	await button(true).click();
	await expect.poll(options).toContainEqual(MASK);
	await expect.element(button(false)).toBeVisible();
	await refreshApp(1400);
	await expect.poll(isMasked).toBe(true);
}

describe('Save view on a comparison', () => {
	it('keeps a mask, there again as the comparison opens again', async () => {
		await compare({}, [undefined, RULES]);
		await maskCities();
		await button(true).click();
		await pause();
		// Cancelled: still to be saved.
		await expect.element(button(true)).toBeVisible();
		await keepsMask();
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

	const TEXTS = {
		a: 'id,city\n1,Brno\n2,Ostrava\n',
		b: 'id,city\n1,Brno\n2,Plzen\n'
	};

	it('keeps it for files dropped too', async () => {
		const handles = [
			await writeFile(dir, 'a.csv', TEXTS.a),
			await writeFile(dir, 'b.csv', TEXTS.b)
		];
		saveInto([RULES]);
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		await dropOnPage(handles);
		await expect.poll(cities).toContain('Plzen');
		await maskCities();
		await keepsMask();
	});

	it('keeps it for the two files of a folder alone, not for others there', async () => {
		await rememberFolder(
			{
				'a.csv': TEXTS.a,
				'b.csv': TEXTS.b,
				'c.csv': TEXTS.a,
				'd.csv': TEXTS.b
			},
			{ dir: 'compared-save-spec', id: 'f', name: 'compared-save-spec' }
		);
		const dialog = saveInto([RULES, 'others.aui.json']);
		/** Opens the app as a visit that showed two files of the folder compared left it. */
		const comparing = async (...paths: string[]) => {
			sessionStorage.setItem('arbitrary-ui:tab-shows', 'document');
			await openApp(
				{
					folder: 'compared-save-spec',
					layout: 'side',
					panes: 'files,preview'
				},
				{
					'arbitrary-ui:compared': JSON.stringify({
						files: paths.map((path) => ({ id: 'f', path }))
					})
				}
			);
			await expect.poll(() => cityCells().length).toBeGreaterThan(0);
		};
		await comparing('a.csv', 'b.csv');
		await maskCities();
		await button(true).click();
		await expect.poll(options).toContainEqual(MASK);
		cleanup();
		await comparing('a.csv', 'b.csv');
		await expect.poll(isMasked).toBe(true);
		cleanup();
		await comparing('c.csv', 'd.csv');
		expect(isMasked()).toBe(false);
		const first = await held();
		await maskCities();
		await button(true).click();
		await expect
			.poll(async () =>
				Object.values(await held('others.aui.json').catch(() => ({})))
			)
			.toContainEqual(MASK);
		expect(await held()).toEqual(first);
		expect(dialog).toHaveBeenCalledTimes(2);
	});

	it('of files the app can’t open again isn’t offered, stays unsaved, and says why', async () => {
		const dialog = saveInto([RULES]);
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		openFiles({ 'a.csv': TEXTS.a, 'b.csv': TEXTS.b });
		await expect.poll(cities).toContain('Plzen');
		await maskCities();
		await pause();
		await button(true).click();
		await expect
			.element(page.getByText(t('app.comparisonHasNoFile')))
			.toBeVisible();
		await expect
			.element(page.getByRole('menuitem', { name: t('app.saveView') }))
			.toBeDisabled();
		await userEvent.keyboard('{Escape}');
		await expect.element(button(true)).toBeVisible();
		expect(isMasked()).toBe(true);
		expect(dialog).not.toHaveBeenCalled();
	});

	it('into the file of another comparison leaves what that has; the name offered is the pair’s own', async () => {
		const file = (name: string, text: string) => writeFile(dir, name, text);
		const [a, b, c, d] = [
			await file('a.csv', TEXTS.a),
			await file('b.csv', TEXTS.b),
			await file('c.csv', TEXTS.a.replaceAll('city', 'town')),
			await file('d.csv', TEXTS.b.replaceAll('city', 'town'))
		];
		const dialog = saveInto([RULES, RULES]);
		const picker = vi.spyOn(window, 'showOpenFilePicker');
		const open = async () => {
			await page.getByRole('link', { name: 'Arbitrary UI' }).click();
			await page.getByRole('link', { name: t('app.openFiles') }).click();
		};
		await openApp({ layout: 'side', panes: 'files,preview' }, NOTHING_KEPT);
		picker.mockResolvedValue([a, b]);
		await open();
		await expect.poll(cities).toContain('Plzen');
		await maskCities();
		await button(true).click();
		await expect.poll(options).toContainEqual(MASK);
		picker.mockResolvedValue([c, d]);
		await open();
		const towns = () => [
			...document.querySelectorAll('.au-table tbody .au-td[data-key="town"]')
		];
		await expect.poll(() => towns().length).toBeGreaterThan(0);
		await openSettings(towns()[0]);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
		await userEvent.keyboard('{Escape}');
		await button(true).click();
		await expect.poll(() => held()).toEqual({ city: MASK, town: MASK });
		expect(dialog.mock.calls.map(([o]) => o?.suggestedName)).toEqual([
			'comparison-a-b.aui.json',
			'comparison-c-d.aui.json'
		]);
	});

	it('keeps a label, and the page doesn’t say that it applies to nothing', async () => {
		await compare({ [RULES]: { '$[].city': { label: 'Town' } } });
		await expect
			.poll(() => document.querySelector('thead')?.textContent)
			.toContain('Town');
		await pause();
		expect(document.querySelector('.au-key-unused')).toBeNull();
	});

	it('doesn’t offer to change a mask that a compared file’s own aui file sets, and says so', async () => {
		await compare({
			[RULES]: {},
			'a.aui.json': { '$[].city': MASK }
		});
		await expect.poll(isMasked).toBe(true);
		await openSettings(cityCells()[0]);
		await openPanelGroup(t('menu.mask'));
		const kinds = panelChoices(t('menu.mask'));
		expect(kinds).toHaveLength(5);
		for (const kind of kinds) expect(kind).toMatch(/\(off\)$/);
		expect(kinds.filter((c) => c.includes('[x]'))).toEqual([
			expect.stringMatching(/^Hide all/)
		]);
		await expect.element(page.getByText(t('menu.maskElsewhere'))).toBeVisible();
	});
});
