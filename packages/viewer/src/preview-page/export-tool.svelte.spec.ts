// Export on the toolbar of a page that shows one file, as VS Code's preview and DeepSeek Harness's tab have
// it: what goes out is what the page shows, and nothing a mask hides.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { viewerDoc } from '../document/doc-testing';
import { docText, type ExportedDoc } from '../export/page';
import { mountOwnViewer } from '../mount.svelte';
import { useSaver, type Saved } from '../render/download';
import {
	openPanelGroup,
	openSettings,
	panelClick
} from '../render/table-testing';
import type { ViewerDoc } from '../types';
import { mountToolbar, type ToolbarExports } from './toolbar';

const PEOPLE = '[{"n":1,"email":"ann@x.com"},{"n":2,"email":"bob@x.com"}]';

/** Holds the page's code: none, as what a page carries is what counts here. */
const NO_CODE: ToolbarExports = {
	runtime: () => Promise.resolve({ js: '', css: '' })
};

/** Shows a file under a toolbar, by default `people.json` with Export on, and takes what it saves. */
async function shown(
	doc: Partial<ViewerDoc> = {},
	{
		exports = NO_CODE,
		answer = 'saved',
		inShadow = false
	}: {
		exports?: ToolbarExports | null;
		answer?: Saved;
		inShadow?: boolean;
	} = {}
) {
	await page.viewport(1200, 900);
	const box = document.body.appendChild(document.createElement('div'));
	const root = inShadow ? box.attachShadow({ mode: 'open' }) : box;
	const target = root.appendChild(document.createElement('div'));
	const saved: { name: string; data: Blob }[] = [];
	const unsave = useSaver((name, data) => {
		saved.push({ name, data });
		return Promise.resolve(answer);
	});
	const kept = new Map<string, string>();
	const at: { viewer?: ReturnType<typeof mountOwnViewer> } = {};
	const toolbar = mountToolbar(
		{
			load: (key) => kept.get(key) ?? null,
			save: (key, value) => void kept.set(key, value)
		},
		() => at.viewer,
		{ target, ...(exports && { exports }) }
	);
	at.viewer = mountOwnViewer(
		target,
		viewerDoc(PEOPLE, {
			name: 'people.json',
			files: { auiText: '' },
			saveView: () => {},
			...toolbar.chosen,
			...doc
		}),
		{ fillsWindow: true, viewStatus: toolbar.status }
	);
	onTestFinished(async () => {
		await at.viewer?.destroy();
		await toolbar.destroy();
		box.remove();
		// Said where no viewer shows yet, a message goes on the page and outlives the box.
		for (const el of document.querySelectorAll('.au-toast')) el.remove();
		unsave();
	});
	return { viewer: at.viewer, saved, root, kept };
}

const button = () =>
	page.getByRole('button', { name: t('app.exportPage'), exact: true });
const choice = (label: string) =>
	page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) });
/** Exports as the dialog that opens has it. */
const exportNow = () =>
	page
		.getByRole('dialog')
		.getByRole('button', { name: t('exportFiles.now'), exact: true })
		.click();
const openChoices = () =>
	page.getByRole('button', { name: t('app.exportChoices') }).click();

/** Reads the document a saved page carries. */
async function carried(data: Blob): Promise<ExportedDoc> {
	const html = new DOMParser().parseFromString(await data.text(), 'text/html');
	return parseJson(
		await docText(html.getElementById('au-doc')!)
	) as ExportedDoc;
}

