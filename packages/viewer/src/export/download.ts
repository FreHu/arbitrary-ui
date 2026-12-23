// Writes each kind of export into a file and hands it to the page's saver.
import type { DataCopy } from '@arbitrary-ui/core/infer/data-copy';
import { zip, type ZipFile } from '@arbitrary-ui/core/input/zip';
import { saveFile, type Saved } from '../render/download';
import { exportParts, type ExportedDoc, type PageOptions } from './page';

/**
 * Saves the document as one page that shows it as the preview does, without the app, carrying the files
 * of `folder` it names. `notes` says what to tell of those (ExportedPage.notes).
 */
export async function downloadPage(
	runtime: () => Promise<{ js: string; css: string }>,
	doc: ExportedDoc,
	o?: Pick<PageOptions, 'folder' | 'hidden'>
): Promise<{ saved: Saved; notes: string[] }> {
	const { parts, notes } = await exportParts(await runtime(), doc, o);
	// A Blob of the parts: the files a page carries can be more text than one string holds.
	const html = new Blob(parts, { type: 'text/html;charset=utf-8' });
	return { saved: await saveFile(`${doc.title}.html`, html), notes };
}

const COPY_TYPES: Record<DataCopy['format'], string> = {
	json: 'application/json',
	yaml: 'application/yaml',
	csv: 'text/csv',
	ndjson: 'application/x-ndjson'
};

/** Saves a copy of the data with the columns its options add (copyWithAddedFields), by its name. */
export const downloadDataCopy = (copy: DataCopy): Promise<Saved> =>
	saveFile(
		copy.name,
		new Blob([copy.text], { type: `${COPY_TYPES[copy.format]};charset=utf-8` })
	);

/** Saves the files to keep working on (see workFiles, comparisonFiles) as one zip, `<title>.zip`. */
export const downloadWorkFiles = async (
	title: string,
	files: ZipFile[]
): Promise<Saved> =>
	saveFile(
		`${title}.zip`,
		new Blob([await zip(files)], { type: 'application/zip' })
	);
