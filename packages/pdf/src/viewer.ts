import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { lazy } from '@arbitrary-ui/viewer/render/lazy';
import { pdfCore } from './core';
import { isPdfDocument } from './infer/pdf';

/** Frames a PDF, loaded when a document first shows one. */
const PdfValue = lazy(() => import('./render/PdfValue.svelte'));

/**
 * Shows PDF files in the browser's own PDF viewer: the document names the file, which shows across
 * the pane above its version and size, with a link that opens it in a new tab.
 */
export const pdf: ViewerPlugin = {
	...pdfCore,
	components: { pdf: PdfValue },
	objectLayout:
		() =>
		({ value, path }) =>
			path.length === 0 && isPdfDocument(value)
				? { wholeRow: new Set(['pdf']) }
				: {}
};
