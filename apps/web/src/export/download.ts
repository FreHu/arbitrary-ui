import { exportHtml, type ExportedDoc } from '@arbitrary-ui/viewer/export/page';
import { RUNTIME_FILES } from './runtime-files';
import { downloadText } from '@arbitrary-ui/viewer/render/download';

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
	downloadText(`${doc.title}.html`, html, 'text/html;charset=utf-8');
}
