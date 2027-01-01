import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FileAsker } from '@arbitrary-ui/viewer/export/linked-choice.svelte.ts';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { exported, zipped } from '@arbitrary-ui/viewer/export/download-testing';
import { asked } from './ask.svelte';
import type { DocumentToExport } from '@arbitrary-ui/viewer/export/export-document';
import { Exporting } from './exporting.svelte.ts';

vi.mock(
	'@arbitrary-ui/viewer/export/download',
	() => import('@arbitrary-ui/viewer/export/download-testing')
);
const printed = vi.hoisted(() => vi.fn());
vi.mock('@arbitrary-ui/viewer/render/printing.svelte.ts', () => ({
	printPage: printed
}));

/** Builds what the page hands an export: `orders.json` holding two orders. */
function doc(change: Partial<DocumentToExport> = {}): DocumentToExport {
	const value = [{ id: 1 }, { id: 2 }];
	return {
		work: {
			name: 'orders.json',
			text: JSON.stringify(value),
			value,
			auiOptions: {},
			auiText: '',
			css: '',
			schema: '',
			schemaFiles: {}
		},
		title: 'orders',
		printedName: 'orders.json',
		auiName: 'orders.aui.json',
		settings: { auiOptions: {}, language: 'en' } as ViewerSettings,
		format: 'json',
		read: {},
		...change
	};
}

/** Answers the dialog of an export, which shows what goes out, as Enter does. */
const shownFirst = vi.spyOn(FileAsker.prototype, 'ask');
beforeEach(() => {
	shownFirst.mockClear();
	shownFirst.mockResolvedValue(true);
});

