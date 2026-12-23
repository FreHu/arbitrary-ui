import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { exportParts } from '@arbitrary-ui/viewer/export/page';
import { reportOf } from '@arbitrary-ui/viewer/report';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions } from './export-file';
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
			'trips.parquet': new Uint8Array(trips)
		});
		expect(warnings).toEqual([]);
		const rows = tables.find((t) => t.path === '$.blocks.trips.trips');
		expect(rows?.items).toBeGreaterThan(1000);
	});

	it('leaves a file that embeds nothing as exportFile reads it', async () => {
		const { tables } = await reportFile({ 'orders.csv': TIMINGS });
		expect(tables.map((t) => t.path)).toEqual(['$']);
	});
});

describe('a page export of embeds read into their places', () => {
	it('stops where a file beside one can’t be read', async () => {
		const { doc, hidden, holds } = await exportWithEmbeds(
			folder.write({
				'notes.md': '[Timings](data/timings.csv "embed")\n',
				'data/timings.csv': TIMINGS,
				'data/timings.aui.json': '{ "ms": { "mask": "redact" } }'
			}),
			options<ExportOptions>()
		);
		const files = await folderOf(folder.dir);
		await expect(
			exportParts({ js: '', css: '' }, doc, {
				hidden,
				folder: {
					...files,
					holds,
					read: (path) =>
						path === 'data/timings.aui.json'
							? Promise.reject(new Error('locked'))
							: files.read(path)
				}
			})
		).rejects.toThrow("couldn't read data/timings.aui.json");
	});
});
