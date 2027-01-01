// Writes a data file as the page `export` gives: read as every command reads it, made as the app makes it (makePage).
import { keysSet } from '@arbitrary-ui/core/infer/column-names';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import { pageParts } from '@arbitrary-ui/viewer/export/export-page';
import type { ExportedPage } from '@arbitrary-ui/viewer/export/page';
import { tableWarningsOf } from '@arbitrary-ui/viewer/report';
import { folderOfInput, type DataInput } from './data-input';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions } from './export-file';
import { folderOf } from './folder-files';

/** Holds a page, with what to say of it: `notes` are of the files it carries. */
export interface PageFile extends ExportedPage {
	/** Lists what the read found: option errors, values that break a schema, embeds that stay links. */
	warnings: string[];
}

/** Makes the page of the data file, its text in parts. */
export async function exportPage(
	input: DataInput,
	o: ExportOptions,
	runtime: { js: string; css: string },
	readable?: boolean
): Promise<PageFile> {
	const { toExport, work, made, doc, warnings, own, holds } =
		await exportWithEmbeds(input, o);
	const tableWarnings = tableWarningsOf(
		doc.value,
		doc.auiOptions,
		doc.format,
		doc.schemaOptions,
		doc.path,
		keysSet(own.map(({ text }) => readAui(text ?? '').file))
	);
	const dir = folderOfInput(input);
	const { parts, notes, linked } = await pageParts(
		{
			...toExport,
			...(dir !== undefined && { folder: () => folderOf(dir, holds) })
		},
		work,
		runtime,
		{ readable, made }
	);
	return { parts, notes, linked, warnings: [...warnings, ...tableWarnings] };
}
