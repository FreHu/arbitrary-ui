import { exportHtml, type ExportedDoc } from './page';

/** The renderer `npm run build:export` writes, served beside the app. */
async function runtime(): Promise<{ js: string; css: string }> {
	const [js, css] = await Promise.all(
		['runtime.js', 'runtime.css'].map(async (f) => {
			const r = await fetch(new URL(`export/${f}`, document.baseURI));
			if (!r.ok) throw new Error(`export/${f}: ${r.status}`);
			return r.text();
		})
	);
	return { js, css };
}

/** Saves the document as one page that shows it as the app does, without the app. */
export async function downloadPage(doc: ExportedDoc) {
	const html = exportHtml(await runtime(), doc);
	const url = URL.createObjectURL(
		new Blob([html], { type: 'text/html;charset=utf-8' })
	);
	const a = document.createElement('a');
	a.href = url;
	a.download = `${doc.title.replace(/[\\/:*?"<>|]+/g, '_')}.html`;
	a.click();
	URL.revokeObjectURL(url);
}
