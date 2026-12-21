import type { Plugin } from '@arbitrary-ui/core/plugins';
import type { Formatted } from '@arbitrary-ui/core/infer/values';
import { messages } from './i18n/index';
import {
	isPdf,
	isPdfDocument,
	PDF_EXTENSIONS,
	PDF_READS,
	pdfDocument,
	pdfPath
} from './infer/pdf';

/** Describes `kind: 'pdf'`: an opened PDF in the opened folder, to show; `text` is its path. */
export type PdfFormatted = Formatted & {
	kind: 'pdf';
	data: { src: string; size: number };
};

/** Holds pdf's core half: what a host without the viewer needs. */
export const pdfCore = {
	name: 'pdf',
	messages,
	values: [
		{
			kind: 'pdf',
			// Only an opened PDF's own document: a `.pdf` path elsewhere in data stays text, as a record of
			// invoices would otherwise read and frame every one.
			string: (s, c): PdfFormatted | undefined => {
				if (c.words.join() !== 'pdf' || !isPdfDocument(c.parent)) return;
				const src = pdfPath(s);
				return src && c.parent.pdf === s
					? {
							kind: 'pdf',
							text: src,
							title: src,
							data: { src, size: c.parent.fileSize }
						}
					: undefined;
			}
		}
	],
	files: [
		{
			extensions: PDF_EXTENSIONS,
			mime: 'application/pdf',
			sniff: isPdf,
			reads: PDF_READS,
			document: pdfDocument
		}
	]
} satisfies Plugin;
