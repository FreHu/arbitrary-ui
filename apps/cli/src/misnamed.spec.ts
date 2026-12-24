// A file read from its bytes is read as what they are by every command, though its name says a text.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { dataSchemaFile } from './infer-schema';
import { reportFiles } from './report-files';
import { exportFile, type ExportOptions } from './export-file';
import { options, TempFolder } from './files-testing';

const folder = new TempFolder();
const o = options<ExportOptions>;
const workbook = () =>
	readFileSync(
		join(
			import.meta.dirname,
			'../../../packages/spreadsheets/src/examples/tables/excel-workbook.xlsx'
		)
	);

describe('a workbook named as CSV', () => {
	it('reads as the workbook it is, with no word of it as CSV', async () => {
		const read = async (name: string) =>
			exportFile(folder.write({ [name]: workbook() }), o({ quiet: true }));
		const named = await read('export.csv');
		expect(named.doc.value).toEqual((await read('shop.xlsx')).doc.value);
		expect(named.doc.read.csvProblems).toBeUndefined();
	});

	it('is compared by its tables too', async () => {
		const compared = async (names: string[]) => {
			folder.write(Object.fromEntries(names.map((n) => [n, workbook()])));
			const given = names.map((n) => join(folder.dir, n));
			const { report } = await reportFiles(given, o(), { locale: 'en' });
			return report.tables.map((table) => table.items);
		};
		expect(await compared(['old.csv', 'new.csv'])).toEqual(
			await compared(['old.xlsx', 'new.xlsx'])
		);
	});

	it('gets the schema of the workbook', async () => {
		const schema = async (name: string) =>
			(await dataSchemaFile(folder.write({ [name]: workbook() }))).text;
		expect(await schema('export.csv')).toBe(await schema('shop.xlsx'));
	});
});