describe('Exporting', () => {
	it('offers a schema only for one document, its text reading or not', () => {
		const over = (d: DocumentToExport) =>
			new Exporting({} as Workspace, () => d, vi.fn());
		expect(over(doc())).toMatchObject({
			choices: { can: { fields: true } },
			canSchema: true
		});
		// The click says why nothing comes of it (refusesExport).
		expect(over(doc({ error: 'Unexpected end' }))).toMatchObject({
			choices: { can: { fields: true } },
			canSchema: true
		});
		const compared = doc({
			comparison: { files: [], text: '', auiText: '' }
		});
		expect(over(compared).canSchema).toBe(false);
	});

	it('makes the schema in the Schema tab, with no file to write, asking before it replaces one there', async () => {
		const saved = vi.fn<(text: string) => void>();
		const ex = new Exporting({} as Workspace, () => doc(), saved);
		await ex.makeSchemaInTab();
		expect(JSON.parse(saved.mock.calls[0][0])).toMatchObject({ type: 'array' });
		// Nothing to say beyond what the tab shows: no bar.
		expect(ex.schemaMade).toBeUndefined();

		// A value the schema leaves out as a likely mistake is worth the bar.
		const statuses = Array.from({ length: 1000 }, (_, i) => ({
			status: i === 7 ? 'shiped' : ['paid', 'shipped'][i % 2]
		}));
		const typo = new Exporting(
			{} as Workspace,
			() => doc({ work: { ...doc().work, value: statuses } }),
			() => {}
		);
		await typo.makeSchemaInTab();
		expect(typo.schemaMade).toMatchObject({
			name: 'orders.schema.json',
			went: 'tab',
			of: 'orders.json',
			breaks: [{ path: '$[7].status' }]
		});

		const had = new Exporting(
			{} as Workspace,
			() => doc({ work: { ...doc().work, schema: '{"type":"array"}' } }),
			saved
		);
		const refused = had.makeSchemaInTab();
		expect(asked.current?.body).toBe(t('app.schemaReplaceTab'));
		asked.current?.answer(false);
		await refused;
		expect(saved).toHaveBeenCalledTimes(1);
		const agreed = had.makeSchemaInTab();
		asked.current?.answer(true);
		await agreed;
		expect(saved).toHaveBeenCalledTimes(2);
	});

	it('says a schema was written beside the data only once the file holds it', async () => {
		// A file opened by itself has no place for a schema until the reader picks one.
		const opened = (saved: 'saved' | 'needs-pick') => {
			const saveSidecar = vi.fn(() => Promise.resolve(saved));
			const ws = { current: { id: 'a' }, saveSidecar };
			return {
				ex: new Exporting(
					ws as unknown as Workspace,
					() => doc(),
					() => {}
				),
				saveSidecar
			};
		};

		const unplaced = opened('needs-pick');
		await unplaced.ex.makeSchemaInTab();
		expect(unplaced.ex.schemaMade).toBeUndefined();

		const placed = opened('saved');
		await placed.ex.makeSchemaInTab();
		expect(placed.saveSidecar).toHaveBeenCalledWith(
			'schema',
			expect.any(String)
		);
		expect(placed.ex.schemaMade).toMatchObject({ went: 'beside' });
	});

	it('writes the schema beside the open file and hands it to the page', async () => {
		const saveSidecar = vi.fn(() => Promise.resolve('saved' as const));
		const ws = {
			current: { id: 'a', path: 'orders.json' },
			saveSidecar
		} as unknown as Workspace;
		const saved = vi.fn<(text: string) => void>();
		const ex = new Exporting(ws, () => doc(), saved);
		ex.run('schema');
		await vi.waitFor(() => expect(ex.schemaMade).toBeDefined());
		expect(saveSidecar).toHaveBeenCalledWith('schema', expect.any(String));
		expect(JSON.parse(saved.mock.calls[0][0])).toMatchObject({
			type: 'array'
		});
		expect(ex.schemaMade).toMatchObject({
			name: 'orders.schema.json',
			went: 'beside',
			of: 'orders.json'
		});
	});

	it('says before a file read in part goes out that it does, as a page or a PDF, and has the page say so', async () => {
		exported.length = 0;
		const part = { shown: 2, total: 100001 };
		const read = doc({ part });
		const ex = new Exporting(
			{ catalogs: {} } as unknown as Workspace,
			() => read,
			vi.fn()
		);
		const body = t('app.exportPartBody', {
			n: '2',
			count: 2,
			total: '100,001'
		});

		ex.run('pdf');
		expect(asked.current?.body).toBe(body);
		asked.current?.answer(false);
		expect(printed).not.toHaveBeenCalled();

		ex.run('pdf');
		asked.current?.answer(true);
		await vi.waitFor(() => expect(printed).toHaveBeenCalledOnce());
		expect(exported).toHaveLength(0);

		// A page's own dialog says it.
		ex.run('page');
		expect(asked.current).toBeUndefined();
		await vi.waitFor(() => expect(exported).toHaveLength(1));
		expect(shownFirst.mock.calls[0][0].part?.text).toBe(
			t('exportFiles.part', { n: '2', count: 2, total: '100,001' })
		);
		expect(exported[0].part).toEqual(part);
		exported.length = 0;
	});

	/** Makes an export of `d`, as the page holds it. */
	const over = (d: Partial<DocumentToExport>) =>
		new Exporting(
			{ catalogs: {} } as unknown as Workspace,
			() => doc(d),
			vi.fn()
		);
	const work = (change: Partial<DocumentToExport['work']>) => ({
		...doc().work,
		...change
	});
	const masks = { id: { mask: 'redact' as const } };

	it('zips a file read from its bytes as it is', async () => {
		zipped.length = 0;
		const original = new File([new Uint8Array([80, 65, 82, 49])], 'a.parquet');
		const ex = over({ original, work: work({ name: 'a.parquet' }) });
		expect(ex.choices.can.files).toBe(true);
		ex.run('files');
		await vi.waitFor(() => expect(zipped).toHaveLength(1));
		expect(zipped[0]).toEqual([
			{ name: 'a.parquet', data: new Uint8Array([80, 65, 82, 49]) }
		]);
		zipped.length = 0;
	});

	it('has the zip off for such a file once a mask hides something in it, or may further on', () => {
		const original = new File([], 'a.parquet');
		const why = t('app.exportZipMasked');
		const masked = over({
			original,
			work: work({ name: 'a.parquet', auiOptions: masks })
		});
		expect([masked.choices.can.files, masked.choices.hints.files]).toEqual([
			false,
			why
		]);
		const inPart = over({
			original,
			part: { shown: 2, total: 9 },
			work: work({ name: 'a.parquet', auiOptions: { b: { mask: 'redact' } } })
		});
		expect([inPart.choices.can.files, inPart.choices.hints.files]).toEqual([
			false,
			why
		]);
	});

	it('has the copy with added columns off where the file can’t be written back, and says why', () => {
		const read = over({
			original: new File([], 'a.docx'),
			work: work({ name: 'a.docx', value: { file: 'a.docx' } })
		});
		expect([read.choices.can.fields, read.choices.hints.fields]).toEqual([
			false,
			t('app.exportFieldsNotWritten')
		]);
		const code = over({ work: work({ name: 'a.py', value: 'x = 1' }) });
		expect([code.choices.can.fields, code.choices.hints.fields]).toEqual([
			false,
			t('app.exportFieldsText')
		]);
	});

	it('says before the click where a file goes out as JSON', () => {
		expect(over({}).choices.hints).toEqual({});
		expect(over({ format: 'xml' }).choices.hints.fields).toBe(
			t('app.exportFieldsAsJson', { format: 'XML' })
		);
		expect(over({ format: 'log' }).choices.hints.fields).toBe(
			t('app.exportFieldsAsLines')
		);
		expect(over({ format: 'ndjson' }).choices.hints).toEqual({});
		const masked = (name: string, auiOptions: AuiOptions = masks) =>
			work({ name, auiOptions });
		expect(
			over({ format: 'csv', work: masked('a.csv') }).choices.hints
		).toEqual({});
		for (const d of [
			{ format: 'xml', work: masked('a.xml') },
			{ format: 'log', work: masked('a.log') },
			{ format: 'csv', work: masked('a.csv', { $: { mask: 'redact' } }) }
		] satisfies Partial<DocumentToExport>[])
			expect(over(d).choices.hints.files).toBe(t('app.exportZipAsJson'));
		expect(
			over({ comparison: { files: [], text: 'x', auiText: '' } }).choices.hints
				.files
		).toBe(t('app.exportZipCombined'));
		const edited = over({
			editedFrom: 'a.parquet',
			work: work({ name: 'a.json' })
		});
		expect([edited.choices.hints.files, edited.choices.hints.fields]).toEqual([
			t('app.exportZipEdited'),
			t('app.exportFieldsEdited')
		]);
	});

	it('exports the part the select option finds, masked, with no query left to run again', async () => {
		const value = [
			{ id: 1, email: 'ann@example.com' },
			{ id: 2, email: 'bo@example.com' }
		];
		const auiOptions = {
			$: { select: '$[?@.id == 2]', heading: 'Orders' },
			email: { mask: 'redact' as const }
		};
		const ex = new Exporting(
			{ catalogs: {} } as unknown as Workspace,
			() => doc({ work: { ...doc().work, value, auiOptions } }),
			vi.fn()
		);
		ex.run('page');
		await vi.waitFor(() => expect(exported).toHaveLength(1));
		expect(exported[0]).toMatchObject({
			value: { id: 2, email: REDACTED },
			path: [1],
			auiOptions: { $: { heading: 'Orders' } }
		});
		expect(JSON.stringify(exported[0].value)).not.toContain('bo@');
	});

	it('zips the files a markdown page embeds, with their aui files, so it opens whole unzipped', async () => {
		const text = '# Report\n\n[Orders](report/orders.csv "embed")\n';
		const files: Record<string, string> = {
			'report/orders.csv': 'id,total\n1,5\n',
			'report/orders.aui.json': '{ "total": { "label": "Total" } }',
			'other.csv': 'not,named\n'
		};
		const ex = new Exporting(
			{} as Workspace,
			() =>
				doc({
					work: {
						...doc().work,
						name: 'report.md',
						text,
						value: parseMarkdown(text)
					},
					folder: () =>
						Promise.resolve({
							files: Object.keys(files),
							read: (p: string) =>
								Promise.resolve(new TextEncoder().encode(files[p]))
						})
				}),
			vi.fn()
		);
		ex.run('files');
		await vi.waitFor(() => expect(zipped).toHaveLength(1));
		expect(zipped[0].map((f) => f.name)).toEqual(
			expect.arrayContaining([
				'report.md',
				'report/orders.csv',
				'report/orders.aui.json'
			])
		);
		expect(zipped[0].map((f) => f.name)).not.toContain('other.csv');
	});
});
