import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { carriedFiles } from '@arbitrary-ui/core/input/carried-files';
import { decodeBytes } from '@arbitrary-ui/core/input/text-in';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import {
	parseMarkdown,
	type MarkdownDoc
} from '@arbitrary-ui/core/infer/markdown';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
import { pageParts } from '@arbitrary-ui/viewer/export/export-page';
import { pageDoc } from '@arbitrary-ui/shipped/warning-samples-testing';
import { plainCopyIn } from '@arbitrary-ui/viewer/export/masked-testing';
import { reportOf } from '@arbitrary-ui/viewer/report';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions } from './export-file';
import { exportPage } from './export-page';
import { options, TempFolder } from './files-testing';
import { folderOf } from './folder-files';

const folder = new TempFolder();

/** Reports the markdown file as `report` does: its blocks, the files it embeds read in. */
async function reportFile(files: Record<string, string | Uint8Array>) {
	const { doc, warnings } = await exportWithEmbeds(
		folder.write(files),
		options<ExportOptions>()
	);
	return {
		tables: reportOf(doc.value, doc.auiOptions, doc.format, doc.schemaOptions),
		warnings
	};
}

const TIMINGS = 'step,ms\nload,120\nparse,80\ndraw,40\n';

describe('exportWithEmbeds', () => {
	it('reports an embedded file as a table by its name, with its own aui file', async () => {
		const { tables, warnings } = await reportFile({
			'notes.md': '# Notes\n\n[Timings](data/timings.csv "embed")\n',
			'data/timings.csv': TIMINGS,
			'data/timings.aui.json': '{ "$[].ms": { "aggregate": "sum" } }'
		});
		expect(warnings).toEqual([]);
		expect(tables).toHaveLength(1);
		expect(tables[0]).toMatchObject({ path: '$.blocks.timings', items: 3 });
		expect(tables[0].totals.map((t) => t.value)).toEqual([240]);
	});

	it('finds an embedded file in another letter case, on every disk, with its own aui file', async () => {
		const { tables, warnings } = await reportFile({
			'docs/notes.md':
				'[Timings](Timings.csv "embed")\n\n[More](Data/more.csv "embed")\n',
			'docs/timings.csv': TIMINGS,
			'docs/timings.aui.json': '{ "$[].ms": { "aggregate": "sum" } }',
			'docs/data/More.csv': TIMINGS
		});
		expect(warnings).toEqual([]);
		expect(tables.map((t) => t.items)).toEqual([3, 3]);
		expect(tables[0].totals.map((t) => t.value)).toEqual([240]);
	});

	it('reads an embedded file as its folder says, counting what opening it alone counts', async () => {
		const files = {
			'notes.md': '# Notes\n\n[Timings](timings.csv "embed")\n',
			'timings.csv': 'load,x,n/a\nparse,y,80\ndraw,z,40\n',
			'aui.json':
				'{ "$": { "files": [{ "$": { "match": "timings.csv", "header": false }, "column 3": { "aggregate": "sum", "sourceUnit": "ms" } }] } }'
		};
		const { tables, warnings } = await reportFile(files);
		expect(warnings).toEqual([]);
		const { doc } = await exportWithEmbeds(
			folder.write(files).replace('notes.md', 'timings.csv'),
			options<ExportOptions>()
		);
		const [alone] = reportOf(
			doc.value,
			doc.auiOptions,
			doc.format,
			doc.schemaOptions
		);
		expect(tables[0].items).toBe(3);
		expect(tables[0].totals).toEqual(alone.totals);
	});

	it('reads the words of the aui files beside an embedded file in the language asked for', async () => {
		const words = (en: string, sk: string) =>
			JSON.stringify({ ms: { label: { en, sk } } });
		const { doc } = await exportWithEmbeds(
			folder.write({
				'notes.md': '[Timings](timings.csv "embed")\n',
				'timings.csv': TIMINGS,
				'timings.aui.json': words('Took', 'Trvanie'),
				'aui.json': words('Time', 'Čas')
			}),
			{ ...options<ExportOptions>(), language: 'sk' }
		);
		expect(doc.auiOptions['$.blocks[0].value[].ms']).toEqual({
			label: 'Trvanie'
		});
	});

	it("lays the markdown file's options over the embedded file's", async () => {
		const { tables } = await reportFile({
			'notes.md': '[Timings](timings.csv "embed")\n',
			'notes.aui.json':
				'{ "$.blocks.timings[].ms": { "aggregate": "max" }, "$.blocks.timings": { "groupBy": "step" } }',
			'timings.csv': TIMINGS,
			'timings.aui.json': '{ "$[].ms": { "aggregate": "sum" } }'
		});
		expect(tables[0].totals.map((t) => [t.aggregate, t.value])).toEqual([
			['max', 120]
		]);
		expect(tables[0].groups?.list).toHaveLength(3);
	});

	it("reports an embedded markdown file's blocks, its own embeds left links", async () => {
		const { tables } = await reportFile({
			'outer.md': '[Inner](inner.md "embed")\n',
			'inner.md':
				'```csv #sizes\nsize\nS\nM\n```\n\n[T](timings.csv "embed")\n',
			'timings.csv': TIMINGS
		});
		expect(tables.map((t) => [t.path, t.items])).toEqual([
			['$.blocks.inner.blocks.sizes', 2]
		]);
	});

	it('says which embeds it couldn’t read, and reports the rest', async () => {
		const { tables, warnings } = await reportFile({
			'notes.md':
				'[Gone](gone.csv "embed")\n\n[Trips](trips.parquet "embed")\n\n[Backup](backup.zip "embed")\n\n[Timings](timings.csv "embed")\n',
			'trips.parquet': 'PAR1',
			'backup.zip': 'PK',
			'timings.csv': TIMINGS
		});
		expect(warnings).toEqual([
			'Embedded gone.csv: not found, so it stays a link.',
			expect.stringMatching(
				/^Embedded trips\.parquet: couldn.t read it, so it stays a link: .*Parquet/
			),
			'Embedded backup.zip: not a kind of file the page shows in place, so it stays a link. Open it on its own.'
		]);
		expect(tables.map((t) => t.path)).toEqual(['$.blocks.timings']);
	});

	it('reports an embedded Parquet file whole, as opened alone', async () => {
		const trips = readFileSync(
			join(
				import.meta.dirname,
				'../../../packages/parquet/src/examples/tables/bike-trips.parquet'
			)
		);
		const { tables, warnings } = await reportFile({
			'notes.md': '# Trips\n\n[Trips](trips.parquet "embed")\n',
			'trips.parquet': new Uint8Array(trips),
			'aui.json': '{ "ended": { "aggregate": "count" } }'
		});
		expect(warnings).toEqual([]);
		const rows = tables.find((t) => t.path === '$.blocks.trips.trips');
		expect(rows?.items).toBeGreaterThan(1000);
		// What the aui.json of its folder asks for.
		expect(rows?.totals.map((t) => t.aggregate)).toContain('count');
	});

	it('leaves a file that embeds nothing as exportFile reads it', async () => {
		const { tables } = await reportFile({ 'orders.csv': TIMINGS });
		expect(tables.map((t) => t.path)).toEqual(['$']);
	});
});

