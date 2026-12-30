import Papa from '../../vendor/papaparse/papaparse';
import type { Path } from '../aui';
import { NUMBER } from '../guards';
import { memoLong } from '../memo';
import { isDateText } from '../values/date-text';
import { mayBeMoney, writtenAmount } from '../values/numerals';
import { numericDates } from '../values/numeric-dates';
import {
	delimitedLayout,
	delimiterOf,
	fitsUnder,
	isCodedNote,
	numberTitles,
	preambleIn,
	tableText,
	type LaidRow
} from './csv';

/** Holds one table of a CSV that writes several, or one under a title line (blocksOf). */
export interface Block {
	/** Names the table: its title, else `table 1`, `table 2`…; a title written again is numbered. */
	key: string;
	/** Holds the title line's text, when one is written right above the header. */
	title?: string;
	/** Says where the title line is, without its line break. */
	titleRange?: { start: number; end: number };
	/** Says where the table's text starts (its header line) and ends (its last row), in the file's text. */
	start: number;
	end: number;
	/** Holds the lines of one cell each written before the first table (`TERMS AND CONDITIONS`, a URL): notes, on the first block only. */
	lead?: { text: string; start: number; end: number }[];
}

/** Matches a run of blank lines and the line break before it. */
const BLANK_RUN = /(?:\r\n|\n|\r(?!\n))(?:[ \t]*(?:\r\n|\n|\r(?!\n)))+/g;

/** Holds a piece of the text between blank lines: where it starts and ends, and its first two lines' cells. */
interface Chunk {
	start: number;
	end: number;
	lines: { cells: string[]; start: number; end: number }[];
}

/**
 * Finds the tables of a CSV that writes several one after another, or one under a title, as Fitbit,
 * Vanguard and Google Analytics export them, and Schwab titles its transactions:
 *
 * - After blank lines, a header of another width starts a table. So does one under a title line.
 *   Rows after blank lines that aren't a header (data, notes, the same header again) go on the
 *   table before.
 * - A title is a line of one filled cell, words, right above a header.
 * - A header is a line of two cells or more, every one filled, none a number. After the first table, one with no
 *   title also has a line under it, and no cell that is plainly a value (isData).
 *
 * Undefined for a file of one table with no title, and for one with details before its table: those
 * preambleOf reads, and lines of two cells over a wider table, a bank's account above its
 * transactions. Then the text reads as before. Blank lines inside a quoted field split nothing.
 */
export const blocksOf = memoLong((text: string): Block[] | undefined => {
	const lead = tableText(text);
	const { input, skipped } = lead;
	const delimiter = lead.sep ?? delimiterOf(input);
	const chunks = chunksOf(input, delimiter);
	const first = chunks[0];
	if (!first || (chunks.length < 2 && !titleOf(first))) return undefined;
	if (preambleIn(lead)) return undefined;
	const blocks: Omit<Block, 'key'>[] = [];
	/** Holds the lines of one cell each before the first table: terms, a link. */
	const before: NonNullable<Block['lead']> = [];
	let width = 0;
	const widths: number[] = [];
	for (const chunk of chunks) {
		const title = titleOf(chunk);
		const head = chunk.lines[title ? 1 : 0];
		const starts =
			!!head
			&& isHeader(head.cells)
			// Under a title it is one whatever it holds.
			&& (!blocks.length || !!title || !isData(chunk, head.cells))
			// A legend's first line (`..,not available`) is no header: it goes on the table before, its notes.
			&& !isCodedNote(head.cells)
			// Nor is a line over lines that don't fit under it (BLS's `Series Title: …, …` over its `Area:`).
			&& rowsFit(input, chunk, head, delimiter)
			&& (!blocks.length || !!title || head.cells.length !== width);
		if (!starts) {
			if (blocks.length) {
				blocks[blocks.length - 1].end = chunk.end + skipped;
				continue;
			}
			// Before any table: lines of one cell, most of them, are its notes (Bank of Canada's terms, BLS's
			// series, where commas in a value went unquoted); else no table.
			const lines = firstLines(
				input,
				chunk.start,
				chunk.end,
				delimiter,
				MOST_LEAD
			);
			const filled = lines.map((l) => l.cells.filter((c) => c.trim()).length);
			if (
				lines.length >= MOST_LEAD
				|| filled.filter((n) => n === 1).length * 2 < lines.length
			)
				return undefined;
			for (const l of lines)
				before.push({
					text: lineText(l.cells, delimiter),
					start: l.start + skipped,
					end: l.end + skipped
				});
			continue;
		}
		width = head.cells.length;
		widths.push(width);
		blocks.push({
			...(title && {
				title: title.cells.find((c) => c.trim())!.trim(),
				titleRange: { start: title.start + skipped, end: title.end + skipped }
			}),
			start: head.start + skipped,
			end: chunk.end + skipped
		});
	}
	if (!blocks.length) return undefined;
	if (blocks.length < 2 && !blocks[0].title && !before.length) return undefined;
	// Lines of a name and a value over a wider table are its details, as a bank writes its account: no table.
	if (widths[0] === 2 && !blocks[0].title && widths[1] > 2) return undefined;
	const keys = numberTitles(blocks.map((b, i) => b.title ?? `table ${i + 1}`));
	return blocks.map((b, i) => ({
		...b,
		key: keys[i],
		...(i === 0 && before.length && { lead: before })
	}));
});