describe('Export on the toolbar', () => {
	it('saves the page as it shows: a sort, a hidden column and a mask not saved are in it', async () => {
		const { saved } = await shown();
		const cell = () => document.querySelector('.au-td[data-key="email"]');
		await expect.poll(cell).toBeTruthy();
		await userEvent.click(
			document.querySelector('.au-table th[data-key="n"] button')!
		);
		await openSettings(cell()!);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
		await userEvent.keyboard('{Escape}');
		await button().click();
		await exportNow();
		await expect.poll(() => saved.length).toBe(1);
		expect(saved[0].name).toBe('people.html');
		const doc = await carried(saved[0].data);
		expect(JSON.stringify(doc)).not.toContain('@x.com');
		expect(doc.auiOptions['$[].email']).toEqual({ mask: 'redact' });
		expect(doc.auiOptions.$?.sort).toBeTruthy();
		expect(doc).toMatchObject({ fileName: 'people.json', fonts: 'system' });
		expect(doc.colorScheme).toBeUndefined();
	});

	it('writes nothing of the document but what the page needs', async () => {
		const { saved } = await shown({
			css: 'td { color: red }',
			auiOptions: { email: { mask: 'redact' } },
			files: { auiText: '{ "email": { "mask": "redact" } } // ann@x.com' }
		});
		await button().click();
		await exportNow();
		await expect.poll(() => saved.length).toBe(1);
		const doc = await carried(saved[0].data);
		expect(JSON.stringify(doc)).not.toContain('ann@x.com');
		expect(doc).not.toHaveProperty('text');
		expect(doc).not.toHaveProperty('files');
	});

	it('is missing where the host has no way to export', async () => {
		await shown({}, { exports: null });
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		expect(button().elements()).toHaveLength(0);
	});

	it('saves nothing while the text doesn’t read, and says the line', async () => {
		const { viewer, saved } = await shown({ text: '[\n{"n": ' });
		const says = (line: number) =>
			expect
				.poll(() =>
					[...document.querySelectorAll('.au-toast')].map((e) => e.textContent)
				)
				.toContain(t('app.exportInvalid', { file: 'people.json', line }));
		// Never read: nothing shows, and the click says why.
		await button().click();
		await says(2);
		viewer.update({ text: '[{"n": 7}]' });
		await expect.element(button()).toBeEnabled();
		viewer.update({ text: '[{"n": 7},\n\n{"n"' });
		await openChoices();
		await choice(t('app.exportAsFields')).click();
		await says(3);
		expect(saved).toHaveLength(0);
		viewer.update({ text: '[{"n": 8}]' });
		await expect.poll(() => document.querySelector('.parse-error')).toBeNull();
		// The button is named by the way picked last.
		document.querySelector<HTMLButtonElement>('.export-now')!.click();
		// The copy with the added columns asks nothing.
		await expect.poll(() => saved.length).toBe(1);
	});

	it('saves nothing of a file its bytes don’t read as', async () => {
		const { saved } = await shown({
			name: 'book.xlsx',
			text: '',
			value: { file: 'book.xlsx' },
			original: new Uint8Array([80, 75]),
			readError: 'End of central directory not found'
		});
		await button().click();
		await expect
			.poll(() => document.querySelector('.au-toast')?.textContent)
			.toBe(t('app.exportInvalid', { file: 'book.xlsx', line: 0 }));
		expect(saved).toHaveLength(0);
	});

	it('keeps the way picked last, and names the button by it', async () => {
		const { saved, kept } = await shown();
		await openChoices();
		await choice(t('app.exportAsFiles')).click();
		await exportNow();
		await expect.poll(() => saved.length).toBe(1);
		expect(saved[0].name).toBe('people.zip');
		await expect
			.element(
				page.getByRole('button', { name: t('app.exportFiles'), exact: true })
			)
			.toBeEnabled();
		expect([...kept.values()]).toContain('files');
	});

	it('has the zip off for a file of bytes under a mask, and says why', async () => {
		await shown({
			name: 'people.parquet',
			text: '',
			value: [{ email: 'ann@x.com' }],
			original: new Uint8Array([80, 65, 82, 49]),
			auiOptions: { email: { mask: 'redact' } }
		});
		await openChoices();
		const zip = choice(t('app.exportAsFiles'));
		await expect.element(zip).toBeDisabled();
		expect(zip.element().textContent).toContain(t('app.exportZipMasked'));
	});

	it('says that part of a file goes out, with the way to all of it, and has the page say so', async () => {
		const part = { shown: 1, total: 100001 };
		const readWhole = vi.fn();
		const { saved } = await shown({
			name: 'big.parquet',
			text: '',
			value: [{ n: 1 }],
			original: new Uint8Array([80, 65, 82, 49]),
			part,
			readWhole
		});
		await button().click();
		const dialog = page.getByRole('dialog');
		await expect
			.poll(() => document.querySelector('dialog')?.textContent)
			.toContain(t('exportFiles.part', { n: '1', count: 1, total: '100,001' }));
		await dialog.getByRole('button', { name: t('app.readAll') }).click();
		await expect.element(dialog).not.toBeInTheDocument();
		expect(readWhole).toHaveBeenCalledOnce();
		await expect.element(button()).toBeEnabled();
		expect(saved).toHaveLength(0);

		await button().click();
		await exportNow();
		await expect.poll(() => saved.length).toBe(1);
		expect((await carried(saved[0].data)).part).toEqual(part);
	});

	it('gives the keyboard back to the button on Esc', async () => {
		const { saved } = await shown();
		await button().click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(button()).toHaveFocus();
		expect(saved).toHaveLength(0);
	});

	it('saves nothing while the aui file doesn’t read, and names it', async () => {
		const { saved, root } = await shown(
			{ files: { auiText: '{ "email": { "mask": "redact" }' } },
			{ inShadow: true }
		);
		const now = () => root.querySelector<HTMLButtonElement>('.export-now');
		await expect.poll(() => now()?.disabled).toBe(false);
		now()!.click();
		// In the viewer's own root, where its styles reach.
		await expect
			.poll(() => root.querySelector('.au-toast')?.textContent)
			.toBe(t('app.exportAuiInvalid', { file: 'people.aui.json' }));
		expect(saved).toHaveLength(0);
	});

	it('saves nothing while a file it names can’t be read, and names it', async () => {
		const { saved } = await shown(
			{ css: 'td { background: url(face.png) }' },
			{
				exports: {
					...NO_CODE,
					folder: () =>
						Promise.resolve({
							files: ['face.png'],
							read: () => Promise.reject(new Error('locked'))
						})
				}
			}
		);
		await button().click();
		await exportNow();
		await expect
			.poll(() => document.querySelector('.au-toast')?.textContent)
			.toBe(
				"Nothing was exported: couldn't read face.png. Try again once it can be read."
			);
		expect(saved).toHaveLength(0);
	});

	it.each<[Saved, boolean]>([
		['saved', true],
		['cancelled', false],
		['failed', false]
	])('once %s, says which masks hide nothing: %s', async (answer, says) => {
		const { saved } = await shown(
			{
				auiOptions: { emial: { mask: 'redact' } },
				ownKeys: { emial: ['mask'] },
				files: { auiText: '{ "emial": { "mask": "redact" } }' }
			},
			{ answer }
		);
		await expect
			.poll(() => document.querySelector('.au-mask-unused'))
			.toBeTruthy();
		await button().click();
		await exportNow();
		await expect.poll(() => saved.length).toBe(1);
		await expect.element(button()).toBeEnabled();
		const said = () =>
			document.querySelector('.au-toast')?.textContent?.includes('emial')
			?? false;
		if (says) await expect.poll(said).toBe(true);
		else expect(document.querySelector('.au-toast')).toBeNull();
	});
});
