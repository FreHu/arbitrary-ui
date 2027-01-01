// The dialog that asks which linked files an export takes along: what it lists is what goes.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { shownToExport } from '../preview-page/export-testing';
import type { ToolbarExports } from '../preview-page/toolbar';
import { useSaver } from '../render/download';
import type { ShownDoc } from '../preview-page/doc-shown';
import ExportFilesDialog from './ExportFilesDialog.svelte';
import { exportDocument, type FileExport } from './export-document';
import { FileAsker } from './linked-choice.svelte.ts';
import { docText, type ExportedDoc } from './page';
import '../render/layout.css';

const FILES: Record<string, string> = {
	'map.png': 'x',
	'orders.csv': 'id,total\n1,2\n3,4\n',
	'method.md': '[raw](data/raw.csv) [s](pay.csv)',
	'data/raw.csv': 'a\n1\n',
	'pay.csv': 'name,salary,bank_account\nAnn,4711,SK99\nBo,4712,SK98\n',
	'pay.aui.json':
		'{"salary":{"mask":true,"label":"Pay"},"bank_account":{"hidden":true}}'
};
const REPORT =
	'# R\n\n![m](map.png)\n\n[o](orders.csv "embed")\n\n[m](method.md#x) [p](pay.csv) [b](../budget.xlsx) [g](gone.csv)\n';

/** Starts an export of `doc` beside FILES, and gives the dialog's asker and what gets saved. */
async function exporting(
	doc: Partial<ShownDoc> = {},
	{
		as = 'page',
		locked = [],
		files = FILES,
		asker
	}: {
		as?: FileExport;
		locked?: string[];
		files?: Record<string, string>;
		asker?: FileAsker;
	} = {}
) {
	await page.viewport(900, 700);
	const saved: Blob[] = [];
	onTestFinished(
		useSaver((_, data) => {
			saved.push(data);
			return Promise.resolve('saved');
		})
	);
	const exports: ToolbarExports = {
		runtime: () => Promise.resolve({ js: '', css: '' }),
		folder: () =>
			Promise.resolve({
				files: Object.keys(files),
				read: (path: string) =>
					locked.includes(path)
						? Promise.reject(new Error('EBUSY: locked'))
						: Promise.resolve(
								path in files
									? new TextEncoder().encode(files[path])
									: undefined
							)
			})
	};
	const d = shownToExport(
		{
			name: 'report.md',
			text: REPORT,
			css: '',
			auiOptions: {},
			files: { auiText: '' },
			...doc
		},
		exports
	);
	// Drawn once: a second export asks in the same place.
	const asks = asker ?? new FileAsker();
	if (!asker) await render(ExportFilesDialog, { asker: asks });
	const done = exportDocument(
		as,
		{ ...d, folder: exports.folder },
		exports,
		asks
	);
	return { saved, done, asker: asks };
}
const dialog = () => page.getByRole('dialog');
const row = (name: string) =>
	page.getByRole('treeitem').filter({ hasText: name }).first();
const box = (name: string) =>
	row(name).getByRole('checkbox', { includeHidden: true });
const all = () =>
	page.getByRole('checkbox', { name: t('linked.linked', { n: '2' }) });
const now = () =>
	dialog().getByRole('button', { name: t('exportFiles.now'), exact: true });
const settled = () =>
	expect
		.poll(() => document.querySelector('.total')?.getAttribute('aria-busy'))
		.toBe('false');

/** Reads the files a saved page carries, and its document. */
async function carried(data: Blob) {
	const html = new DOMParser().parseFromString(await data.text(), 'text/html');
	return {
		files: [...html.querySelectorAll('[data-path]')].map((e) =>
			e.getAttribute('data-path')
		),
		doc: parseJson(await docText(html.getElementById('au-doc')!)) as ExportedDoc
	};
}