describe('the files beside an embedded one, in another encoding', () => {
	it.each([
		['UTF-8 with a byte-order mark', 'utf8'],
		['UTF-16', 'utf16le']
	] as const)(
		'%s: its options and masks apply, and the files its schema refers to go along',
		async (_, encoding) => {
			const bytes = (text: string) => Buffer.from(`\uFEFF${text}`, encoding);
			const input = folder.write({
				'notes.md': '[People](people.csv "embed")\n',
				'people.csv': 'name,email\nAnn,ann@example.com\nBob,bob@example.com\n',
				'people.aui.json': bytes(
					'{ "$": { "schema": "p.json" }, "name": { "label": "Jméno" }, "email": { "mask": "redact", "values": { "ann@example.com": "Ann" } } }'
				),
				'p.json': bytes('{ "$ref": "defs.json#/people" }'),
				'defs.json': '{ "people": { "type": "array" } }'
			});
			const { doc, warnings } = await exportWithEmbeds(
				input,
				options<ExportOptions>()
			);
			expect(warnings).toEqual([]);
			expect(doc.auiOptions).toMatchObject({
				'$.blocks[0].value[].name': { label: 'Jméno' }
			});
			expect(JSON.stringify(doc.value)).not.toContain('@example');
			const page = await exportPage(input, options<ExportOptions>(), NO_CODE);
			expect(page.notes).toEqual([]);
			const { files } = await carriedFiles(
				['people.csv'],
				['people.csv', 'people.aui.json', 'p.json', 'defs.json'],
				(path) =>
					Promise.resolve(
						existsSync(join(folder.dir, path))
							? readFileSync(join(folder.dir, path))
							: undefined
					),
				{ value: undefined, auiOptions: {}, hidden: new HiddenValues() }
			);
			expect([...files.keys()].sort()).toEqual([
				'defs.json',
				'p.json',
				'people.aui.json',
				'people.csv'
			]);
			for (const { bytes } of files.values())
				expect(decodeBytes(bytes).text).not.toContain('@example');
		}
	);
});

