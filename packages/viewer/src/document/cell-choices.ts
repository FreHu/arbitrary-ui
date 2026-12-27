// The options that change how a CSV's or a markdown table's cells are read, set from the view: whether
// the first line is the header, and what splits a cell into a list. A host reads the text by them too
// (readingOptions), saved or not, so the table answers the click at once.
import { headerReadings } from '@arbitrary-ui/core/infer/formats/csv';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { withAuiEdits } from '@arbitrary-ui/core/infer/aui-edit';
import type { DocumentRead } from './read';
import {
	choiceEdits,
	optionsBefore,
	type ChoiceBase,
	type ViewChoices
} from './view-choices.svelte';

/** Holds what the reader can choose of how a document's cells are read, for the strips above it and its tables' menus. */
export interface CellChoices {
	/** Says how a CSV's first line is read, and reads it the other way; unset where the document has no one table. */
	header?: {
		/** Holds the path of the table the line belongs to. */
		at: Path;
		/** Says the line is read as the first item, the columns numbered. */
		asData: boolean;
		/** Says an option states it, the file's or the reader's: not a guess to point out. */
		stated: boolean;
		toggle: () => void;
	};
	/** Tells whether the cells of the table at a path are split by the `separator` option: written as text in this document. */
	splits: (at: Path) => boolean;
}

/** Lists the options cellReading reads a text by. */
const READING = new Set([
	'header',
	'separator',
	'format',
	'sourceLocale',
	'sourceDecimalSeparator'
]);

/** Gives the options a host reads the document's text by: the files', under what the reader chose of them. */
export function readingOptions(
	base: ChoiceBase,
	choices: ViewChoices
): AuiOptions {
	const made = choices.list.filter((c) => READING.has(c.option));
	return made.length
		? withAuiEdits(base.auiOptions, choiceEdits(made, base))
		: base.auiOptions;
}

/** Finds the one table of a CSV document whose first line may be its header: the document, or its rows between details and totals. */
function headedTable(read: DocumentRead): Path | undefined {
	if (read.csvProblems?.asCells) return undefined;
	if (Array.isArray(read.value)) return [];
	return read.tables?.length === 1 ? read.tables[0].rows : undefined;
}

/** Tells whether the block a path in a markdown document leads to is a table written in its text. */
function isTextTable(doc: MarkdownDoc, at: Path): boolean {
	const block =
		at[0] === 'blocks' && typeof at[1] === 'number'
			? doc.blocks[at[1]]
			: undefined;
	return block?.kind === 'table' || (block?.kind === 'data' && !!block.table);
}

/**
 * Gives what the reader can choose of how the cells of the document `read` are read, over the options
 * `base`; undefined for a document whose text holds no such table (JSON, a workbook). For a host that
 * reads the text by readingOptions: elsewhere a choice would do nothing until it is saved.
 */
export function cellChoices(
	read: DocumentRead,
	base: ChoiceBase,
	choices: ViewChoices
): CellChoices | undefined {
	const { value, readFrom: text } = read;
	if (text === undefined || read.fromBytes) return undefined;
	if (value instanceof MarkdownDoc)
		return { splits: (at) => isTextTable(value, at) };
	if (read.format !== 'csv') return undefined;
	const at = headedTable(read);
	return {
		splits: () => true,
		header: at && {
			at,
			asData: !!read.csvProblems?.noHeader,
			stated: readingOptions(base, choices).$?.header !== undefined,
			toggle: () => setHeader(text, !!read.csvProblems?.noHeader, base, choices)
		}
	};
}

/**
 * Reads the first line as the header (`header`), or as the first item: no option where the text reads
 * so by itself or the file says so. What the reader chose of a column goes with it to its new name.
 */
function setHeader(
	text: string,
	header: boolean,
	base: ChoiceBase,
	choices: ViewChoices
) {
	const { named, numbered, guess } = headerReadings(text);
	let value: boolean | null | undefined = header;
	if (optionsBefore(base, [])?.header === header) value = undefined;
	else if (guess === header) value = null;
	const [from, to] = header ? [numbered, named] : [named, numbered];
	choices.renameColumns(from.map((name, i) => [name, to[i]] as const));
	choices.set([], 'header', value, { exact: true });
}
