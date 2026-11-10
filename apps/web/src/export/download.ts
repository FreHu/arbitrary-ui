import { exportHtml, type ExportedDoc } from '@arbitrary-ui/viewer/export/page';
import { RUNTIME_FILES } from './runtime-files';
import { downloadFile } from '@arbitrary-ui/viewer/render/download';
import { workFiles, type WorkDoc } from '@arbitrary-ui/core/input/work-files';
import { zip } from '@arbitrary-ui/core/input/zip';

/** The renderer `npm run build:export` writes, served beside the app. */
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

/** Saves the data and its hints, CSS, labels and schema as one zip, `<title>.zip`. */
export async function downloadWorkFiles(title: string, doc: WorkDoc) {
	downloadFile(`${title}.zip`, await zip(workFiles(doc)), 'application/zip');
}
