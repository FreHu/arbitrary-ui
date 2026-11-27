import { exportHtml, type ExportedDoc } from '@arbitrary-ui/viewer/export/page';
import { RUNTIME_FILES } from './runtime-files';
import { downloadFile } from '@arbitrary-ui/viewer/render/download';
import { zip, type ZipFile } from '@arbitrary-ui/core/input/zip';
import type { DataCopy } from '@arbitrary-ui/core/infer/data-copy';

/** Loads the renderer `npm run build:export` writes, served beside the app. */
async function runtime(): Promise<{ js: string; css: string }> {
	const [js, css] = await Promise.all(
		[RUNTIME_FILES.js, RUNTIME_FILES.css].map(async (f) => {
			const r = await fetch(new URL(`export/${f}`, document.baseURI));
			if (!r.ok) throw new Error(`export/${f}: ${r.status}`);
			return r.text();
		})
	);
	return { js, css };
}

/** Saves the document as one page that shows it as the app does, without the app. */
export async function downloadPage(doc: ExportedDoc) {
	const html = await exportHtml(await runtime(), doc);
	downloadFile(`${doc.title}.html`, html, 'text/html;charset=utf-8');
}

const COPY_TYPES: Record<DataCopy['format'], string> = {
	json: 'application/json',
	yaml: 'application/yaml',
	csv: 'text/csv',
	ndjson: 'application/x-ndjson'
};

/** Saves a copy of the data with the columns its options add (copyWithAddedFields), by its name. */
export function downloadDataCopy(copy: DataCopy) {
	downloadFile(
		copy.name,
		copy.text,
		`${COPY_TYPES[copy.format]};charset=utf-8`
	);
}

/** Saves the files to keep working on (see workFiles, comparisonFiles) as one zip, `<title>.zip`. */
export async function downloadWorkFiles(title: string, files: ZipFile[]) {
	downloadFile(`${title}.zip`, await zip(files), 'application/zip');
}
