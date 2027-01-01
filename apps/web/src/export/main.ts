// Renders an exported page: reads the document the page carries and shows it.
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { mount } from 'svelte';
import {
	asExported,
	carriedFile,
	carriedPaths,
	DOC_ID,
	docText,
	dropPlain,
	exportedValue,
	type ExportedDoc,
	type Stuck
} from '@arbitrary-ui/viewer/export/page';
import ExportedPage from './ExportedPage.svelte';
import './export.css';
import '@arbitrary-ui/shipped/install';

/** Says why the page can't show the document, over the plain copy of it (page.ts's guard). */
const stuck = (why: Stuck) =>
	(globalThis as unknown as { auStuck(why: Stuck): void }).auStuck(why);

/** Reads the document the page carries; says so where the file is damaged, and gives nothing. */
async function carriedDoc() {
	try {
		const text = await docText(document.getElementById(DOC_ID)!);
		return { text, doc: parseJson(text) as ExportedDoc };
	} catch (e) {
		console.error(e);
		stuck('damaged');
		return undefined;
	}
}

inBackground(
	carriedDoc().then((carried) => {
		if (!carried) return;
		const { text, doc } = carried;
		const {
			value,
			path,
			part,
			nonFinite,
			fileName,
			log,
			markdown,
			warnings,
			token,
			duplicates,
			unlinked,
			...settings
		} = doc;
		const target = asExported(document);
		try {
			mount(ExportedPage, {
				target,
				props: {
					value: exportedValue({
						value,
						nonFinite,
						markdown
					}),
					path,
					part,
					warnings,
					token,
					duplicates,
					unlinked,
					settings,
					printedName: fileName,
					title: settings.title,
					// The files beside the document it carries, read as its folder would give them.
					read: carriedFile(document),
					paths: () => carriedPaths(document),
					log,
					// For whoever wrote the aui files, who was told with the export.
					maskWarning: () => undefined,
					// The schema check parses the page's own JSON for the value, a far cheaper copy than the
					// value; not where non-finite numbers were put back after parsing.
					source:
						nonFinite?.length || markdown ? undefined : { text, key: 'value' }
				}
			});
			dropPlain(document);
		} catch (e) {
			console.error(e);
			target.replaceChildren();
			stuck('failed');
		}
	})
);