describe('the dialog of an export that links to files', () => {
	it('lists what goes, says what is hidden and masked in it, and what stays out', async () => {
		const { saved, done } = await exporting();
		await expect.element(now()).toHaveFocus();
		await settled();
		await expect.element(box('map.png')).toBeDisabled();
		await expect.element(box('orders.csv')).toBeChecked();
		await expect.element(box('pay.csv')).toBeChecked();
		await expect.element(all()).toBeChecked();
		const text = () => dialog().element().textContent;
		await expect
			.poll(text)
			.toContain(t('exportFiles.hidden', { fields: 'Bank Account', count: 1 }));
		expect(text()).toContain(
			t('exportFiles.masked', { fields: 'Pay', count: 1 })
		);
		expect(text()).not.toContain('4711');
		expect(text()).toContain(t('exportFiles.out', { n: '2' }));
		expect(text()).toContain('budget.xlsx');
		expect(text()).toContain(t('linked.notFound'));
		expect(text()).toContain(t('exportFiles.count', { n: '4', count: 4 }));
		await userEvent.keyboard('{Enter}');
		await done;
		await expect.element(dialog()).not.toBeInTheDocument();
		const { files } = await carried(saved[0]);
		expect(files.toSorted()).toEqual([
			'map.png',
			'method.md',
			'orders.csv',
			'pay.aui.json',
			'pay.csv'
		]);
	});

	it('leaves out what is unticked, whose links then show as words, and takes a deeper file that is ticked', async () => {
		const { saved, done, asker } = await exporting();
		await settled();
		// A deeper file starts unticked, and can go only with the document that leads to it.
		await page
			.getByRole('button', { name: t('linked.open', { file: 'method.md' }) })
			.click();
		await expect.element(box('raw.csv')).not.toBeChecked();
		await box('raw.csv').click();
		await box('pay.csv').click();
		await expect.element(all()).toBePartiallyChecked();
		await settled();
		await now().click();
		await done;
		const { files, doc } = await carried(saved[0]);
		expect(files.toSorted()).toEqual([
			'data/raw.csv',
			'map.png',
			'method.md',
			'orders.csv'
		]);
		expect(doc.unlinked).toEqual({ '': ['pay.csv'], 'method.md': ['pay.csv'] });

		// The ticks stay while the document is open; Cancel saves nothing.
		const again = await exporting({}, { asker });
		await expect.element(box('pay.csv')).not.toBeChecked();
		await dialog()
			.getByRole('button', { name: t('common.cancel') })
			.click();
		await again.done;
		expect(again.saved).toEqual([]);
	});

	it('ticks all or none at once, and by the keyboard', async () => {
		const { saved, done } = await exporting();
		await settled();
		await all().click();
		await expect.element(box('method.md')).not.toBeChecked();
		await expect.element(box('pay.csv')).not.toBeChecked();
		await expect.element(box('map.png')).toBeChecked();
		(row('pay.csv').element() as HTMLElement).focus();
		await userEvent.keyboard(' ');
		await expect.element(box('pay.csv')).toBeChecked();
		await settled();
		await userEvent.keyboard('{Enter}');
		await done;
		expect((await carried(saved[0])).files).not.toContain('method.md');
	});

	it.each(['pay.csv', 'pay.aui.json'])(
		'says that %s can’t be read, and exports the rest',
		async (locked) => {
			const { saved, done } = await exporting({}, { locked: [locked] });
			await settled();
			await expect.element(box('pay.csv')).not.toBeChecked();
			await expect.element(box('pay.csv')).toBeDisabled();
			expect(dialog().element().textContent).toContain(
				locked === 'pay.csv'
					? 'EBUSY'
					: t('exportFiles.needs', { file: locked })
			);
			await now().click();
			await done;
			expect((await carried(saved[0])).files.toSorted()).toEqual([
				'map.png',
				'method.md',
				'orders.csv'
			]);
		}
	);

	it('takes the files an embedded text links to, also where Enter comes before they are found', async () => {
		const asker = new FileAsker();
		asker.ask = () => Promise.resolve(true);
		const { saved, done } = await exporting(
			{ text: '[n](method.md "embed")\n\n[o](orders.csv)\n' },
			{ asker }
		);
		await done;
		expect((await carried(saved[0])).files).toEqual(
			expect.arrayContaining(['orders.csv', 'data/raw.csv', 'pay.csv'])
		);
	});

	it('stops where a file the document shows can’t be read, as without it', async () => {
		const { saved, done } = await exporting({}, { locked: ['map.png'] });
		await now().click();
		await expect(done).rejects.toThrow('map.png');
		expect(saved).toEqual([]);
	});

	it('names no file whose name a mask hides', async () => {
		const { done, asker } = await exporting({
			text: '---\nclient: "[c](pay.csv)"\n---\n\n[m](method.md)\n',
			auiOptions: { client: { mask: 'redact' } }
		});
		await settled();
		expect(dialog().element().textContent).not.toContain('pay');
		asker.answer(false);
		await done;
	});

	it('asks for a zip too, and not where no linked file would go', async () => {
		const zip = await exporting({}, { as: 'files' });
		await expect.element(dialog()).toBeVisible();
		await settled();
		await now().click();
		await zip.done;
		expect(zip.saved).toHaveLength(1);

		const alone = await exporting({
			text: '[o](orders.csv "embed")\n\n[p](pay.csv "embed")\n\n[dir](data)\n'
		});
		const { notes } = await alone.done;
		expect(alone.saved).toHaveLength(1);
		// Said after the save instead, as nothing asked.
		expect(notes).toContain(
			t('exportFiles.inFile', {
				file: 'pay.csv',
				said: t('exportFiles.hidden', { fields: 'Bank Account', count: 1 })
			})
		);
	});
});
