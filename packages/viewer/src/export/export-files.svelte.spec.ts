// The dialog that asks which linked files an export takes along: what it lists is what goes.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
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
		listed = 0,
		asker
	}: {
		/** Holds the folder's list back this long, in milliseconds. */
		listed?: number;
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
		folder: async () => {
			if (listed) await new Promise((r) => setTimeout(r, listed));
			return {
				files: Object.keys(files),
				read: (path: string) =>
					locked.includes(path)
						? Promise.reject(new Error('EBUSY: locked'))
						: Promise.resolve(
								path in files
									? new TextEncoder().encode(files[path])
									: undefined
							)
			};
		}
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
	dialog().getByRole('button', { name: t('common.export'), exact: true });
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
	it('lists what goes, says what is hidden and masked in it, and what is excluded', async () => {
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

	it('gives a file the same box where it is listed again, under itself too, and the document itself a fixed one', async () => {
		const { saved, done } = await exporting(
			{},
			{
				files: {
					...FILES,
					'method.md': '[r](report.md) [m](method.md)',
					'report.md': REPORT
				}
			}
		);
		await settled();
		const total = () => document.querySelector('.total')?.textContent;
		const before = total();
		await row('method.md').getByRole('button').click();
		await expect.element(box('report.md')).toBeChecked();
		await expect.element(box('report.md')).toBeDisabled();
		expect(row('report.md').element().textContent).toMatch(/\d+ B/);
		expect(total()).toBe(before);
		await expect.element(all()).toBeChecked();
		const method = (i: number) =>
			page
				.getByRole('treeitem')
				.filter({ hasText: 'method.md' })
				.nth(i)
				.getByRole('checkbox', { includeHidden: true });
		for (const on of [false, true]) {
			await method(1).click();
			for (const i of [0, 1])
				await expect
					.poll(() => (method(i).element() as HTMLInputElement).checked)
					.toBe(on);
			expect((all().element() as HTMLInputElement).indeterminate).toBe(!on);
		}
		await settled();
		expect(total()).toBe(before);
		await now().click();
		await done;
		const { files } = await carried(saved[0]);
		expect(files).not.toContain('report.md');
		expect(files.filter((p) => p === 'method.md')).toHaveLength(1);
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

	it('names the columns a table leaves out, as it names hidden ones, and a file masked whole', async () => {
		const files = {
			'cols.json': '[{"id":1,"a":1,"b":{"x":1}},{"id":2,"a":2,"b":{"x":2}}]',
			'cols.aui.json': '{"$":{"columns":["id"]}}',
			'whole.json': '[{"id":4711}]',
			'whole.aui.json': '{"$":{"mask":true}}'
		};
		const { done, asker } = await exporting(
			{ text: '[c](cols.json) [w](whole.json)' },
			{ files }
		);
		await settled();
		const text = () => dialog().element().textContent;
		await expect
			.poll(text)
			.toContain(t('exportFiles.hidden', { fields: 'A and B', count: 2 }));
		await expect.poll(text).toContain(t('exportFiles.whole'));
		// Read with the line, as it stands under it.
		await expect
			.element(row('cols.json'))
			.toHaveAccessibleDescription(
				t('exportFiles.hidden', { fields: 'A and B', count: 2 })
			);
		asker.answer(false);
		await done;
	});

	it('keeps what can’t go out of the list as all is unticked', async () => {
		const files = {
			...FILES,
			'w.xml': '<r><a>4711</a></r>',
			'w.aui.json': '{"a":{"mask":true}}',
			'broken.json': '[1]',
			'broken.aui.json': '{"a":'
		};
		const { done, asker } = await exporting(
			{ text: '[m](method.md) [w](w.xml) [b](broken.json)' },
			{ files }
		);
		await settled();
		const out = () =>
			[...document.querySelectorAll('li.out')].map((e) => e.textContent);
		await expect.poll(out).toHaveLength(2);
		const before = out();
		const one = page.getByRole('checkbox', {
			name: t('linked.linked', { n: '1' })
		});
		await one.click();
		await settled();
		expect(out()).toEqual(before);
		await expect.element(one).not.toBeChecked();
		expect(row('w.xml').elements()).toHaveLength(0);
		asker.answer(false);
		await done;
	});

	it('stops where a file the document shows can’t be read, and says so before', async () => {
		const { saved, done } = await exporting({}, { locked: ['map.png'] });
		await settled();
		await expect
			.poll(() => document.querySelector('.total')?.textContent?.trim())
			.toBe(t('exportFiles.stops', { files: 'map.png', count: 1 }));
		await expect.element(box('map.png')).not.toBeChecked();
		expect(row('map.png').element().textContent).not.toContain('0 B');
		expect(dialog().element().textContent).toContain('EBUSY');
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

	it('opens without files too, small: the document, what its table doesn’t show, the size', async () => {
		const lines = async (text: string, auiOptions: AuiOptions) => {
			const { saved, done } = await exporting(
				{ name: 'd.json', text, auiOptions },
				{ files: {} }
			);
			await expect.element(now()).toHaveFocus();
			await settled();
			await expect.element(dialog().getByText('d.json')).toBeVisible();
			expect(document.querySelector('.question-body')).toBeNull();
			expect(page.getByRole('treeitem').elements()).toHaveLength(0);
			expect(document.querySelector('.total')?.textContent).toMatch(
				/^\s*Page of about/
			);
			await new Promise((r) => setTimeout(r, 30));
			const said = [...document.querySelectorAll('.files > .said')].map((e) =>
				e.textContent?.trim()
			);
			await userEvent.keyboard('{Enter}');
			expect((await done).notes).toEqual([]);
			expect(saved).toHaveLength(1);
			return said;
		};
		const rows = '[{"id":1,"pay":1},{"id":2,"pay":2}]';
		const hidden = t('exportFiles.hidden', { fields: 'Pay', count: 1 });
		expect(await lines(rows, {})).toEqual([]);
		expect(
			await lines(rows, { $: { columns: ['id'] as ColumnKey[] } })
		).toEqual([hidden]);
		expect(await lines(rows, { pay: { hidden: true } })).toEqual([hidden]);
		// What select leaves out isn't in the page, and so isn't named.
		const both = `{"rows":${rows},"other":{"z":1}}`;
		const select = { select: '$.rows' };
		expect(await lines(both, { $: select, z: { hidden: true } })).toEqual([]);
		expect(
			await lines(both, { $: select, '$.rows[].pay': { hidden: true } })
		).toEqual([hidden]);
	});

	/** Gives what is said of the document `text`, shown by `auiOptions`. */
	const saidOf = async (text: string, auiOptions: AuiOptions) => {
		const { asker, done } = await exporting(
			{ name: 'd.json', text, auiOptions },
			{ files: {} }
		);
		await settled();
		await new Promise((r) => setTimeout(r, 30));
		const said = [...document.querySelectorAll('.files > .said')].map((e) =>
			e.textContent?.trim()
		);
		asker.answer(false);
		await done;
		return said;
	};

	it('warns of no column a comparison shows, and says that tiles leave fields out', async () => {
		const columns = ['id'] as ColumnKey[];
		const side = '[{"id":1,"pay":1},{"id":2,"pay":2}]';
		const both = `{"a":${side},"b":${side.replace('"pay":2', '"pay":3')}}`;
		expect(
			await saidOf(both, {
				$: { view: 'diff' },
				'$.a': { columns },
				'$.b': { columns }
			})
		).toEqual([]);
		const tiles = { $: { view: 'tiles' } };
		expect(
			await saidOf('[{"name":"a","pay":1},{"name":"b","pay":2}]', tiles)
		).toEqual([t('exportFiles.tiles')]);
		expect(
			await saidOf('[{"name":"a","pay":null},{"name":"b"}]', tiles)
		).toEqual([]);
	});

	it('warns of no empty column, and of one shown in part names the rest', async () => {
		const rows =
			'[{"id":1,"gone":null,"who":{"name":"a","mail":"x"}},{"id":2,"gone":"","who":{"name":"b","mail":"y"}}]';
		expect(
			await saidOf(rows, {
				$: { columns: ['id', 'who.name'] as ColumnKey[] }
			})
		).toEqual([t('exportFiles.hidden', { fields: 'Who › Mail', count: 1 })]);
		expect(await saidOf(rows, { gone: { hidden: true } })).toEqual([]);
	});

	it('saves one file where Enter is held down', async () => {
		const { saved, done } = await exporting();
		await expect.element(now()).toHaveFocus();
		const held = new KeyboardEvent('keydown', {
			key: 'Enter',
			repeat: true,
			bubbles: true,
			cancelable: true
		});
		now().element().dispatchEvent(held);
		// Not taken back, the browser presses the button.
		expect(held.defaultPrevented).toBe(true);
		const inList = new KeyboardEvent('keydown', {
			key: 'Enter',
			repeat: true,
			bubbles: true,
			cancelable: true
		});
		row('pay.csv').element().dispatchEvent(inList);
		await expect.element(dialog()).toBeVisible();
		expect(saved).toEqual([]);
		await userEvent.keyboard('{Enter}');
		await done;
		expect(saved).toHaveLength(1);
	});

	it('says of a text opened without its folder that its files are excluded', async () => {
		const { asker, done } = await exporting({}, { files: {} });
		await expect
			.element(dialog().getByText(t('exportFiles.alone')))
			.toBeVisible();
		asker.answer(false);
		await done;
	});

	it('is there before a folder that takes long is listed, which then fills it in', async () => {
		const { saved, done } = await exporting({}, { listed: 400 });
		await expect.element(now()).toHaveFocus();
		expect(page.getByRole('treeitem').elements()).toHaveLength(0);
		await userEvent.keyboard('{Enter}');
		await done;
		// Enter before the list still takes the linked files, as they start ticked.
		expect((await carried(saved[0])).files).toContain('pay.csv');
	});

	it('asks for a zip too, and of files compared lists none they name', async () => {
		const zip = await exporting({}, { as: 'files' });
		await expect.element(dialog()).toBeVisible();
		await settled();
		await now().click();
		await zip.done;
		expect(zip.saved).toHaveLength(1);

		const compared = await exporting(
			{
				name: 'a + b',
				files: {
					auiText: '',
					comparison: {
						files: [
							{ name: 'a.md', text: REPORT },
							{ name: 'b.md', text: 'x' }
						],
						text: REPORT,
						auiText: ''
					}
				}
			},
			{ as: 'files' }
		);
		await expect
			.element(dialog().getByText('a + b', { exact: true }))
			.toBeVisible();
		await settled();
		expect(page.getByRole('treeitem').elements()).toHaveLength(0);
		await now().click();
		await compared.done;
		expect(compared.saved).toHaveLength(1);
	});
});