const NO_CODE = { js: '', css: '' };

describe('a page of a markdown file', () => {
	/** Exports the first of `files` and gives the document in its page, the files it carries, and what is said. */
	async function pageOf(files: Record<string, string | Uint8Array>) {
		const { parts, notes, warnings } = await exportPage(
			folder.write(files),
			options<ExportOptions>(),
			NO_CODE
		);
		const html = parts.join('');
		return {
			doc: await pageDoc(html),
			html,
			carried: [...html.matchAll(/data-path="([^"]+)"/g)].map((m) => m[1]),
			said: [...warnings, ...notes]
		};
	}
	/** Lists the kinds of the blocks that show a file. */
	const kinds = (doc: Awaited<ReturnType<typeof pageDoc>>) =>
		(doc.value as MarkdownDoc).blocks
			.filter((b) => b.kind !== 'text')
			.map((b) => b.kind);

	it('carries what it embeds as files, a markdown file’s text and the CSS beside one among them', async () => {
		const { doc, carried, said } = await pageOf({
			'report.md': '[Steps](steps.md "embed")\n\n[T](data/t.csv "embed")\n',
			'steps.md': '# Steps\n\nFirst **this**.\n',
			'data/t.csv': TIMINGS,
			'data/t.css': '.au-th { color: red }'
		});
		expect(kinds(doc)).toEqual(['embed', 'embed']);
		expect(carried.sort()).toEqual(['data/t.css', 'data/t.csv', 'steps.md']);
		expect(said).toEqual([]);
	});

	it('carries a LICENSE it links to, and no folder', async () => {
		const { carried, said } = await pageOf({
			'README.md': '[L](LICENSE) [d](docs) [no](NOTICE)\n',
			LICENSE: 'MIT',
			'docs/a.md': '# A'
		});
		expect(carried).toEqual(['LICENSE']);
		expect(said).toEqual([]);
	});

	it('finds one written in another letter case, with what lies beside it', async () => {
		const { carried } = await pageOf({
			'report.md': '[T](Data/T.csv "embed")\n',
			'data/t.csv': TIMINGS,
			'data/t.aui.json': '{ "ms": { "label": "Took" } }'
		});
		expect(carried.sort()).toEqual(['Data/T.aui.json', 'Data/T.csv']);
	});

	it('holds one that can’t be written with its mask as the data it is, masked', async () => {
		const { doc, html, carried, said } = await pageOf({
			'report.md': '[P](p.xml "embed")\n',
			'p.xml':
				'<people><person><name>Ann</name><pin>4711</pin></person><person><name>Bob</name><pin>4712</pin></person></people>',
			'p.aui.json':
				'{ "pin": { "mask": "redact" }, "name": { "label": "Who" } }'
		});
		expect(kinds(doc)).toEqual(['data']);
		expect(carried).toEqual([]);
		expect(said).toEqual([]);
		expect(JSON.stringify(doc)).toMatch(/Ann.*•/);
		expect(JSON.stringify(doc.auiOptions)).toContain('Who');
		expect(`${html}${JSON.stringify(doc)}`).not.toContain('4711');
	});

	it('stops where a file beside one can’t be read', async () => {
		const { toExport, work } = await exportWithEmbeds(
			folder.write({
				'notes.md': '[Timings](data/timings.csv "embed")\n',
				'data/timings.csv': TIMINGS,
				'data/timings.aui.json': '{ "ms": { "mask": "redact" } }'
			}),
			options<ExportOptions>()
		);
		const files = await folderOf(folder.dir);
		await expect(
			pageParts(
				{
					...toExport,
					folder: () =>
						Promise.resolve({
							...files,
							read: (path) =>
								path === 'data/timings.aui.json'
									? Promise.reject(new Error('locked'))
									: files.read(path)
						})
				},
				work,
				NO_CODE
			)
		).rejects.toThrow("couldn't read data/timings.aui.json");
	});
});

