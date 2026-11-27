import { withOptions, type Plugin } from '@arbitrary-ui/core/plugins';
import { sheetTables, workbookDocument } from './infer/document';
import { optionsFromFormats } from './infer/format-options';
import { readWorkbook } from './infer/workbook';

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const XL_FOLDER = [0x78, 0x6c, 0x2f]; // "xl/", where a workbook's parts sit in the ZIP

/** Tells whether a file's first bytes are a ZIP holding a workbook's parts. */
export function isWorkbook(head: Uint8Array): boolean {
	if (!ZIP.every((b, i) => head[i] === b)) return false;
	for (let i = 0; i + XL_FOLDER.length <= head.length; i++)
		if (XL_FOLDER.every((b, j) => head[i + j] === b)) return true;
	return false;
}

/** Holds spreadsheets' core half: what a host without the viewer needs, which is their file type. */
export const spreadsheetsCore = {
	name: 'spreadsheets',
	files: [
		{
			extensions: ['.xlsx'],
			mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
			sniff: isWorkbook,
			// The workbook's number formats come along as options, under the reader's own.
			document: async (_name, bytes) => {
				const tables = sheetTables(await readWorkbook(bytes));
				return withOptions(
					workbookDocument(tables),
					optionsFromFormats(tables)
				);
			}
		}
	]
} satisfies Plugin;
