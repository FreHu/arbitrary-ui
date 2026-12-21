import { localPath } from '@arbitrary-ui/core/infer/guards';

/** Lists the files the plugin opens. */
export const PDF_EXTENSIONS = ['.pdf'];

/**
 * Sets how much of a PDF is read to open it: its header. The frame reads the whole file again by
 * itself, and a scan can be hundreds of megabytes.
 */
export const PDF_READS = { head: 1024, tail: 0 };

/** Matches the header a PDF starts with, which the specification lets stand anywhere in its first 1024 bytes. */
const HEADER = /%PDF-(\d\.\d)/;

const latin1 = (bytes: Uint8Array) =>
	String.fromCharCode(...bytes.subarray(0, 1024));

/** Decides whether bytes are a PDF's: `%PDF-` in the first 1024. */
export const isPdf = (head: Uint8Array) => HEADER.test(latin1(head));

/** Returns a path in the opened folder to a PDF file. */
export function pdfPath(s: string): string | undefined {
	const p = localPath(s);
	return p?.toLowerCase().endsWith('.pdf') ? p : undefined;
}

/**
 * Builds an opened PDF's document: the file itself, which the viewer frames, its version as its
 * header states it, and its size. Its pages and title need its cross-reference table, which this
 * doesn't read.
 */
export function pdfDocument(
	name: string,
	head: Uint8Array,
	end?: { tail: Uint8Array; size: number }
): Record<string, unknown> {
	const version = HEADER.exec(latin1(head))?.[1];
	return {
		pdf: name,
		format: 'PDF',
		...(version && { version }),
		fileSize: end?.size ?? head.length
	};
}

/** Decides whether an object is an opened PDF's own document, which names its file under `pdf`. */
export const isPdfDocument = (
	v: unknown
): v is { pdf: string; fileSize: number } =>
	typeof v === 'object'
	&& v !== null
	&& (v as Record<string, unknown>).format === 'PDF'
	&& typeof (v as Record<string, unknown>).fileSize === 'number'
	&& typeof (v as Record<string, unknown>).pdf === 'string';