describe('the schemas of the files a markdown page embeds', () => {
	const files = {
		'notes.md': [
			'# Month',
			'[Orders](orders.csv "embed")',
			'[Stock](stock.json "embed")',
			'[May](months/orders-05.csv "embed")',
			'[Pay](pay.csv "embed")',
			'[Cards](months/cards.csv "embed")',
			'[Odd](odd.json "embed")',
			'[Fine](fine.json "embed")'
		].join('\n\n'),
		// Beside it.
		'orders.csv': 'id,total\n1,12\n2,-5.5\n',
		'orders.schema.json':
			'{"items":{"properties":{"total":{"minimum":0,"multipleOf":1}}}}',
		// Named in the data.
		'stock.json': '{"$schema":"defs/s.json","n":"many","of":[{}]}',
		'defs/s.json':
			'{"properties":{"n":{"type":"integer"},"of":{"items":{"$ref":"sku.json"}}}}',
		'defs/sku.json': '{"required":["sku"]}',
		// Named in the folder's "files".
		'months/orders-05.csv': 'id,total\n1,-1\n2,-2\n3,-3\n',
		'months/cards.csv': 'id,card\n1,42\n',
		'months/cards.schema.json':
			'{"items":{"properties":{"card":{"minimum":1000},"id":{"minimum":5}}}}',
		'months/aui.json':
			'{"$":{"files":[{"$":{"match":"orders-*.csv","schema":"m.json"}}]},"card":{"mask":"redact"}}',
		'months/m.json': '{"items":{"properties":{"total":{"minimum":0}}}}',
		// Named in its aui file, which masks a column.
		'pay.csv': 'id,pin,total\n1,42,-1\n',
		'pay.aui.json': '{"$":{"schema":"p.json"},"$[].pin":{"mask":"redact"}}',
		'p.json':
			'{"items":{"properties":{"pin":{"minimum":1000},"total":{"minimum":0}}}}',
		'odd.json': '{"n":1}',
		'odd.schema.json': '{ nope',
		'fine.json': '{"n":1}',
		'fine.schema.json': '{"properties":{"n":{"type":"integer"}}}'
	};
	const runtime = { js: '', css: '' };
	/** Reads off a plain copy what it says of each schema, in order. */
	const saidIn = (html: string) =>
		(
			plainCopyIn(html).match(
				/\d+ values? here breaks? the schema|Not checked against the schema|JSON Schema aren/g
			) ?? []
		).map((s) => s.replace(' here', ''));

	it('are what its values are checked against, as in an export from the app', async () => {
		const path = folder.write(files);
		const all = await folderOf(folder.dir);
		const { made, warnings } = await exportWithEmbeds(
			path,
			options<ExportOptions>()
		);
		const page = await exportPage(path, options<ExportOptions>(), runtime);
		const said = saidIn(page.parts.join(''));
		expect(said).toEqual([
			// Of the two files that hold a masked value.
			'JSON Schema aren',
			'1 value breaks the schema',
			'2 values break the schema',
			'3 values break the schema',
			'Not checked against the schema'
		]);
		// The app hands over the document with its embeds as links, and the page reads the files it carries.
		const fromApp = await exportHtml(
			runtime,
			{ ...made.source, value: parseMarkdown(files['notes.md']) },
			{ folder: all }
		);
		expect(saidIn(fromApp)).toEqual(said);

		expect(warnings.filter((w) => w.startsWith('Embedded'))).toEqual([
			'Embedded orders.csv: $[1].total: The schema expects at least 0.',
			'Embedded orders.csv: $[1].total: The schema expects a multiple of 1.',
			'Embedded stock.json: $.n: The schema expects a whole number here, not text.',
			'Embedded stock.json: $.of[0].sku: Missing: the schema requires it.',
			'Embedded months/orders-05.csv: $[0].total: The schema expects at least 0.',
			'Embedded months/orders-05.csv: $[1].total: The schema expects at least 0.',
			'Embedded months/orders-05.csv: $[2].total: The schema expects at least 0.',
			expect.stringContaining('Embedded pay.csv: $[0].pin'),
			'Embedded pay.csv: $[0].total: The schema expects at least 0.',
			expect.stringContaining('Embedded months/cards.csv: $[0].card'),
			expect.stringContaining('Embedded months/cards.csv: $[0].id'),
			expect.stringContaining("Embedded odd.json: Schema: couldn't check")
		]);
	});
});