/** Sets how many lines of one cell each may come before the first table as its notes. */
const MOST_LEAD = 10;

/** Gives a line's text from its first filled cell to its last, the delimiters between kept. */
function lineText(cells: string[], delimiter: string): string {
	const first = cells.findIndex((c) => c.trim());
	const last = cells.findLastIndex((c) => c.trim());
	return cells
		.slice(first, last + 1)
		.join(delimiter)
		.trim();
}

/**
 * Tells whether the lines under a header fit under it (fitsUnder), most of them: lines of one cell under
 * a header of two are a block of text, not a table. Reads a chunk's first lines only.
 */
function rowsFit(
	input: string,
	chunk: Chunk,
	head: Chunk['lines'][number],
	delimiter: string
): boolean {
	const rows = firstLines(input, head.start, chunk.end, delimiter, MOST_LEAD)
		.slice(1)
		.map((l) => l.cells)
		.filter((cells) => cells.some((c) => c.trim()));
	if (!rows.length) return true;
	const fit = rows.filter((cells) =>
		fitsUnder(cells, head.cells.length)
	).length;
	return fit * 2 >= rows.length;
}

/**
 * Splits the text at its blank lines, outside quotes: an even count of quotes before a blank line
 * puts it outside every field. Each piece with its first two lines read. A text with no blank line
 * and no title on its first line isn't read further: most files.
 */
function chunksOf(input: string, delimiter: string): Chunk[] {
	const chunks: Chunk[] = [];
	let from = 0;
	let quotes = 0;
	let counted = 0;
	const add = (end: number) => {
		const text = input.slice(from, end);
		if (text.trim())
			chunks.push({
				start: from,
				end,
				lines: firstLines(input, from, end, delimiter)
			});
	};
	const one = firstLines(input, 0, input.length, delimiter);
	const titled = titleOf({ start: 0, end: input.length, lines: one });
	BLANK_RUN.lastIndex = 0;
	for (let m = BLANK_RUN.exec(input); m; m = BLANK_RUN.exec(input)) {
		let q = input.indexOf('"', counted);
		while (q >= 0 && q < m.index) {
			quotes++;
			q = input.indexOf('"', q + 1);
		}
		counted = m.index;
		if (quotes % 2) continue;
		add(m.index);
		from = m.index + m[0].length;
	}
	if (!chunks.length && !titled) return [];
	add(input.length);
	return chunks;
}

/** Reads the first `most` lines of `input` from `start` to `end`: each line's cells and place. */
function firstLines(
	input: string,
	start: number,
	end: number,
	delimiter: string,
	most = 2
) {
	const lines: Chunk['lines'] = [];
	let at = start;
	while (lines.length < most && at < end) {
		let eol = input.indexOf('\n', at);
		if (eol < 0 || eol > end) eol = end;
		const lineEnd = input[eol - 1] === '\r' ? eol - 1 : eol;
		const cells =
			Papa.parse<string[]>(input.slice(at, lineEnd), {
				delimiter,
				newline: '\n'
			}).data[0] ?? [];
		lines.push({ cells, start: at, end: lineEnd });
		at = eol + 1;
	}
	return lines;
}

