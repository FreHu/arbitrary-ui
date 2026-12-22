// Renders an exported page: reads the document the page carries and shows it.
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import ValueViewer from '@arbitrary-ui/viewer/ValueViewer.svelte';
import { mount } from 'svelte';
import {
	asExported,
	carriedFile,
	DOC_ID,
	docText,
	exportedValue,
	type ExportedDoc
} from '@arbitrary-ui/viewer/export/page';
import './export.css';
import '@arbitrary-ui/shipped/install';

inBackground(
	docText(document.getElementById(DOC_ID)!).then((text) => {
		const { value, path, nonFinite, fileName, log, markdown, ...settings } =
			parseJson(text) as ExportedDoc;
		mount(ValueViewer, {
			target: asExported(document),
			props: {
				value: exportedValue({
					value,
					nonFinite,
					markdown
				}),
				path,
				settings,
				printedName: fileName,
				// The files beside the document it carries, read as its folder would give them.
				localFile: carriedFile(document),
				log,
				// The schema check parses the page's own JSON for the value, a far cheaper copy than the
				// value; not where non-finite numbers were put back after parsing.
				source:
					nonFinite?.length || markdown ? undefined : { text, key: 'value' }
			}
		});
	})
);
