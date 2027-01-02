import {
	leavingOut,
	withOptions,
	type FileType,
	type Plugin
} from '@arbitrary-ui/core/plugins';
import { sheetTables, workbookDocument } from './infer/document';
import { optionsFromFormats } from './infer/format-options';
import { readWorkbook } from './infer/workbook';

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
// "xl/", where a workbook's parts sit in the ZIP.
const XL_FOLDER = ascii('xl/');
// A binary workbook (`.xlsb`) keeps its parts in xl/ too, as `.bin` parts the reader can't take.
const BINARY_WORKBOOK = ascii('xl/workbook.bin');

/** Finds whether `part` sits anywhere in `head`. */
function holds(head: Uint8Array, part: number[]): boolean {
	for (let i = 0; i + part.length <= head.length; i++)
		if (part.every((b, j) => head[i + j] === b)) return true;
	return false;
}

/** Tells whether a file's first bytes are a ZIP holding an XML workbook's parts, not a binary one's. */
export function isWorkbook(head: Uint8Array): boolean {
	if (!ZIP.every((b, i) => head[i] === b)) return false;
	return holds(head, XL_FOLDER) && !holds(head, BINARY_WORKBOOK);
}

/** Holds how both kinds of workbook are read: one without macros, and one with. */
const workbook = {
	sniff: isWorkbook,
	// A markdown file shows one in place, each sheet a table, as opened alone.
	embeds: true,
	// Read whole on the page's thread, at about 0.2 s a MB on a fast laptop (measured on 4.5 MB and 9 MB
	// of rows): 3 MB keeps the freeze near what EMBED_MAX_BYTES allows text.
	embedMaxBytes: 3_000_000,
	// The workbook's number formats come along as options, under the reader's own.
	document: async (_name, bytes) => {
		const { sheets, leftOut } = await readWorkbook(bytes);
		const tables = sheetTables(sheets);
		return leavingOut(
			withOptions(workbookDocument(tables), optionsFromFormats(tables)),
			leftOut
		);
	}
} satisfies Omit<FileType, 'extensions' | 'mime'>;

/** Holds spreadsheets' core half: what a host without the viewer needs, which is their file type. */
export const spreadsheetsCore = {
	name: 'spreadsheets',
	files: [
		{
			...workbook,
			extensions: ['.xlsx'],
			mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
		},
		{
			...workbook,
			extensions: ['.xlsm'],
			mime: 'application/vnd.ms-excel.sheet.macroEnabled.12'
		}
	]
} satisfies Plugin;