/** Finds a chunk's title line: one filled cell of words, over a line of two cells or more. */
function titleOf(chunk: Chunk): Chunk['lines'][number] | undefined {
	const [line, next] = chunk.lines;
	if (!line || !next || next.cells.length < 2) return undefined;
	const filled = line.cells.map((c) => c.trim()).filter(Boolean);
	return filled.length === 1
		&& !NUMBER.test(filled[0])
		&& /\p{L}/u.test(filled[0])
		? line
		: undefined;
}

/** Tells whether a line reads as a header: two cells or more, each filled, none a number. */
const isHeader = (cells: string[]) =>
	cells.length >= 2 && cells.every((c) => !!c.trim() && !NUMBER.test(c.trim()));

/**
 * Tells whether a line after blank lines is a row of the table before, its last cells left off, though it could be a
 * header by isHeader: nothing is under it, or a cell holds what names no column. Taken for a header, an address in it
 * would be a column's name, which no mask covers.
 */
const isData = (chunk: Chunk, cells: string[]) => {
	if (chunk.lines.length < 2) return true;
	const texts = cells.map((c) => c.trim());
	const dates = texts.filter((c) => isDateText(c) || numericDates([c]));
	// Two dates or more are columns of a table by date.
	return (
		dates.length === 1
		|| texts.some((c) => !dates.includes(c) && NAMES_NO_COLUMN.test(c))
		|| texts.some(
			(c) => mayBeMoney(c) && !!writtenAmount(c, undefined, () => false)
		)
	);
};

/** Matches an email address, a link, and a number with separators in it (`2,566`): NUMBER has the plain ones. */
const NAMES_NO_COLUMN =
	/^(?:[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/\S+|[-+]?\d[\d.,'\s]*)$/i;

/**
 * Tells whether a CSV of blocks reads as one table under its title (`{ title, rows }`): one block,
 * nothing before it. Else as `{ notes?, tables }`.
 */
export const readsAsOne = (blocks: Block[]) =>
	blocks.length === 1 && !blocks[0].lead;

/** Finds where a path leads in a CSV of blocks: a title or a note line, or a block and the path inside its text. */
export function blockPath(
	text: string,
	blocks: Block[],
	path: Path
):
	| { title: { start: number; end: number } }
	| { block: Block; inner: Path }
	| undefined {
	const single = readsAsOne(blocks);
	// A note before the first table: its line.
	const note =
		blocks[0].lead && path[0] === 'notes'
			? blocks[0].lead[Number(path[1])]
			: undefined;
	if (note) return { title: note };
	const block = single
		? blocks[0]
		: blocks.find((b) => path[0] === 'tables' && b.key === path[1]);
	if (!block) return undefined;
	const rest = single ? path : path.slice(2);
	if (single ? rest[0] === 'title' : !rest.length)
		return block.titleRange && { title: block.titleRange };
	if (readsAsRecord(text, block)) return { block, inner: rest };
	return rest[0] === 'rows' ? { block, inner: rest.slice(1) } : undefined;
}

/** Gives the path in the whole file of a path inside a block's text (blockPath the other way). */
export function outerPath(
	text: string,
	blocks: Block[],
	block: Block,
	inner: Path
): Path {
	const under = readsAsOne(blocks) ? [] : ['tables', block.key];
	if (readsAsRecord(text, block) || !inner.length) return [...under, ...inner];
	return [...under, 'rows', ...inner];
}

/** Finds the block an offset is in, its title line counting as its own. */
export const blockAt = (blocks: Block[], offset: number) =>
	blocks.find(
		(b) => offset >= (b.titleRange?.start ?? b.start) && offset <= b.end
	);

/** Remembers which blocks read as a record: asked for every cell masked in one. */
const records = new WeakMap<Block, boolean>();

/** Tells whether a block's text reads as a record (its rows under `rows`, beside totals or notes). */
function readsAsRecord(text: string, block: Block): boolean {
	let record = records.get(block);
	if (record === undefined) {
		const { table } = delimitedLayout(text.slice(block.start, block.end), {
			rows: 1
		});
		records.set(block, (record = table !== undefined));
	}
	return record;
}

/** Moves a row laid out in a block's text to its place in the file's text. */
export const shiftedRow = (row: LaidRow, by: number): LaidRow => ({
	start: row.start + by,
	end: row.end + by,
	fields: row.fields.map((f) => ({ start: f.start + by, end: f.end + by }))
});
