import Papa, { type QuotedRow } from '../../vendor/papaparse/papaparse';
import { isDateText } from '../values/date-text';
import { readerKindOf } from '../file-names';
import { BOOLEAN, NUMBER } from '../guards';
import { stringify } from '../json';
import {
	EACH,
	pathPattern,
	type FieldOptions,
	type AuiOptions,
	type Path
} from '../aui';
import { humanizeKey, mayNameDay, namesWrittenAsIs } from '../keys';
import { numericDates } from '../values/numeric-dates';
import { isFilled, MISSING_WORDS } from '../missing-words';
import {
	localNumbers,
	separatorsIn,
	type Separators
} from '../values/numerals';
import { recordOf } from '../record';
import { rememberHeader } from '../header-columns';
import {
	namesSomething,
	statesWriting,
	writingOf,
	type SourceOptions,
	type UnreadByName,
	type UnreadColumn
} from '../source-strings';
import {
	readSourceColumn,
	sourceReader,
	type SourceReader,
	type SourceWriting,
	type UnreadCells
} from '../values/source-locale';
import { otherSeparators, type OtherSeparator } from './csv-separator';
import {
	keepsSpellings,
	losesDigits,
	rememberSources,
	rememberSpelling,
	rememberWritten
} from '../values/written-digits';

/**
 * Holds CSV and TSV as rows of objects keyed by the header. Every cell arrives as text, so each column
 * converts as a whole and only when all its values agree: numbers that are plainly numbers (not
 * `007`, a ZIP code, a 20-digit ID, versions or codes like `7412.20`), `true`/`false`, dates
 * written as digits (`15.03.2024`) as ISO ones. ISO dates and JSON in a cell stay text: the
 * renderer reads those already. An empty cell is a missing value: no field, not a written `null`.
 */
export interface Delimited extends TypedRows {
	delimiter: string;
	/** Holds what in the text a reader should be told about; none, no field. */
	problems?: CsvProblems;
	/** Holds the details written before the table (preambleOf), by name; none, no field. */
	details?: Record<string, unknown>;
	/** Names the field the rows go under beside the details or the notes (recordKeys); neither, no field. */
	table?: string;
	/**
	 * Holds the notes written after the table (notesAtEnd), each as written: a text a line; where a line
	 * gives a code and its meaning, its cells under their column letters (`{ A: "F", B: "Fewer than 25 firms" }`),
	 * as a grid shows them. None, no field.
	 */
	notes?: string[] | Record<string, string>[];
	/** Names the field the notes go under (recordKeys); no notes, no field. */
	notesKey?: string;
	/** Holds the totals rows after the items (totalsAtEnd), read as the rows are; none, no field. */
	totals?: Record<string, unknown>[];
	/** Names the field the totals go under (recordKeys); no totals, no field. */
	totalsKey?: string;
	/** Holds the summary row before the items (summaryAtStart), read as the rows are; none, no field. */
	summary?: Record<string, unknown>;
	/** Names the field the summary goes under (recordKeys); no summary, no field. */
	summaryKey?: string;
	/** Holds what the row under the header says of each column (secondRowLabels), by name; none, no field. */
	descriptions?: Record<string, string>;
}

/** Holds what in a CSV's text is out of place, each by the rows it touches; a kind with none, no field. */
export interface CsvProblems {
	/** Lists the rows read as written past a stray quote (strayQuote). */
	strayQuotes?: QuoteLine[];
	/** Names the row whose quote is never closed, its last cell holding the rest of the text. */
	unclosedQuote?: QuoteLine;
	/**
	 * Lists the rows with more fields than the header: the values past its last column show in columns
	 * named by their place (widenedHead), and the ones before may sit in the wrong columns (an unquoted
	 * `Smith, John`). Rows with fewer
	 * fields aren't listed: exporters leave off empty fields at a row's end.
	 */
	longRows?: LongRow[];
	/**
	 * Names, for each other separator than the header's that rows are written with (otherSeparators), the
	 * first of them, its line and how many there are. They stay as read, their values together in the
	 * first column, and are in none of the lists above.
	 */
	otherSeparators?: (OtherSeparator & QuoteLine)[];
	/**
	 * Lists where the header is written again, as two exports joined into one file write it: each by
	 * the row after it, read into the same table. A header written at the very end names no row.
	 */
	repeatedHeaders?: QuoteLine[];
	/** Says the file is shown as its grid of cells, not as a table: it doesn't read as one (readsAsGrid). */
	asCells?: AsCells;
	/** Says the first row was read as data, not as a header (firstRowIsData): the columns are numbered. */
	noHeader?: true;
	/** Names the first row of each such table in a file of several, or of one under a title. */
	noHeaderIn?: QuoteLine[];
}

/**
 * Says why a file named as CSV is shown as its grid: how many fields its first line has, and the
 * first row that isn't as wide (its index among the grid's rows, the line it starts on, from 1), when
 * one is.
 */
export interface AsCells {
	header: number;
	row?: number;
	line?: number;
}

/** Names a row by a quote in it: the row's index among the rows, and the line the quote is on, from 1. */
export interface QuoteLine {
	row: number;
	line: number;
	/** Holds the row's path in the document, where the document isn't the rows themselves. */
	path?: Path;
}

/** Names a row with more fields than the header: its index among the rows, the line it starts on, from 1, and how many fields it has. */
export interface LongRow extends QuoteLine {
	fields: number;
}

/** Spreadsheet exports start with a byte-order mark, which would end up in the first header. */
const withoutBom = (text: string) =>
	text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

/**
 * Matches the line Excel writes first to name the delimiter (`sep=;`, `sep=,`, `sep=|`, `sep=` and a
 * tab), with its line break. The delimiter repeated after it (`sep=;;;`) still names one.
 */
const SEP_LINE = /^sep=([^\r\n])\1*[ \t]*(?:\r\n|\n|\r|$)/i;

/**
 * Returns the delimiter Excel's `sep=` line names, else the one Papa guesses from the first ten rows.
 * Guessed once for the whole text: it is then read a window at a time, too little for Papa's own
 * guess. Papa reads only those rows to guess (our change, `vendor/papaparse/`).
 */
export const delimiterOf = (text: string): string =>
	SEP_LINE.exec(withoutBom(text))?.[1]
	?? Papa.parse<string[]>(text, {
		skipEmptyLines: 'greedy',
		preview: 11,
		newline: lineEnding(text.slice(0, 64_000)).newline
	}).meta.delimiter;

/**
 * Finds the line ending to read the text with, and whether a row's last cell may end in a `\r` that
 * belongs to the line ending (`strayReturn`), which withoutCarriageReturn then takes off:
 * - `\n`, for lines ended by `\n` alone;
 * - `\r\n`;
 * - `\n` with `strayReturn`, for a text that ends some lines with `\r\n` and others with `\n` alone.
 *   Papa takes one line ending for the whole text: guessing `\r\n` there, it would read two lines
 *   ended by `\n` as one row;
 * - `\r\n` with `strayReturn`, for lines ended by `\r\r\n`, as Python's csv writer ends them on
 *   Windows when the file isn't opened with `newline=''` (PapaParse #1082).
 *
 * Lines ended by `\r` alone get no `newline`, for Papa to guess. Given one, Papa skips its own guess,
 * which costs a millisecond a megabyte: this costs a tenth of that.
 */
function lineEnding(text: string): {
	newline?: '\n' | '\r\n';
	strayReturn?: true;
} {
	const cr = text.indexOf('\r');
	if (cr < 0) return { newline: '\n' };
	if (text.indexOf('\r\n', cr) < 0) return {};
	let doubled = false;
	for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) {
		if (text.charCodeAt(i - 1) !== 13)
			return { newline: '\n', strayReturn: true };
		if (text.charCodeAt(i - 2) === 13) doubled = true;
	}
	return doubled ? { newline: '\r\n', strayReturn: true } : { newline: '\r\n' };
}

/**
 * Takes a `\r` that belongs to the line ending off the row's last cell (lineEnding's `strayReturn`):
 * a line ended by `\r\n` read with `\n`, or by `\r\r\n` read with `\r\n`. A quoted last cell
 * (`row.quoted`, markQuoted) keeps one: Papa reads past spaces and a `\r` after a closing quote, so
 * one inside is the field's own.
 */
function withoutCarriageReturn(row: QuotedRow) {
	const last = row.length - 1;
	if (
		last >= 0
		&& row[last].charCodeAt(row[last].length - 1) === 13
		&& !row.quoted?.includes(last)
	) {
		row[last] = row[last].slice(0, -1);
		// The field ends before the `\r` too, so its place stops where the cell does.
		if (row.ranges) row.ranges[row.ranges.length - 1]--;
	}
}

/** Moves a row's field places (`ranges`) by `by` characters, from its window into the whole text. */
function shifted(row: QuotedRow, by: number) {
	if (row.ranges && by)
		for (let i = 0; i < row.ranges.length; i++) row.ranges[i] += by;
}

/** Places fields split at the delimiter as written, the first starting at `start` (QuotedRow's `ranges`). */
function splitPlaces(
	parts: string[],
	start: number,
	delimiter: string
): number[] {
	const ranges: number[] = [];
	let at = start;
	for (const part of parts) {
		ranges.push(at, at + part.length);
		at += part.length + delimiter.length;
	}
	return ranges;
}

/**
 * Holds the text from where its table (or the details before it) starts: past the byte-order mark,
 * Excel's `sep=` line and the `#` lines before the header (pastComments). `skipped` says how many
 * characters of the text come before `input`; `sep` is the delimiter the `sep=` line names, none, no
 * field.
 */
export interface TableText {
	input: string;
	skipped: number;
	sep?: string;
}

/**
 * Returns the text from where its table starts (TableText). `comments: false` keeps the `#` lines:
 * in text nobody named as CSV, a `# heading` above lines with commas is no table's comment.
 */
/**
 * Cuts the table out of `text` from `from` on: up to the notes after it (notesAtEnd), with the
 * delimiter it is read by (the `sep=` line's, else guessed). `tail.at` counts from `from`.
 */
function tableInput(
	text: string,
	lead: TableText,
	from: number
): { input: string; guessed: string; tail?: TableNotes } {
	const written = text.slice(from);
	const guessed = lead.sep ?? delimiterOf(written);
	const tail = notesAtEnd(written, guessed);
	return { input: tail ? written.slice(0, tail.at) : written, guessed, tail };
}

export function tableText(text: string, comments = true): TableText {
	const whole = withoutBom(text);
	const sep = SEP_LINE.exec(whole);
	const afterSep = sep ? sep[0].length : 0;
	const at = comments ? pastComments(whole, afterSep, sep?.[1]) : afterSep;
	const input = at ? whole.slice(at) : whole;
	return {
		input,
		skipped: text.length - whole.length + at,
		...(sep ? { sep: sep[1] } : {})
	};
}

/** Sets how many lines may come before a header as comments: more, and none is skipped. */
const MOST_COMMENTS = 100;

/** Matches a line break, of any kind, from where `lastIndex` sets. */
const LINE_BREAK = /\r\n?|\n/g;

/**
 * Finds where the header starts past the `#` lines a CSV writes before it, as Google Analytics writes
 * its report's name and dates. From `at`, lines that start with `#` and blank lines are skipped, unless
 * a `#` line has as many fields as the first line that doesn't start with one: that `#` line is the
 * header, as `#` alone is a common name for a row number (`#,name,qty`). Returns `at` when no `#` line
 * comes first, or nothing but them follows, or a `#` line of another width right below that first line:
 * then the `#` lines name the lines under them. `sep` is the delimiter, when the text names one.
 */
function pastComments(text: string, at: number, sep?: string): number {
	if (text[at] !== '#') return at;
	const comments: { start: number; end: number }[] = [];
	let header: number | undefined;
	for (let pos = at; pos < text.length && comments.length <= MOST_COMMENTS;) {
		LINE_BREAK.lastIndex = pos;
		const br = LINE_BREAK.exec(text);
		const end = br ? br.index : text.length;
		if (text[pos] === '#') comments.push({ start: pos, end });
		else if (text.slice(pos, end).trim()) {
			header = pos;
			break;
		}
		pos = br ? end + br[0].length : text.length;
	}
	if (header === undefined) return at;
	const rest = text.slice(header, header + 64_000);
	const delimiter = sep ?? delimiterOf(rest);
	const fields = (line: string) =>
		Papa.parse<string[]>(line, { ...READING, delimiter, preview: 1 }).data[0]
			?.length ?? 0;
	const width = fields(rest);
	// A `#` line of another width right below: the `#` lines name the lines under them (`#Waluta`
	// over `PLN`, as mBank writes its details), no comments to skip. One as wide is a row (`#1,2`).
	LINE_BREAK.lastIndex = header;
	const below = LINE_BREAK.exec(text);
	const next = below && below.index + below[0].length;
	if (next && text[next] === '#' && fields(text.slice(next)) !== width)
		return at;
	const named = comments.find(
		(c) => fields(text.slice(c.start, c.end)) === width
	);
	return named?.start ?? header;
}

/**
 * Sets how every reading here asks Papa to read: spaces after a delimiter, then a quote, open a quoted
 * field (`1, "x,y"`), as Python's csv module reads it with `skipinitialspace`. A field that then
 * doesn't close as a quoted one does is read as written. Added by the product's patch.
 */
const READING = { quoteAfterSpaces: true } as const;

/** Tells whether a row is one Papa's `skipEmptyLines: 'greedy'` drops. */
const isBlankRow = (row: string[]) => row.every((c) => !c.trim());

/**
 * Reads the last cell of a file cut off inside a quoted field as the text it holds: Papa drops the
 * opening quote of a field never closed but leaves its quotes doubled (`{""at"":""…`). A quoted
 * field runs to the file's end once it isn't closed, so it is always the last row's last cell.
 */
function unquoteCutField(rows: string[][]) {
	const last = rows.at(-1);
	if (last?.length)
		last[last.length - 1] = last[last.length - 1].replaceAll('""', '"');
}

/**
 * Sets how much text is read at once. A quote never closed takes the rest of what is read into its field
 * before Papa says so; read a window at a time, a file of them stays linear.
 */
const WINDOW = 1024 * 1024;

/**
 * Sets the window read past a stray quote, doubled with each window read without one up to WINDOW: the
 * next stray quote swallows to its window's end before Papa says so, so a file of them costs what lies
 * between them, not a window each.
 */
const AFTER_STRAY = 256;

/** Returns where a window from `from` ends: past the first line break `size` characters on, else at the text's end. */
function windowEnd(input: string, from: number, size: number) {
	if (from + size >= input.length) return input.length;
	const lineEnd = input.indexOf('\n', from + size);
	return lineEnd < 0 ? input.length : lineEnd + 1;
}

/** Tells whether Papa found a quote out of place: a field never closed, or one closed where no field ends. */
const isQuoteError = (e: { code: string }) =>
	e.code === 'MissingQuotes' || e.code === 'InvalidQuotes';

/**
 * Finds the opening quote of the first field of a row that holds a line break, from where the parser
 * placed it (`ranges`): the quote that took the lines after it into its field.
 */
function openingQuote(input: string, cells: QuotedRow): number | undefined {
	const k = cells.findIndex((c) => c.includes('\n'));
	const start = k < 0 ? undefined : cells.ranges?.[2 * k];
	return start !== undefined && input[start] === '"' ? start : undefined;
}

/**
 * Reads a row whose quote took the lines after it into one field as written, when those lines read as
 * rows of the header's width: a stray quote. Papa then reads to the end of the text (MissingQuotes) or
 * to the next quote that ends a field (InvalidQuotes). Else undefined, and the field stays as Papa read
 * it: a file cut off inside its quotes, or a quote out of place on one line.
 *
 * `start` is where the row starts in `input`, `cells` the row as Papa read it. Returns the row's cells,
 * those from the quote on split at the delimiter as written, where the quote is and where the next line
 * starts.
 */
function strayQuote(
	input: string,
	cells: QuotedRow,
	delimiter: string,
	width: number,
	newline: string | undefined
): { cells: QuotedRow; quote: number; end: number } | undefined {
	const quote = openingQuote(input, cells);
	if (quote === undefined) return undefined;
	const lineEnd = input.indexOf('\n', quote);
	const k = cells.findIndex((c) => c.includes('\n'));
	const rest = input.slice(quote, lineEnd).replace(/\r$/, '').split(delimiter);
	const written: QuotedRow = [...cells.slice(0, k), ...rest];
	if (written.length !== width) return undefined;
	if (cells.ranges)
		written.ranges = [
			...cells.ranges.slice(0, 2 * k),
			...splitPlaces(rest, quote, delimiter)
		];
	// The next 50 lines, 64 KB at most: another stray quote among them swallows only that far.
	let sampleEnd = lineEnd + 1;
	for (let n = 0; n < 50 && sampleEnd < input.length; n++) {
		const next = input.indexOf('\n', sampleEnd);
		sampleEnd = next < 0 ? input.length : next + 1;
	}
	const sample = input.slice(
		lineEnd + 1,
		Math.min(sampleEnd, lineEnd + 1 + 64_000)
	);
	const r = Papa.parse<string[]>(sample, {
		...READING,
		delimiter,
		newline,
		skipEmptyLines: 'greedy'
	});
	// Rows up to one holding a line break: that one, and what it swallowed, may be another stray quote's.
	const odd = r.data.findIndex((row) => row.some((c) => c.includes('\n')));
	const cut = sample.length < input.length - lineEnd - 1;
	const whole = r.data.slice(0, odd >= 0 ? odd : r.data.length - (cut ? 1 : 0));
	return whole.length && whole.every((row) => row.length === width)
		? {
				cells: written,
				quote,
				end: lineEnd + 1
			}
		: undefined;
}

/** Matches a field written in quotes as CSV writes one: closed where the field ends, quotes inside doubled. */
const WELL_QUOTED = /^ *"(?:[^"]|"")*"$/;

/**
 * Reads a row on one line that Papa found a quote out of place in (`"Ultra" 65"`, which Papa reads as
 * `Ultra" 65`): that field as written, quotes and all, so no character is lost. The row's other
 * fields stay as Papa read them. Where the line split at the delimiter as written doesn't give Papa's
 * fields (a quoted field holding the delimiter), every field stays as Papa read it. `start` and `end`
 * are where the row is in `input`. Returns the cells and where the quote out of place is.
 */
function misquotedRow(
	input: string,
	start: number,
	end: number,
	cells: QuotedRow,
	delimiter: string
): { cells: QuotedRow; quote: number } {
	const line = input.slice(start, end).replace(/\r?\n$/, '');
	const parts = line.split(delimiter);
	const bad = parts.findIndex((p) => p.includes('"') && !WELL_QUOTED.test(p));
	const quote = start + Math.max(0, line.indexOf('"'));
	if (parts.length !== cells.length || bad < 0) return { cells, quote };
	const row: QuotedRow = cells.map((c, i) =>
		parts[i].includes('"') && !WELL_QUOTED.test(parts[i]) ? parts[i] : c
	);
	const quoted = cells.quoted?.filter((i) => WELL_QUOTED.test(parts[i]));
	if (quoted?.length) row.quoted = quoted;
	// The line splits into the parser's fields, so they sit where the parser placed them.
	if (cells.ranges) row.ranges = cells.ranges;
	return {
		cells: row,
		quote:
			start
			+ parts.slice(0, bad).join(delimiter).length
			+ (bad ? delimiter.length : 0)
	};
}

/**
 * Tells whether a row may hold a stray quote Papa reports nothing for: one it paired with a quote
 * ending a field further down (`5'3"`), closing a field there, the lines between in one of its cells.
 * Such a row is narrower than the header `width`, or as wide when the closing quote's line had a field
 * more after it (`3,5'3",80`). Narrower rows are common (exporters leave off empty fields at a row's
 * end), and so is a quoted field over two lines in a row as wide, so the row as wide must hold at least
 * one whole line between the quotes, in a header of three fields or more: a note whose every line
 * splits into the header's width is unlikely there. strayQuote then decides, from the lines as written.
 */
const mayHaveSwallowed = (row: string[], width: number | undefined) =>
	width !== undefined
	&& row.length > 0
	&& (row.length < width
		? row.some((c) => c.includes('\n'))
		: row.length === width && width >= 3 && row.some(holdsTwoLineBreaks));

/** Tells whether `text` holds two line breaks or more. */
function holdsTwoLineBreaks(text: string): boolean {
	const first = text.indexOf('\n');
	return first >= 0 && text.includes('\n', first + 1);
}

/** Marks a row read past a quote: a stray one (its row as written) or one never closed (the rest of the text in its field). */
export interface QuoteMark {
	kind: 'stray' | 'open';
	/** Holds where the quote is in the text read. */
	quote: number;
}

/**
 * Reads the rows of `input`, a window at a time. A window Papa reads without a quote out of place goes
 * to `visit.window` whole when given, the fast way. Otherwise its rows go to `visit.row` one by one,
 * each with where it ends in `input` (past its line break), and a quote that took lines into its field
 * is resolved: a stray quote's row as written (strayQuote), the rows after it read again from the next
 * line; a field never closed before the window's end read again with a window twice as big, as a quoted
 * line break may cross the window's end; one never closed at the text's end left as Papa read it.
 * `visit.row` returning true stops the reading; `first` sizes the first window, for a caller that
 * wants only the first rows. Returns the delimiter.
 */
export function walkRows(
	input: string,
	options: {
		delimiter?: string;
		skipEmptyLines?: 'greedy';
		markQuoted?: boolean;
	},
	visit: {
		window?: (rows: string[][]) => void;
		row: (cells: QuotedRow, end: number, mark?: QuoteMark) => boolean | void;
	},
	first = WINDOW
): string {
	let delimiter = options.delimiter;
	let width: number | undefined;
	let from = 0;
	let size = first;
	while (from < input.length) {
		const end = windowEnd(input, from, size);
		const text =
			from === 0 && end === input.length ? input : input.slice(from, end);
		const { newline, strayReturn } = lineEnding(text);
		if (visit.window) {
			const r = Papa.parse<string[]>(text, {
				...READING,
				...options,
				delimiter,
				newline
			});
			delimiter = r.meta.delimiter;
			if (strayReturn) for (const row of r.data) withoutCarriageReturn(row);
			const w = width ?? r.data.find((row) => !isBlankRow(row))?.length;
			if (
				!r.errors.some(isQuoteError)
				// A cell holds a line break only inside quotes: a window without one skips the walk.
				&& (!text.includes('"')
					|| !r.data.some((row) => mayHaveSwallowed(row, w)))
			) {
				width = w;
				visit.window(r.data);
				from = end;
				size = Math.min(size * 2, WINDOW);
				continue;
			}
		}
		let next = end;
		let further = false;
		let strayed = false;
		let stop = false;
		let rowStart = from;
		Papa.parse<QuotedRow>(text, {
			...READING,
			...options,
			delimiter,
			newline,
			// Where each field sits: openingQuote and strayQuote read them, and delimitedLayout hands them on.
			fieldPositions: true,
			step: (r, parser) => {
				delimiter = r.meta.delimiter;
				if (strayReturn) withoutCarriageReturn(r.data);
				shifted(r.data, from);
				const rowEnd = from + r.meta.cursor;
				const odd = r.errors.find(isQuoteError);
				// The header, the first row that isn't blank, sets how many fields a row has.
				const header = width === undefined && !isBlankRow(r.data);
				if (header) width = r.data.length;
				const stray =
					(odd || mayHaveSwallowed(r.data, width))
					&& width !== undefined
					&& !header
						? strayQuote(input, r.data, delimiter, width, newline)
						: undefined;
				if (stray) {
					stop = !!visit.row(stray.cells, stray.end, {
						kind: 'stray',
						quote: stray.quote
					});
					next = stray.end;
					strayed = true;
					parser.abort();
					return;
				}
				if (odd?.code === 'MissingQuotes' && end < input.length) {
					// Perhaps a quoted line break across the window's end: read on from this row, further.
					further = true;
					next = rowStart;
					parser.abort();
					return;
				}
				// A quote out of place within one line: that field as written, the row named.
				const misquoted =
					odd?.code === 'InvalidQuotes'
					&& !header
					&& !r.data.some((c) => c.includes('\n'))
						? misquotedRow(input, rowStart, rowEnd, r.data, delimiter)
						: undefined;
				let mark: QuoteMark | undefined;
				if (misquoted) mark = { kind: 'stray', quote: misquoted.quote };
				else if (odd?.code === 'MissingQuotes')
					mark = {
						kind: 'open',
						quote: openingQuote(input, r.data) ?? rowStart
					};
				stop = !!visit.row(misquoted?.cells ?? r.data, rowEnd, mark);
				if (stop) parser.abort();
				rowStart = rowEnd;
			}
		});
		if (stop) break;
		from = next;
		if (further) size *= 2;
		else if (strayed) size = AFTER_STRAY;
		else size = Math.min(size * 2, WINDOW);
	}
	return delimiter ?? ',';
}

/** Counts the lines up to a place in `text`, on from where the last count stopped. */
export function lineCounter(text: string) {
	let at = 0;
	const counter = {
		line: 1,
		count(to: number) {
			for (
				let i = text.indexOf('\n', at);
				i >= 0 && i < to;
				i = text.indexOf('\n', i + 1)
			)
				counter.line++;
			at = to;
		}
	};
	return counter;
}

/**
 * Returns the cells as written, the header apart and blank rows left out: one row each of `rows`. The
 * header written again further down is no row either: `repeatedHeaders` says where each stood.
 */
export function delimitedCells(
	text: string,
	header?: boolean
): {
	head: string[];
	body: QuotedRow[];
	delimiter: string;
	/** Says the first row is data, not a header (firstRowIsData): `head` is then blank, one per column. */
	noHeader?: true;
	/** Holds the row under the header that describes its columns (secondRowLabels): no row of `body`. */
	labels?: string[];
	/** Holds the summary row before the items (summaryAtStart): no row of `body`. */
	summary?: QuotedRow;
	/** Holds the totals rows at the table's end (totalsAtEnd): no rows of `body`. */
	totals?: QuotedRow[];
	/** Lists, for each time the header is written again, the index of the row after it. */
	repeatedHeaders: number[];
	strayQuotes: QuoteLine[];
	unclosedQuote?: QuoteLine;
	/** Holds the details written before the table, when there are some (preambleOf). */
	preamble?: Preamble;
	/** Holds the notes written after the table (notesAtEnd), where each line is in `text`. */
	notes?: TableNotes['notes'];
} {
	const lead = tableText(text);
	const preamble = preambleIn(lead);
	// The table alone, past the details and before the notes; a quote's line still counts from the
	// top of the file.
	const from = preamble ? preamble.at : lead.skipped;
	const { input, guessed, tail } = tableInput(text, lead, from);
	let rows: QuotedRow[] = [];
	const marked = new Map<string[], { kind: QuoteMark['kind']; line: number }>();
	const lines = lineCounter(text);
	const delimiter = walkRows(
		input,
		{ delimiter: guessed, markQuoted: true },
		{
			// A file read in one window, nearly every one, keeps Papa's rows uncopied.
			window: (data) => {
				if (!rows.length) rows = data;
				else for (const row of data) rows.push(row);
			},
			row: (cells, _, mark) => {
				rows.push(cells);
				if (!mark) return;
				if (mark.kind === 'open') unquoteCutField([cells]);
				lines.count(from + mark.quote);
				marked.set(cells, { kind: mark.kind, line: lines.line });
			}
		}
	);
	// Copied only to drop blank rows; most files have none, and the header comes off in place.
	const body = rows.some(isBlankRow)
		? rows.filter((r) => !isBlankRow(r))
		: rows;
	// The aui file's `header` settles it; else it is guessed. A table under details has a header: the
	// details name what comes below.
	const noHeader =
		header === false
		|| (header === undefined
			&& !preamble
			&& body.length > 1
			&& headerlessIn(input, delimiter));
	// Without a header, every column is named by its place (headerNames names a blank heading so).
	const head = noHeader
		? new Array<string>(body[0]?.length ?? 0).fill('')
		: (body.shift() ?? []);
	// Decided as delimitedLayout decides it, so both take the same row for labels.
	const labels =
		!noHeader && !preamble && labelsIn(input, delimiter)
			? body.shift()
			: undefined;
	const repeatedHeaders = noHeader ? [] : dropRepeatedHeaders(head, body);
	// Decided as delimitedLayout decides them: it asks this function (splitOf).
	const summary =
		!noHeader
		&& mayStartWithSummary(input, delimiter)
		&& summaryAtStart(body, delimiter)
			? body.shift()
			: undefined;
	const counted = mayEndInTotals(input, delimiter)
		? totalsAtEnd(body, delimiter)
		: 0;
	const totals = counted ? body.splice(-counted) : undefined;
	const found = marked.size ? markedRows(body, marked) : [];
	return {
		head,
		body,
		delimiter,
		...(noHeader ? { noHeader } : {}),
		...(labels ? { labels } : {}),
		...(totals ? { totals } : {}),
		...(summary ? { summary } : {}),
		repeatedHeaders,
		strayQuotes: found
			.filter((f) => f.kind === 'stray')
			.map(({ row, line }) => ({ row, line })),
		...unclosed(found),
		...(preamble ? { preamble } : {}),
		...(tail
			? {
					notes: tail.notes.map((n) => ({
						...n,
						start: n.start + from,
						end: n.end + from
					}))
				}
			: {})
	};
}

/** Sets how many lines of notes a CSV may write after its table: more, and none is read as notes. */
const MOST_NOTES = 100;

/** Matches a code a legend or a footnote explains: `F`, `..`, `NA`, `(a)`, `1`. */
const CODE = /^\S{1,4}$/;

/**
 * Tells whether a text says what a code means: two words at least, a letter among them (`Not
 * available`). Two tests, each reading the text once: one pattern for both backtracked over long cells.
 */
const isMeaning = (text: string) => /\s/.test(text) && /\p{L}/u.test(text);

/**
 * Tells whether a line gives a code and what it means, the rest of it empty: `F,Fewer than 25 firms`,
 * `(a),Includes persons…`, `..,not available`, as a statistics office writes its legend and its
 * footnotes.
 */
export function isCodedNote(cells: string[]): boolean {
	const filled = cells.filter((c) => c.trim()).length;
	return (
		filled === 2
		&& CODE.test(cells[0]?.trim() ?? '')
		&& isMeaning(cells[1]?.trim() ?? '')
	);
}

/** Holds the notes a CSV writes after its table (notesAtEnd), each with where its line is. */
export interface TableNotes {
	/** Says where the notes start: the text before it holds the table. */
	at: number;
	notes: {
		text: string;
		/** Holds a code and its meaning, as written, for a note of two cells (`F`, `Fewer than 25 firms`). */
		cells?: [string, string];
		start: number;
		end: number;
	}[];
}

/**
 * Finds the notes a CSV writes after its table, as a broker's export writes its disclaimers and the
 * date it was downloaded: after a blank line, lines of one filled cell each, a sentence (it holds a
 * space); or, with no blank line needed, lines of a `#` name and its value, the rest empty, as mBank
 * writes its closing balance. Above them, a line of the table, two cells filled at least. Read from
 * the end, line by line, so it costs a few lines whatever the file's size; the reading and the layout
 * both cut the text at `at`, so they agree on which lines are rows. Undefined where the text ends
 * otherwise.
 */
export function notesAtEnd(
	input: string,
	delimiter: string
): TableNotes | undefined {
	const notes: TableNotes['notes'] = [];
	let pos = input.length;
	let afterBlank = false;
	// Says every note so far is a `#` name and its value, which needs no blank line above it.
	let labelled = true;
	/** Holds where the line after the one being read starts: where the notes start, if this is the table's. */
	let following = input.length;
	for (let n = 0; pos > 0 && n < MOST_NOTES * 3; n++) {
		let end = pos;
		if (input[end - 1] === '\n') end--;
		if (input[end - 1] === '\r') end--;
		const start = input.lastIndexOf('\n', end - 1) + 1;
		const line = input.slice(start, end);
		pos = start;
		if (!line.replaceAll(delimiter, '').trim()) {
			afterBlank = true;
			following = start;
			continue;
		}
		const r = Papa.parse<string[]>(line, { delimiter, newline: '\n' });
		const cells = r.data[0] ?? [];
		const filled = cells.filter((c) => c.trim());
		// A line of empty cells, quoted or not (`"","",""`), parts as a blank line does.
		if (!filled.length) {
			afterBlank = true;
			following = start;
			continue;
		}
		// A code and what it means (isCodedNote): a legend's line, or a footnote's.
		if (!r.errors.length && isCodedNote(cells) && notes.length < MOST_NOTES) {
			notes.unshift({
				text: `${cells[0].trim()} ${cells[1].trim()}`,
				cells: [cells[0].trim(), cells[1].trim()],
				start,
				end
			});
			afterBlank = false;
			labelled = false;
			following = start;
			continue;
		}
		// A `#` name and its value, the rest empty (`;;;;;;#Saldo końcowe;3 562,60 PLN;`), as mBank
		// writes its closing balance: a note that needs no blank line, the `#` sets it apart.
		const k = cells.findIndex((c) => c.trim());
		if (
			!r.errors.length
			&& filled.length === 2
			&& /^#\s*\p{L}/u.test(cells[k].trim())
			&& cells[k + 1]?.trim()
			&& notes.length < MOST_NOTES
			&& (notes.length === 0 || labelled)
		) {
			notes.unshift({
				text: `${cells[k].trim().replace(/^#\s*/, '')} ${cells[k + 1].trim()}`,
				start,
				end
			});
			following = start;
			continue;
		}
		// A sentence alone; a word alone too where notes follow it (`Value Flags`, `None`): a heading
		// of theirs. A last line of one word is more likely an item: `Z1234`.
		const alone = cells[0]?.trim() ?? '';
		if (
			!r.errors.length
			&& filled.length === 1
			&& alone
			&& (/\s/.test(alone) || (notes.length > 0 && /\p{L}/u.test(alone)))
			&& notes.length < MOST_NOTES
		) {
			notes.unshift({ text: cells[0].trim(), start, end });
			afterBlank = false;
			labelled = false;
			following = start;
			continue;
		}
		// The table's last line: notes only where a blank line or a `#` parts them from it.
		return notes.length && (afterBlank || labelled) && filled.length >= 2
			? { at: following, notes }
			: undefined;
	}
	return undefined;
}

/** Matches what a row of totals is named by, in its first cell: "Total", "Grand total:", "Subtotal EUR". */
const TOTAL_NAME =
	/^(?:(?:grand|sub)[ -]?)?totals?(?![\p{L}\p{N}])|^(?:sum|celkem|součet|spolu|celkom|súčet|разом|всього|усього|summe|gesamt|gesamtsumme|insgesamt|totale|razem|suma)(?![\p{L}\p{N}])/iu;

/** Tells whether a row's first cell names it as a total. */
const namedTotal = (row: string[]) => TOTAL_NAME.test(row[0]?.trim() ?? '');

/** Sets how many rows at a table's end may be its totals: a subtotal, a total and a grand total. */
const MOST_TOTALS = 3;

/**
 * Tells, from the table's last line alone, whether it may be a totals row (totalsAtEnd): a number in
 * it, and a cell left empty or a total's name first. Most tables end otherwise, and then nothing else is read.
 */
function mayEndInTotals(input: string, delimiter: string): boolean {
	const end = input.trimEnd().length;
	const line = input.slice(input.lastIndexOf('\n', end - 1) + 1, end);
	const cells = Papa.parse<string[]>(line, { delimiter, newline: '\n' })
		.data[0];
	return (
		!!cells
		&& cells.some((c) => numberOf(c.trim(), delimiter) !== undefined)
		&& (cells.some((c) => !c.trim()) || namedTotal(cells))
	);
}

/**
 * Counts the totals rows a table ends with, as Google Analytics and broker exports write them: rows
 * that leave a cell empty that every item fills, or are named as a total (namedTotal), and whose number in some
 * column is the sum of the items' above it, three of them at least not 0 (`1` and `2` over a `3` in an id column
 * add up too). A total is confirmed by its sum only: a word such as `Total` proves nothing, and a row read as
 * totals that isn't one would leave the page's sums. One that fills every cell may be an item of that name, so
 * its other numbers have to be such as an average of the column's (inPlace).
 * Columns that are averages (a rate, a mean price) needn't add up. Several rows count where each of
 * them adds up the same items: a subtotal and a total.
 */
export function totalsAtEnd(body: string[][], delimiter: string): number {
	// Read with no copies: a file of millions of rows can end in a row with an empty cell.
	for (let k = Math.min(MOST_TOTALS, body.length - 3); k >= 1; k--) {
		const items = body.length - k;
		let most = 0;
		for (let r = items; r < body.length; r++)
			most = Math.max(most, filledIn(body[r]));
		let fewer = true;
		// An item as sparse as a total stops it: most tables stop at their first row.
		for (let r = 0; r < items && fewer; r++) fewer = filledIn(body[r]) > most;
		const rows = body.slice(items);
		if (!fewer && !rows.every(namedTotal)) continue;
		const all = rows.every(
			(row) =>
				addsUp(row, body, items, delimiter)
				&& (fewer || inPlace(row, body, items, delimiter))
		);
		if (all) return k;
	}
	return 0;
}

/** Counts the cells of a row that hold a value (isFilled). */
function filledIn(row: string[]): number {
	let n = 0;
	for (const c of row) if (isFilled(c)) n++;
	return n;
}

/**
 * Tells whether some number in `row` is the sum of its column's first `items` rows of `body`, three
 * of them at least not 0.
 */
function addsUp(
	row: string[],
	body: string[][],
	items: number,
	delimiter: string
): boolean {
	return row.some(
		(cell, c) =>
			numberOf(cell.trim(), delimiter) !== undefined
			&& isSum(cell, columnSum(body, 0, items, c, delimiter), delimiter)
	);
}

/**
 * Tells whether each number in `row` is its column's sum over the first `items` rows of `body`, or lies among
 * the column's numbers, as an average does.
 */
function inPlace(
	row: string[],
	body: string[][],
	items: number,
	delimiter: string
): boolean {
	return row.every((cell, c) => {
		const n = numberOf(cell.trim(), delimiter);
		if (n === undefined) return true;
		if (isSum(cell, columnSum(body, 0, items, c, delimiter), delimiter))
			return true;
		let below = false;
		let above = false;
		for (let r = 0; r < items; r++) {
			const v = numberOf((body[r][c] ?? '').trim(), delimiter);
			if (v === undefined) continue;
			below ||= v <= n;
			above ||= v >= n;
		}
		return below && above;
	});
}

/**
 * Adds up column `c` of the rows `from` to `to` of `body`, with how many of them aren't 0; undefined
 * where a filled cell isn't a number.
 */
function columnSum(
	body: string[][],
	from: number,
	to: number,
	c: number,
	delimiter: string
): { sum: number; counted: number } | undefined {
	let sum = 0;
	let counted = 0;
	for (let r = from; r < to; r++) {
		const t = body[r][c];
		if (!isFilled(t)) continue;
		const v = numberOf(t.trim(), delimiter);
		if (v === undefined) return undefined;
		sum += v;
		if (v !== 0) counted++;
	}
	return { sum, counted };
}

/**
 * Tells whether a cell's number is a column's sum, to the digits it is written with, three of the
 * column's numbers at least not 0: `1` and `2` over a `3` in an id column add up too.
 */
function isSum(
	cell: string,
	column: { sum: number; counted: number } | undefined,
	delimiter: string
): boolean {
	const total = numberOf(cell.trim(), delimiter);
	if (total === undefined || !column || column.counted < 3) return false;
	const digits = /[.,](\d+)$/.exec(cell.trim())?.[1].length ?? 0;
	return (
		Math.abs(column.sum - total) <= 0.5 * 10 ** -digits + 1e-9 * Math.abs(total)
	);
}

/**
 * Tells, from the first two rows under the header alone, whether the first may be a summary
 * (summaryAtStart): each fills a column the other leaves empty, the first a number among them.
 */
function mayStartWithSummary(input: string, delimiter: string): boolean {
	const [, first, second] = sampleRows(input, delimiter);
	if (!first || !second) return false;
	const only = (a: string[], b: string[]) =>
		a.some((c, i) => isFilled(c) && !isFilled(b[i]));
	return (
		only(first, second)
		&& only(second, first)
		&& first.some((c) => numberOf(c.trim(), delimiter) !== undefined)
	);
}

/**
 * Tells whether a table's first row sums up the rest, as Amazon's settlement reports start with the
 * settlement and its `total-amount`: it fills columns no other row fills, leaves empty a column every
 * other row fills, and one of its numbers is the sum of another column over the rows below it. The
 * sum confirms it: a first row of another shape alone is no summary.
 */
export function summaryAtStart(body: string[][], delimiter: string): boolean {
	if (body.length < 4) return false;
	const [first] = body;
	const width = Math.max(...body.slice(0, 50).map((r) => r.length));
	const own: number[] = [];
	let leaves = false;
	for (let c = 0; c < width; c++) {
		let fills = 0;
		for (let r = 1; r < body.length; r++) if (isFilled(body[r][c])) fills++;
		if (isFilled(first[c]) && fills === 0) own.push(c);
		if (!isFilled(first[c]) && fills === body.length - 1) leaves = true;
	}
	if (!own.length || !leaves) return false;
	const sums = new Map<number, ReturnType<typeof columnSum>>();
	const sumOf = (c: number) => {
		if (!sums.has(c))
			sums.set(c, columnSum(body, 1, body.length, c, delimiter));
		return sums.get(c);
	};
	return own.some((o) => {
		for (let c = 0; c < width; c++)
			if (!own.includes(c) && isSum(first[o], sumOf(c), delimiter)) return true;
		return false;
	});
}

/** Matches a currency's sign before an amount, after its minus, or after the amount. */
const CURRENCY_SIGN = /^(-?)[$€£¥]\s?|\s?[$€£¥]$/;

/** Reads a cell as a number, as a column of numbers reads it (`1,5` where commas don't separate fields, `1,225`); else undefined. */
function numberOf(written: string, delimiter: string): number | undefined {
	if (NUMBER.test(written)) return Number(written);
	// An amount written with its currency's sign: `-$4960.00`, `12,40 €`.
	const cell = written.replace(CURRENCY_SIGN, '$1');
	if (NUMBER.test(cell)) return Number(cell);
	if (delimiter !== ',' && COMMA_DECIMAL.test(cell))
		return Number(cell.replace(',', '.'));
	return localNumbers([cell], { commaDecimal: delimiter !== ',' })?.[0];
}

/**
 * Reads the notes after a table (notesAtEnd) as Delimited.notes holds them: a text a line, or, where a
 * line gives a code and its meaning, every line's cells under their column letters.
 */
function notesRead(
	notes: TableNotes['notes']
): string[] | Record<string, string>[] {
	if (!notes.some((n) => n.cells)) return notes.map((n) => n.text);
	return notes.map((n): Record<string, string> =>
		n.cells ? { A: n.cells[0], B: n.cells[1] } : { A: n.text }
	);
}

/** Gives a field name for the record a CSV reads as, `base` unless a detail already has it: `notes 2`. */
function freeKey(taken: ReadonlySet<string>, base: string): string {
	let key = base;
	for (let n = 2; taken.has(key); n++) key = `${base} ${n}`;
	return key;
}

/** Matches a whole number a header may name a column by, as a year: `2023`. */
const YEAR = /^(19|20)\d\d$|^2100$/;

/** Tells whether a cell is a number; `1,5` too where the delimiter isn't a comma. */
const isNumber = (c: string, delimiter: string) =>
	NUMBER.test(c) || (delimiter !== ',' && COMMA_DECIMAL.test(c));

/** Tells whether a column's filled cells all read as numbers, as typing it reads them: grouped digits (`1 004,40`) too. */
const areNumbers = (filled: string[], delimiter: string) =>
	filled.length > 0
	&& (filled.every((c) => isNumber(c, delimiter))
		|| !!localNumbers(filled, { commaDecimal: delimiter !== ',' }));

/**
 * Tells whether a CSV's first row is data, not a header, from `rows`: the first row and some after
 * it. Domain lists (`1,google.com`) and datasets such as UCI's iris (`5.1,3.5,1.4,0.2,Iris-setosa`)
 * come without one, and read with one they lose their first row to column names.
 *
 * The first row is data when some column holds numbers below it, and every such column holds a
 * number in the first row too: a header names a column of numbers with a word. Never in a file of
 * text alone, where nothing tells a header from data. A first row whose numbers all read as years,
 * over columns holding other numbers, stays a header (`region,2022,2023` over amounts).
 */
export function firstRowIsData(
	rows: string[][],
	delimiter: string,
	missing: ReadonlySet<string> = new Set(MISSING_WORDS)
): boolean {
	const [first, ...below] = rows;
	if (!first || !below.length) return false;
	/** Holds the columns of numbers: the first row's cell, and the filled ones below it. */
	const numeric: { head: string; filled: string[] }[] = [];
	for (let c = 0; c < first.length; c++) {
		const filled = below
			.map((r) => r[c]?.trim())
			.filter((t): t is string => !!t && !missing.has(t));
		if (areNumbers(filled, delimiter))
			numeric.push({ head: first[c].trim(), filled });
	}
	if (!numeric.length) return false;
	if (!numeric.every((n) => areNumbers([n.head, ...n.filled], delimiter)))
		return false;
	const yearsOverOthers =
		numeric.every((n) => YEAR.test(n.head))
		&& numeric.some((n) => n.filled.some((t) => !YEAR.test(t)));
	return !yearsOverOthers;
}

/** Tells whether the table in `input` starts with data, judged from its first rows (firstRowIsData). */
const headerlessIn = (input: string, delimiter: string) =>
	firstRowIsData(sampleRows(input, delimiter), delimiter);

/**
 * Tells whether the row under the header describes its columns, from `rows`: the header, that row and
 * some after it. data.census.gov writes codes as the header (`B01003_001E`) and their labels under it
 * (`Estimate!!Total`); read as data, the labels are the first item and a column of numbers reads as text.
 *
 * The row describes the columns when every cell of it holds words, none the header's own nor written
 * again below, and some column holds only numbers in the five rows or more below it. A line of dashes,
 * as SQL tools write under the header, holds no words.
 */
export function secondRowLabels(
	rows: string[][],
	delimiter: string,
	missing: ReadonlySet<string> = new Set(MISSING_WORDS)
): boolean {
	const [head, second, ...below] = rows;
	if (!head || !second || below.length < 5 || second.length !== head.length)
		return false;
	const labels = second.map((c) => c.trim());
	if (
		labels.some(
			(l, c) =>
				!/\p{L}/u.test(l)
				|| isNumber(l, delimiter)
				|| missing.has(l)
				|| l === head[c]?.trim()
				|| below.some((r) => r[c]?.trim() === l)
		)
	)
		return false;
	return head.some((_, c) => {
		const filled = below
			.map((r) => r[c]?.trim())
			.filter((t): t is string => !!t && !missing.has(t));
		return filled.length >= 5 && areNumbers(filled, delimiter);
	});
}

/** Tells whether the table in `input` writes its columns' labels under the header (secondRowLabels). */
const labelsIn = (input: string, delimiter: string) =>
	secondRowLabels(sampleRows(input, delimiter), delimiter);

/**
 * Holds the details a CSV writes before its table, as a bank statement writes its account and
 * balances: each line's name and value as written, where the line sits in the text, and the value in
 * it where one field holds it whole (`at`); and where the table's header starts.
 */
export interface Preamble {
	details: {
		name: string;
		value: string;
		start: number;
		end: number;
		at?: { start: number; end: number };
	}[];
	/** Says where the table's header starts, an offset into the text. */
	at: number;
	/** Names the table, from a `[Results]` line right above its header: its rows go under it. */
	title?: string;
}

/** Matches a detail as lab instruments write one before their table: `* Block Type = 96-Well`. */
const STARRED = /^\*\s*(.+?)\s*=\s*(.*)$/;

/** Matches a section's name in brackets, as INI files and lab instruments write it: `[Results]`. */
const SECTION = /^\[([^\]]+)\]$/;

/** Finds where the text starts past its first `* Name = value`, `[Section]` and blank lines (STARRED, SECTION). */
function pastStarred(input: string): number {
	let at = 0;
	for (let n = 0; at < input.length && n < MOST_DETAILS; n++) {
		const br = input.indexOf('\n', at);
		const end = br < 0 ? input.length : br + 1;
		const line = input.slice(at, end).trim();
		if (line && !STARRED.test(line) && !SECTION.test(line)) break;
		at = end;
	}
	return at;
}

/** Matches a unit written after a detail's value: a currency's code or sign, `kg`, `%`. */
const UNIT = /^(?:\p{L}{1,4}|[$€£¥%])$/u;

/** Sets how many detail lines a CSV may write before its table: more is a table of two columns. */
const MOST_DETAILS = 100;

/**
 * Finds the `name;value` lines a CSV writes before its table, as Fio's and DKB's bank statements do:
 * every line up to the table is two fields with a name, or blank, there are two such lines at
 * least, a blank line comes before the table's header, and that header has more than two fields.
 * Returns undefined for anything else, a plain CSV first among them.
 */
export const preambleOf = (text: string): Preamble | undefined =>
	preambleIn(tableText(text));

/** Finds the details written before a table (preambleOf) in the text from where its table starts. */
export function preambleIn({
	input,
	skipped,
	sep
}: TableText): Preamble | undefined {
	const details: Preamble['details'] = [];
	let start = 0;
	let blank = false;
	let at: number | undefined;
	// Says the last detail is a `#` name alone, whose value may be the line below (`#Waluta` over `PLN`).
	let awaits = false;
	let title: string | undefined;
	// Guessed past the `* Name = value` and `[Results]` lines, which hold none: the table's own.
	const delimiter = sep ?? delimiterOf(input.slice(pastStarred(input)));
	walkRows(
		input,
		{ delimiter },
		{
			row: (cells, end) => {
				const filled = withoutTrailingBlanks(cells);
				// A detail is a name and its value; a name alone (`Procedure Details`, a heading or a
				// flag); or a value with no name (`,Full Plate`), which continues the detail above it
				// and takes its name, numbered (headerNames), as a lab instrument's export writes them.
				// A name with one more filled cell after empty ones (`Uznania;;3 500,00 PLN`) is one too.
				const named = !!filled[0]?.trim();
				const others = filled.slice(1).filter((c) => c.trim());
				const detail =
					filled.length === 2
					|| (filled.length === 1 && named)
					|| (named && others.length === 1);
				const continues = filled.length === 2 && !named && details.length > 0;
				// A lab instrument's `* Name = value` line, read whole: its value may hold the delimiter.
				const starred = STARRED.exec(input.slice(start, end).trim());
				// A `[Results]` line names the table under it; a blank line above it still parts the two.
				const section =
					filled.length === 1 && details.length
						? SECTION.exec(filled[0].trim())
						: null;
				if (section) {
					title = section[1].trim();
					start = end;
					return;
				}
				// A section line names only the header right below it, blank lines between.
				const heading = title;
				if (filled.length) title = undefined;
				if (starred && details.length < MOST_DETAILS) {
					details.push({
						name: starred[1],
						value: starred[2],
						start: start + skipped,
						end: end + skipped
					});
					blank = false;
					awaits = false;
				} else if (
					filled.length
					&& awaits
					&& !filled[0].trim().startsWith('#')
				) {
					// The line under a `#` name alone is its value, as written.
					const last = details.at(-1)!;
					last.value = filled.map((c) => c.trim()).join(delimiter);
					last.end = end + skipped;
					awaits = false;
					blank = false;
				} else if (!filled.length) {
					blank = true;
					awaits = false;
				} else if (
					detail
					&& (named || continues)
					&& details.length < MOST_DETAILS
				) {
					const name = named ? filled[0].trim() : details.at(-1)!.name;
					const field = cells.findIndex((c, i) => i > 0 && !!c.trim());
					const place =
						field > 0
							? laidRow(start, end, cells.ranges, skipped).fields[field]
							: undefined;
					details.push({
						// `#` marks a name, as mBank writes them: no part of it.
						name: name.replace(/^#\s*/, ''),
						value: named ? (others[0] ?? '') : filled[1],
						start: start + skipped,
						end: end + skipped,
						...(place && { at: place })
					});
					awaits = name.startsWith('#') && filled.length === 1;
					blank = false;
				} else {
					// The table's header names most of its columns: a line naming two of seven is one
					// row of a header several rows deep (a statistics office's spanning cells), which
					// read as the header would turn the rest of it into items.
					const named = cells.filter((c) => c.trim()).length;
					if (
						filled.length > 2
						&& blank
						&& details.length >= 2
						&& named * 2 >= cells.length
						&& readsAsTable(input.slice(start), sep)
					) {
						at = start;
						title = heading;
						return true;
					}
					// A name, a value and its unit (`Saldo;616,69;EUR`), as ING writes its balance: a
					// detail, the unit after the value. Not first: a table of three columns starts so.
					if (
						filled.length === 3
						&& named
						&& details.length > 0
						&& details.length < MOST_DETAILS
						&& UNIT.test(filled[2].trim())
					) {
						details.push({
							name: filled[0].trim(),
							value: `${filled[1].trim()} ${filled[2].trim()}`,
							start: start + skipped,
							end: end + skipped
						});
						blank = false;
						start = end;
						return;
					}
					return true;
				}
				start = end;
			}
		},
		64_000
	);
	if (at === undefined || !readsAsTable(input.slice(at), sep)) return;
	return { details, at: at + skipped, ...(title && { title }) };
}

/** Returns a row's cells up to its last filled one: `key;value;` is two fields. */
export function withoutTrailingBlanks(cells: string[]): string[] {
	let n = cells.length;
	while (n > 0 && !cells[n - 1].trim()) n--;
	return n === cells.length ? cells : cells.slice(0, n);
}

/** Finds the rows read past a quote, by the cells walkRows gave them, with their lines. */
function markedRows(
	body: string[][],
	marked: Map<string[], { kind: QuoteMark['kind']; line: number }>
) {
	const found: (QuoteLine & { kind: QuoteMark['kind'] })[] = [];
	body.forEach((cells, row) => {
		const mark = marked.get(cells);
		if (mark) found.push({ row, ...mark });
	});
	return found;
}

/** Returns the row whose quote is never closed, as a field: none, no field. */
function unclosed(found: (QuoteLine & { kind: QuoteMark['kind'] })[]) {
	const open = found.find((f) => f.kind === 'open');
	return open ? { unclosedQuote: { row: open.row, line: open.line } } : {};
}

/**
 * Moves the problems of a table to where the table is in its document: its rows under `under`, its lines
 * after the `before` ones above its text.
 */
export function placedAt(
	problems: CsvProblems,
	under: Path,
	before = 0
): CsvProblems {
	const placed = <T extends QuoteLine>(q: T): T => ({
		...q,
		line: q.line + before,
		path: [...under, ...(q.path ?? [q.row])]
	});
	const { strayQuotes, unclosedQuote, longRows, noHeaderIn } = problems;
	const { otherSeparators: others, repeatedHeaders } = problems;
	return {
		...problems,
		...(strayQuotes && { strayQuotes: strayQuotes.map(placed) }),
		...(unclosedQuote && { unclosedQuote: placed(unclosedQuote) }),
		...(longRows && { longRows: longRows.map(placed) }),
		...(others && { otherSeparators: others.map(placed) }),
		...(repeatedHeaders && { repeatedHeaders: repeatedHeaders.map(placed) }),
		...(noHeaderIn && { noHeaderIn: noHeaderIn.map(placed) })
	};
}

/** Puts together the problems of a file's tables, each placed in the document (placedAt); undefined for none. */
export function problemsOfAll(
	tables: readonly (CsvProblems | undefined)[]
): CsvProblems | undefined {
	const all: CsvProblems = {};
	const LISTS = [
		'strayQuotes',
		'longRows',
		'otherSeparators',
		'repeatedHeaders',
		'noHeaderIn'
	] as const;
	for (const p of tables) {
		if (!p) continue;
		for (const list of LISTS)
			if (p[list])
				Object.assign(all, { [list]: [...(all[list] ?? []), ...p[list]] });
		all.unclosedQuote ??= p.unclosedQuote;
	}
	if (!all.unclosedQuote) delete all.unclosedQuote;
	return Object.keys(all).length ? all : undefined;
}

/** Holds a row read past a quote out of place: its path in the document, and the mark, its `quote` counted in the whole text. */
export interface MarkedRow {
	path: Path;
	mark: QuoteMark;
}

/** Gives the problems of rows read past a quote out of place, in a file read as several tables. */
export function quoteProblems(
	text: string,
	marked: readonly MarkedRow[]
): CsvProblems {
	const lines = lineCounter(text);
	const at = marked.map(({ path, mark }) => {
		lines.count(mark.quote);
		const row = Number(path.at(-1)) || 0;
		return { kind: mark.kind, place: { row, line: lines.line, path } };
	});
	const strayQuotes = at.filter((m) => m.kind === 'stray').map((m) => m.place);
	const open = at.find((m) => m.kind === 'open');
	return {
		...(strayQuotes.length && { strayQuotes }),
		...(open && { unclosedQuote: open.place })
	};
}

export function parseDelimited(
	text: string,
	options: ReadOptions = {}
): Delimited {
	const { head, body, delimiter, unclosedQuote, ...cells } = delimitedCells(
		text,
		options.header
	);
	const { preamble } = cells;
	const others = otherSeparators(head, body, delimiter);
	const strayQuotes = cells.strayQuotes.filter((q) => !others.rows.has(q.row));
	const longRows = longRowsOf(text, head, body, others.rows, options.header);
	const separators = others.found.flatMap((o) => {
		const at = delimitedLayout(text, { rows: o.row + 1 }, options.header).rows[
			o.row
		];
		if (!at) return [];
		const lines = lineCounter(text);
		lines.count(at.start);
		return [{ ...o, line: lines.line }];
	});
	const repeatedHeaders = linesOfRows(
		text,
		cells.repeatedHeaders,
		options.header
	);
	const problems: CsvProblems = {
		...(strayQuotes.length ? { strayQuotes } : {}),
		...(unclosedQuote ? { unclosedQuote } : {}),
		...(longRows.length ? { longRows } : {}),
		...(separators.length ? { otherSeparators: separators } : {}),
		...(repeatedHeaders.length ? { repeatedHeaders } : {}),
		...(cells.noHeader ? { noHeader: true as const } : {})
	};
	// Details before the table, a summary first, notes or totals after it make the file a record, the
	// rows under one field.
	const keys =
		(preamble || cells.notes || cells.totals || cells.summary)
		&& recordKeys(preamble);
	const table = keys && keys.table;
	// The summary and the totals read with the rows, so a column of numbers reads as one in all.
	const all =
		cells.summary || cells.totals
			? [
					...(cells.summary ? [cells.summary] : []),
					...body,
					...(cells.totals ?? [])
				]
			: body;
	const quoted = all.some((cells) => cells.quoted)
		? (r: number, c: number) => !!all[r].quoted?.includes(c)
		: undefined;
	const typed = typedRows(widenedHead(head, all), all, delimiter, {
		...options,
		quoted,
		emptyText:
			quoted && writesBothEmpties(all, head.length) ? quoted : undefined,
		at: table === undefined ? options.at : [...(options.at ?? []), table]
	});
	const summary = cells.summary && typed.rows.shift();
	const totals = cells.totals && typed.rows.splice(body.length);
	const { labels } = cells;
	return {
		...typed,
		...(keys && summary && { summary, summaryKey: keys.summary }),
		...(keys && totals && { totals, totalsKey: keys.totals }),
		...(labels && {
			descriptions: Object.fromEntries(
				labels.map((l, i) => [typed.names[i], l.trim()])
			)
		}),
		delimiter,
		...(Object.keys(problems).length
			? { problems: table ? placedAt(problems, [table]) : problems }
			: {}),
		...(keys && {
			...(preamble && { details: detailsOf(preamble, delimiter, options) }),
			table: keys.table,
			...(cells.notes && {
				notes: notesRead(cells.notes),
				notesKey: keys.notes
			})
		})
	};
}

/**
 * Tells whether an empty cell is written both as `""` and as nothing in the rows: in such a file an
 * empty text is `""` and a missing value nothing, as PostgreSQL's `COPY … CSV` and Python's
 * `QUOTE_NOTNULL` write them. A file with only one kind means nothing by it (in one written with
 * every field quoted, every empty cell is `""`). Only the cells under the header count: a field past
 * it, as a trailing comma writes one, holds no value of a column. Read from Papa's marks (QuotedRow).
 */
function writesBothEmpties(body: QuotedRow[], width: number): boolean {
	let quoted = false;
	let unquoted = false;
	for (const cells of body) {
		if (!cells.includes('')) continue;
		for (let i = 0; i < Math.min(cells.length, width); i++) {
			if (cells[i] !== '') continue;
			if (cells.quoted?.includes(i)) quoted = true;
			else unquoted = true;
			if (quoted && unquoted) return true;
		}
	}
	return false;
}

/**
 * Reads the details written before a table as one record, each value read as a column's would be:
 * `12894,79` a number, `01.07.2024` a date.
 */
function detailsOf(
	preamble: Preamble,
	delimiter: string,
	options: ReadOptions
): Record<string, unknown> {
	const { details } = preamble;
	return typedRows(
		details.map((d) => d.name),
		[details.map((d) => d.value)],
		delimiter,
		// A detail is one value under its name: no column to pack lists in. A name with no value (a
		// heading, a flag) keeps its line as an empty text, not a value missing.
		{
			...options,
			lists: undefined,
			emptyText: () => true,
			pathOf: (name) => [name]
		}
	).rows[0];
}

/** Finds the rows with more fields than the header, with the lines they start on, those of `known` left out. */
function longRowsOf(
	text: string,
	head: string[],
	body: string[][],
	known: ReadonlySet<number>,
	header?: boolean
): LongRow[] {
	const long: number[] = [];
	body.forEach((cells, row) => {
		if (cells.length > head.length && !known.has(row)) long.push(row);
	});
	return linesOfRows(text, long, header).map((r) => ({
		...r,
		fields: body[r.row].length
	}));
}

/**
 * Names each row of `rows` (indexes, in order) by the line it starts on. A row past the last, as where
 * a header written at the end stood, has none and is left out. Where each row starts is read only when
 * there are rows to name: most files have none.
 */
function linesOfRows(
	text: string,
	rows: number[],
	header?: boolean
): QuoteLine[] {
	if (!rows.length) return [];
	const ranges = rowRanges(text, header);
	const lines = lineCounter(text);
	return rows
		.filter((row) => row < ranges.length)
		.map((row) => {
			lines.count(ranges[row].start);
			return { row, line: lines.line };
		});
}

export interface TypedRows {
	rows: Record<string, unknown>[];
	/** Holds the columns' names, as the rows key them (headerNames). */
	names: string[];
	/**
	 * Holds the columns of numbers all written with the same digits after the decimal point, by name:
	 * `1004.40` and `148.00` are 2. What parsing them as numbers loses.
	 */
	decimals: Record<string, number>;
	/**
	 * Holds the columns with cells that aren't read, by name: not written as the file is stated to (`writing`), or, with
	 * nothing stated, numbers that read two ways (`1.420` and `2.305` in a file of semicolons). None, no field.
	 */
	unread?: UnreadByName;
	/** Holds how the columns the file's locale reads otherwise were written, by name. None, no field. */
	readings?: Record<string, SourceWriting>;
}

/** Says how a table's text cells are read; each unset as for a CSV nobody configured. */
export interface ReadOptions extends SourceOptions {
	/**
	 * Lists the cells that mean a missing value in a column of numbers, dates or true and false, beside
	 * an empty one (MISSING_WORDS). A column of text keeps them as written.
	 */
	missing?: readonly string[];
	/**
	 * Names the locale the file writes numbers and dates in (the aui file's `"sourceLocale"` on `$`), or gives
	 * nothing: then each column is worked out from its cells.
	 */
	sourceLocale?: string;
	/**
	 * Names the columns read as versions, beside those a header names (namesWrittenAsIs): kept as
	 * written, so `1.10` is not `1.1`. The aui file's `"format": "version"` (versionColumns).
	 */
	versions?: readonly string[];
	/**
	 * Gives, by column, what separates the items of a list packed into a cell (`gift;priority` with
	 * `;`): the cell reads as a list of its items, as text. Nothing is guessed: a column not named
	 * here keeps its cells whole. The aui file's `"separator"` (listColumns).
	 */
	lists?: Readonly<Record<string, string>>;
	/**
	 * Says whether the first line is the header: `false` reads it as data, `true` as column names;
	 * unset, it is guessed (firstRowIsData). The aui file's `"header"` on `$` (cellReading).
	 */
	header?: boolean;
}

/**
 * Gives the same text for the same reading and another for any other: what a memo of a read is kept
 * by, and what tells a host to read the text again.
 */
export const readingKey = (o: ReadOptions = {}): string =>
	stringify([
		o.missing ?? MISSING_WORDS,
		o.versions ?? [],
		o.lists ?? {},
		o.header ?? null,
		o.sourceLocale ?? null,
		o.decimalMarks ?? {}
	]);

/**
 * Says how typedRows reads cells: `emptyText`, the empty cells that hold an empty text rather than
 * nothing (writesBothEmpties); `quoted`, the cells written in quotes, which tell a text from a word
 * for no value.
 */
export interface TypingOptions extends ReadOptions {
	emptyText?: (row: number, column: number) => boolean;
	/** Tells whether a cell was written in quotes; unset where none was, or nothing says (a markdown table). */
	quoted?: (row: number, column: number) => boolean;
	/** Gives the path of a column from where the table is (`at`), a field of each row unless it says otherwise. */
	pathOf?: (name: string) => Path;
}

/**
 * Finds the columns a writer that quotes by type wrote as text, which read as written: `"60601"`,
 * a ZIP code, stays text, not the number 60,601. R's `write.csv` and pandas' `QUOTE_NONNUMERIC`
 * quote text columns whole and leave numbers bare. Such a writer shows in two ways: it quotes cells
 * that need no quotes (no delimiter, quote or line break in them), and each column is quoted always
 * or never. Empty cells and the words for no value (`missing`; R writes `NA` bare in a text column)
 * don't count. Undefined for other writers: one quoting only where needed (Excel, Google Sheets),
 * whose quoted `"1,234.50"` is an amount, or one quoting everything, which says nothing.
 *
 * Every row counts, as in typing: a column bare in one row of a million is quoted by need. It is
 * tallied cell by cell while trimmedColumns reads them: a pass of its own over a million rows cost
 * 160 ms, the rows no longer in the processor's cache.
 */
class QuotingTally {
	private static readonly QUOTED = 1;
	private static readonly BARE = 2;
	private readonly seen: number[];
	private readonly missing: ReadonlySet<string>;
	private readonly delimiter: string;
	private needless = false;
	private mixed = false;

	constructor(width: number, missing: ReadonlySet<string>, delimiter: string) {
		this.seen = new Array<number>(width).fill(0);
		this.missing = missing;
		this.delimiter = delimiter;
	}

	/** Counts a filled cell of column `c`, trimmed, quoted or not. */
	count(c: number, cell: string, quoted: boolean) {
		if (this.mixed) return;
		let s = this.seen[c];
		if (quoted) {
			// A quoted word for no value is text (R quotes the string "NA"), so it counts.
			s |= QuotingTally.QUOTED;
			this.needless ||= !(
				cell.includes(this.delimiter)
				|| cell.includes('"')
				|| cell.includes('\n')
				|| cell.includes('\r')
			);
		} else if (s & QuotingTally.QUOTED) {
			// A bare word for no value in a quoted column is no sign: R writes `NA` bare there. Asked
			// only here: a column bare so far stays so, and hashing every bare number cost 250 ms a million.
			if (this.missing.has(cell)) return;
			s |= QuotingTally.BARE;
		} else s |= QuotingTally.BARE;
		this.seen[c] = s;
		if (s === (QuotingTally.QUOTED | QuotingTally.BARE)) this.mixed = true;
	}

	/** Gives the columns read as text, once every cell is counted; undefined for a writer quoting otherwise. */
	asText(): Set<number> | undefined {
		const { seen } = this;
		if (this.mixed || !this.needless || !seen.includes(QuotingTally.BARE))
			return undefined;
		const text = new Set<number>();
		seen.forEach((s, c) => s === QuotingTally.QUOTED && text.add(c));
		return text;
	}
}

/**
 * Turns text cells under a header into rows of objects, each column typed as a whole (see Delimited):
 * a CSV's, a markdown table's. `delimiter` is what separated the cells, never a list separator.
 */
export function typedRows(
	head: string[],
	body: (string | undefined)[][],
	delimiter: string,
	{
		emptyText,
		quoted,
		missing = MISSING_WORDS,
		versions = [],
		lists = {},
		pathOf = (name) => [EACH, name],
		...source
	}: TypingOptions = {}
): TypedRows {
	const names = headerNames(head);
	const words = new Set(missing);
	// `quoted` is set only for a CSV's rows, which the parser marked (QuotedRow).
	const tally = quoted && new QuotingTally(names.length, words, delimiter);
	const cells = trimmedColumns(body, names.length, emptyText, tally);
	const decimals: Record<string, number> = {};
	const text = tally && tally.asText();
	const asWritten = names.map(
		(name, i) =>
			namesWrittenAsIs(name) || versions.includes(name) || !!text?.has(i)
	);
	// Asked only for a column that reads two ways: a pass over every cell.
	let found: Separators | undefined;
	const separators = () =>
		(found ??= separatorsIn(
			cells.filter((_, i) => !asWritten[i]).map((c) => c.filled),
			words,
			{ people: delimiter === '|' }
		));
	const unread: NonNullable<TypedRows['unread']> = {};
	const readings: NonNullable<TypedRows['readings']> = {};
	const stated = statesWriting(source);
	const columns = cells.map((c, i) => {
		let writing =
			stated && !text?.has(i) && !versions.includes(names[i])
				? writingOf(pathOf(names[i]), source)
				: undefined;
		let written = asWritten[i];
		if (writing && !writing.decimal && namesSomething(names[i])) {
			writing = undefined;
			written ||= !c.filled.every((t) => /^-?\d+$/.test(t) || words.has(t));
		}
		const { values, filled, ...odd } = convert(
			c,
			body,
			i,
			delimiter,
			Object.hasOwn(lists, names[i]) ? lists[names[i]] : undefined,
			written,
			!written
				|| (mayNameDay(names[i])
					&& !versions.includes(names[i])
					&& !text?.has(i)),
			separators,
			words,
			quoted && ((r) => quoted(r, i)),
			writing && {
				reader: sourceReader(writing),
				dates: writing.locale !== undefined,
				name: names[i]
			}
		);
		if (odd.unread)
			unread[names[i]] = { ...odd.unread, writing: writing ?? {} };
		if (odd.changed && writing) readings[names[i]] = writing;
		const d = writtenDecimals(filled, values);
		if (d !== undefined) decimals[names[i]] = d;
		return values;
	});
	const rows = body.map((_, r) => recordOf(names, (c) => columns[c][r]));
	// A number written with more digits than its double holds keeps them beside it (written-digits.ts).
	cells.forEach((c, i) => {
		if (!keepsSpellings() && !c.filled.some((t) => t.length > 16)) return;
		for (let r = 0; r < rows.length; r++) {
			const v = columns[i][r];
			const text = body[r][i]?.trim();
			if (keepsSpellings() && typeof v === 'number' && text)
				rememberSpelling(rows[r], names[i], text, v);
			if (typeof v === 'number' && text && losesDigits(text, v))
				rememberWritten(rows[r], names[i], text);
		}
	});
	if (Object.keys(readings).length) {
		const places = new Map(names.map((name, i) => [name, i]));
		rows.forEach((row, r) =>
			rememberSources(row, body[r], { places, typed: false })
		);
	}
	// A column no row fills is still the table's: the rows alone wouldn't show it.
	rememberHeader(rows, names);
	return {
		rows,
		names,
		decimals,
		...(Object.keys(unread).length && { unread }),
		...(Object.keys(readings).length && { readings })
	};
}

/**
 * Finds the digits after the decimal point every cell of a column read as numbers is written with, when
 * they all have the same and some: `1004.40`, `148.00` are 2; `12.5` beside `3.25`, or whole
 * numbers, none. Counted as the digits a cell has past its number's whole part, which holds for
 * every convention localNumbers reads (`1 004,40`, `1,004.40`) and isn't fooled by a group's.
 */
function writtenDecimals(
	filled: string[],
	typed: unknown[]
): number | undefined {
	let d: number | undefined;
	let i = 0;
	for (const v of typed) {
		if (v === undefined) continue;
		if (typeof v !== 'number') return undefined;
		const n = digitCount(filled[i++]) - String(Math.trunc(Math.abs(v))).length;
		if (n < 1 || (d !== undefined && n !== d)) return undefined;
		d = n;
	}
	return d;
}

const DIGIT = /\p{Nd}/u;

/** Counts the digits in `s`, of any numbering system. */
function digitCount(s: string): number {
	let n = 0;
	for (const c of s) {
		const code = c.charCodeAt(0);
		if (code >= 48 && code <= 57) n++;
		else if (code > 127 && DIGIT.test(c)) n++;
	}
	return n;
}

/**
 * Decides whether a header is written for readers, not a field name: it has a space or something keys don't hold
 * (`Value (CZK)`, `Unit price`, `% change`), so it shows as written. `unit_price`, `UnitPrice`
 * and `Date` are names, read as keys are.
 */
export const readsAsProse = (header: string) => /[^\w.:@#$-]/.test(header);

/**
 * Builds the options a table's own text states, for its rows at `rows`: each heading in `asWritten` as its label,
 * each column's written decimals as its `sourceDecimals`.
 */
export function tableOptions(
	rows: Path,
	{
		names,
		decimals,
		descriptions,
		unread,
		readings
	}: Pick<TypedRows, 'names' | 'decimals' | 'unread' | 'readings'>
		& Pick<Delimited, 'descriptions'>,
	asWritten: (name: string) => boolean
): AuiOptions {
	const out: AuiOptions = {};
	for (const [i, name] of names.entries()) {
		const fieldOptions: FieldOptions = {};
		if (name !== unnamed(i) && asWritten(name) && humanizeKey(name) !== name)
			fieldOptions.label = name;
		if (decimals[name] !== undefined)
			fieldOptions.sourceDecimals = decimals[name];
		if (descriptions?.[name]) fieldOptions.description = descriptions[name];
		if (unread && Object.hasOwn(unread, name)) fieldOptions.unread = true;
		if (readings && Object.hasOwn(readings, name))
			fieldOptions.reading = readings[name];
		if (Object.keys(fieldOptions).length)
			out[pathPattern([...rows, EACH, name])] = fieldOptions;
	}
	return out;
}

/** Lists a table's columns with cells the file wouldn't write so, its rows at `rows` of the document. */
export const unreadColumns = (
	rows: Path,
	{ unread = {} }: Pick<TypedRows, 'unread'>
): UnreadColumn[] =>
	Object.entries(unread).map(([name, { index, ...first }]) => ({
		...first,
		path: [...rows, index, name]
	}));

/**
 * Gives what a record's names and values state, each value read as a column of its own (typedRows): the options of
 * those the file's locale read, or didn't, and what of them isn't read. `at` gives a name's place in the document.
 */
export function valueOptionsOf(
	{ unread = {}, readings = {} }: Pick<TypedRows, 'unread' | 'readings'>,
	at: (name: string, index?: number) => Path
): { options: AuiOptions; unread: UnreadColumn[] } {
	const options: AuiOptions = {};
	for (const name of new Set([
		...Object.keys(unread),
		...Object.keys(readings)
	]))
		options[pathPattern(at(name))] = {
			...(Object.hasOwn(unread, name) && { unread: true }),
			...(Object.hasOwn(readings, name) && { reading: readings[name] })
		};
	return {
		options,
		unread: Object.entries(unread).map(([name, { index, ...first }]) => ({
			...first,
			path: at(name, index)
		}))
	};
}

/** Holds a column's cells trimmed, a blank as undefined (a missing value); the filled ones apart. */
interface Cells {
	trimmed: unknown[];
	filled: string[];
	/** Marks that some cell had spaces around it, which text keeps. */
	padded: boolean;
}

/**
 * Reads the cells of `width` columns, each read once, row by row: column by column read every row ten
 * times. An empty cell `emptyText` names is an empty text, filled, not missing. `tally`, when given,
 * counts each filled cell and whether it was quoted, from the row's marks (QuotedRow's `quoted`, in
 * order, walked beside the cells).
 */
function trimmedColumns(
	body: (string | undefined)[][],
	width: number,
	emptyText?: (row: number, column: number) => boolean,
	tally?: QuotingTally
): Cells[] {
	const columns: Cells[] = Array.from({ length: width }, () => ({
		trimmed: new Array<unknown>(body.length),
		filled: [],
		padded: false
	}));
	for (let r = 0; r < body.length; r++) {
		const row = body[r];
		const marks = tally && (row as QuotedRow).quoted;
		let next = 0;
		for (let i = 0; i < width; i++) {
			const quoted = marks !== undefined && marks[next] === i;
			if (quoted) next++;
			const c = row[i];
			const t = c?.trim() || (c === '' && emptyText?.(r, i) ? '' : undefined);
			const col = columns[i];
			col.trimmed[r] = t;
			if (t === undefined) continue;
			col.filled.push(t);
			if (t !== c) col.padded = true;
			if (tally && t) tally.count(i, t, quoted);
		}
	}
	return columns;
}

/** Gives a blank header its name, and a field past the header's last column: no one wrote it. */
const unnamed = (i: number) => `column ${i + 1}`;

/**
 * Widens a header to its widest row with blank headings, which headerNames names by place: a field
 * past the header's last column shows in a column of its own instead of going unseen.
 */
export function widenedHead(head: string[], body: string[][]): string[] {
	let width = head.length;
	for (const cells of body) if (cells.length > width) width = cells.length;
	return width === head.length
		? head
		: [...head, ...Array<string>(width - head.length).fill('')];
}

/**
 * Names the field at `index` of a row, `names` being the header's (headerNames): past its last column,
 * by its place, as widenedHead names it.
 */
export const fieldName = (names: string[], index: number) =>
	names[index] ?? unnamed(index);

/** Finds which field of a row a column's name stands for (fieldName), or -1. */
export function fieldIndex(names: string[], name: string): number {
	const i = names.indexOf(name);
	if (i >= 0) return i;
	const place = /^column (\d+)$/.exec(name);
	const past = place ? Number(place[1]) - 1 : -1;
	return past >= names.length ? past : -1;
}

/**
 * Turns header cells into keys: blanks named by position, repeats numbered, as spreadsheets do. A `#`
 * before every name (`#Data operacji;#Kwota`, as mBank writes its header) marks them and goes; `#`
 * before one name only (`#,name`, VCF's `#CHROM`) is part of it.
 */
export function headerNames(head: string[]): string[] {
	const names = head.map((h) => h.trim());
	const filled = names.filter(Boolean);
	const marked = filled.length >= 2 && filled.every((n) => n.startsWith('#'));
	return numberRepeats(
		names.map((n, i) => (marked ? n.replace(/^#\s*/, '') : n) || unnamed(i))
	);
}

/** Holds how much of a CSV's text headerReadings reads: its first rows give the names, and tell a header from data. */
const HEAD_SAMPLE = 64_000;

/**
 * Gives a CSV's column names both ways its first line can be read, in the columns' order: `named` with
 * the line as the header, `numbered` with it as data. `guess` says which it is where no option does:
 * true, the header.
 */
export function headerReadings(text: string): {
	named: string[];
	numbered: string[];
	guess: boolean;
} {
	const start = text.slice(0, HEAD_SAMPLE);
	const namesOf = (header: boolean) => {
		const { head, body } = delimitedCells(start, header);
		return headerNames(widenedHead(head, body));
	};
	return {
		named: namesOf(true),
		numbered: namesOf(false),
		guess: !delimitedCells(start).noHeader
	};
}

/**
 * Numbers each repeat of a name, as spreadsheets do: `total`, `total (2)`, `total (3)`. A number that
 * makes a name already in the list is passed over, so no two come out alike.
 */
export function numberRepeats(
	names: readonly string[],
	numbered = (name: string, n: number) => `${name} (${n})`
): string[] {
	const taken = new Set(names);
	/** Holds the last number each name took. */
	const last = new Map<string, number>();
	return names.map((name) => {
		let n = last.get(name);
		if (n === undefined) {
			last.set(name, 1);
			return name;
		}
		let out: string;
		do out = numbered(name, ++n);
		while (taken.has(out));
		last.set(name, n);
		taken.add(out);
		return out;
	});
}

/** Numbers the titles of a file's tables written again, past those another table has: `Trades`, `Trades 2`. */
export const numberTitles = (titles: readonly string[]): string[] =>
	numberRepeats(titles, (title, n) => `${title} ${n}`);

const COMMA_DECIMAL = /^-?(0|[1-9]\d{0,14}),\d{1,300}$/;

/** Reads each filled cell of `trimmed` with `f`, in place; blanks stay missing. */
function eachFilled(
	trimmed: unknown[],
	f: (c: string, r: number) => unknown
): unknown[] {
	for (let r = 0; r < trimmed.length; r++)
		if (trimmed[r] !== undefined) trimmed[r] = f(trimmed[r] as string, r);
	return trimmed;
}

/** Matches a number with one comma or dot and three digits after it, thousands or decimals: `6,420`. */
const TWO_WAYS = {
	',': /^-?[1-9]\d{0,2},\d{3}$/,
	'.': /^-?[1-9]\d{0,2}\.\d{3}$/
};

/** Tells whether the first cell with a `separator` could be thousands or a decimal: most columns are ruled out there. */
const firstReadsTwoWays = (filled: string[], separator: ',' | '.') => {
	const first = filled.find((c) => c.includes(separator));
	return first !== undefined && TWO_WAYS[separator].test(first);
};

const mayGroupByDot = (filled: string[]) => firstReadsTwoWays(filled, '.');

/** Tells whether what the rest of the table says of its commas could matter to a column. */
const mayReadTwoWays = (filled: string[]) =>
	firstReadsTwoWays(filled, ',') || firstReadsTwoWays(filled, '.');

/**
 * Reads a column as numbers, dates or true and false when every filled cell reads as one; else
 * undefined, `trimmed` untouched. `asWritten`: no numbers. `dated`: dates written as digits are read. Read, `trimmed` may hold the values.
 */
function typedColumn(
	{ trimmed, filled }: Pick<Cells, 'trimmed' | 'filled'>,
	delimiter: string,
	asWritten: boolean,
	dated: boolean,
	separators: () => Separators
): unknown[] | undefined {
	if (!asWritten) {
		const dotGroups = mayGroupByDot(filled) && separators().dot === 'group';
		const numbers =
			!dotGroups && readAll(trimmed, (c) => (NUMBER.test(c) ? Number(c) : NO));
		if (numbers) return numbers;
		// A comma decimal only where commas don't separate the fields.
		const commaDecimal = delimiter !== ',';
		const local = localNumbers(filled, {
			commaDecimal,
			...(mayReadTwoWays(filled) && { separators: separators() })
		});
		if (local) {
			let i = 0;
			return eachFilled(trimmed, () => local[i++]);
		}
	}
	if (dated) {
		const dates = numericDates(filled);
		if (dates) {
			let i = 0;
			return eachFilled(trimmed, () => dates[i++]);
		}
	}
	return readAll(trimmed, (c) =>
		BOOLEAN.test(c) ? c.toLowerCase() === 'true' : NO
	);
}

/**
 * Types column `i` of `body` as a whole (see Delimited); overwrites `cells.trimmed`. A column that
 * reads as numbers, dates or true and false once the cells in `missing` are left out reads so, those
 * cells missing; one with nothing else stays text (`NA` is Namibia too). A column given a
 * `separator` is lists of text, whatever its cells look like. Returns the values, and the filled
 * cells they were read from. `source` reads the cells as the file is stated to write them; without it, numbers
 * that read two ways (`1.420`) in a file of semicolons stay text (`unread`): programs write semicolons where the
 * comma is their decimal separator.
 */
function convert(
	{ trimmed, filled, padded }: Cells,
	body: (string | undefined)[][],
	i: number,
	delimiter: string,
	separator: string | undefined,
	asWritten: boolean,
	dated: boolean,
	separators: () => Separators,
	missing: ReadonlySet<string>,
	quotedAt?: (row: number) => boolean,
	source?: { reader: SourceReader; dates: boolean; name: string }
): {
	values: unknown[];
	filled: string[];
	unread?: UnreadCells;
	/** Says `source` read some cell as another value than its text. */
	changed?: boolean;
} {
	if (separator)
		return {
			values: eachFilled(trimmed, (c) =>
				c
					.split(separator)
					.map((s) => s.trim())
					.filter(Boolean)
			),
			filled
		};
	if (source && (!asWritten || dated)) {
		const read = readSourceColumn(
			trimmed as (string | undefined)[],
			source.reader,
			missing,
			{ numbers: !asWritten, name: source.name }
		);
		if (read)
			return {
				// An empty text (`""`) is a value of its own.
				values: read.values.map((v, r) => (trimmed[r] === '' ? '' : v)),
				filled: filled.filter((c) => c && !missing.has(c)),
				...(read.unread && { unread: read.unread }),
				changed: read.changed
			};
		// Nothing is guessed that the locale states.
		asWritten = true;
		dated &&= !source.dates;
	}
	const byDot =
		!asWritten && delimiter === ';'
			? undecided(trimmed, filled, missing, '.')
			: undefined;
	if (byDot && separators().dot === undefined)
		return { values: trimmed, filled, unread: byDot };
	// Written over only where a reading succeeds: a failed one leaves `trimmed` for the next.
	const typed = typedColumn(
		{ trimmed, filled },
		delimiter,
		asWritten,
		dated,
		separators
	);
	if (typed) return { values: typed, filled };
	const known = missing.size ? filled.filter((c) => !missing.has(c)) : filled;
	if (known.length && known.length < filled.length) {
		const blanked = trimmed.map((c) =>
			typeof c === 'string' && missing.has(c) ? undefined : c
		);
		const values = typedColumn(
			{ trimmed: blanked, filled: known },
			delimiter,
			asWritten,
			dated,
			separators
		);
		if (values) return { values, filled: known };
		// ISO dates stay text, which the renderer reads as dates: the words among them are missing too.
		if (known.every(isDateText)) return { values: blanked, filled: known };
		// Text quoted, the words not, as R's write.csv writes them: the words are missing, `"NA"` Namibia.
		const words = quotedAt && unquotedWords(trimmed, missing, quotedAt);
		if (words)
			return {
				values: textColumn({ trimmed: words, padded }, body, i),
				filled: known
			};
	}
	const byComma = asWritten
		? undefined
		: undecided(trimmed, filled, missing, ',');
	return {
		values: textColumn({ trimmed, padded }, body, i),
		filled,
		...(byComma && { unread: byComma })
	};
}

/** Matches a whole number, which reads one way. */
const WHOLE = /^-?(?:0|[1-9]\d*)$/;

/**
 * Tells what of a column could be thousands or decimals, where all its numbers with a `mark` have three digits after it
 * and the others are whole: `1.420` beside `950`. Undefined for any other column.
 */
function undecided(
	trimmed: readonly unknown[],
	filled: readonly string[],
	missing: ReadonlySet<string>,
	mark: ',' | '.'
): UnreadCells | undefined {
	let text: string | undefined;
	let count = 0;
	for (const c of filled) {
		if (TWO_WAYS[mark].test(c)) {
			text ??= c;
			count++;
		} else if (!WHOLE.test(c) && !missing.has(c)) return undefined;
	}
	return text === undefined
		? undefined
		: { index: trimmed.indexOf(text), text, count };
}

/**
 * Returns `trimmed` with the words for no value left out, in a column whose other cells are all
 * written in quotes and some word isn't: a file that quotes text and writes no value as a bare word
 * (R's `write.csv`, Python's `QUOTE_NONNUMERIC`). A quoted word stays: it is text. Undefined for any
 * other column.
 */
function unquotedWords(
	trimmed: unknown[],
	missing: ReadonlySet<string>,
	quotedAt: (row: number) => boolean
): unknown[] | undefined {
	let bare = false;
	for (let r = 0; r < trimmed.length; r++) {
		const c = trimmed[r];
		if (typeof c !== 'string') continue;
		if (!missing.has(c)) {
			if (!quotedAt(r)) return undefined;
		} else if (!quotedAt(r)) bare = true;
	}
	return bare
		? trimmed.map((c, r) =>
				typeof c === 'string' && missing.has(c) && !quotedAt(r) ? undefined : c
			)
		: undefined;
}

/** Reads a column that is no numbers, dates or true and false: text. Overwrites `trimmed`. */
function textColumn(
	{ trimmed, padded }: Pick<Cells, 'trimmed' | 'padded'>,
	body: (string | undefined)[][],
	i: number
): unknown[] {
	// Text as written, its spaces kept: read again only where some cell had them.
	return padded ? eachFilled(trimmed, (_, r) => body[r][i]) : trimmed;
}

/** Marks what a reader in readAll returns for a cell it doesn't read. */
const NO = Symbol('no');

/**
 * Reads every filled cell with `read`, in one pass (a second pass over the same strings cost as
 * much as the first); returns undefined at the first it doesn't read, or when no cell is filled.
 */
function readAll(
	trimmed: unknown[],
	read: (c: string) => unknown
): unknown[] | undefined {
	const out: unknown[] = new Array(trimmed.length);
	let any = false;
	for (let r = 0; r < trimmed.length; r++) {
		const c = trimmed[r];
		if (c === undefined) continue;
		const v = read(c as string);
		if (v === NO) return undefined;
		out[r] = v;
		any = true;
	}
	return any ? out : undefined;
}

/** Tells whether a name says CSV or TSV. */
export const isDelimitedName = (name: string) =>
	readerKindOf(name) === 'delimited';

/** Says where a row sits in the text, its line break left out, and where each of its fields does. */
export interface LaidRow {
	start: number;
	end: number;
	/**
	 * Lists where each field sits, as the parser read it: from where the field starts, spaces and
	 * quotes included, to the delimiter or line break after it.
	 */
	fields: { start: number; end: number }[];
}

/** Builds a LaidRow from the places the parser found for its fields (`ranges`, moved `by` characters into the text). */
export function laidRow(
	start: number,
	end: number,
	ranges: number[] | undefined,
	by: number
): LaidRow {
	const fields: LaidRow['fields'] = [];
	const r = ranges ?? [];
	for (let i = 0; i < r.length; i += 2)
		fields.push({ start: r[i] + by, end: r[i + 1] + by });
	return { start, end, fields };
}

/**
 * Moves a row's bounds, as walkRows reports them, onto its text: `trimmed` ends it before its line
 * break (the walk stops past it), `started` starts it past the blank lines before it, which are no
 * row's.
 */
export function rowBounds(text: string) {
	const BLANK_LINES = /(?:[ \t]*(?:\r\n|\r|\n))*/y;
	return {
		trimmed: (end: number) =>
			end
			- (/(?:\r\n|\r|\n)$/.exec(text.slice(Math.max(0, end - 2), end))?.[0]
				.length ?? 0),
		started: (start: number) => {
			BLANK_LINES.lastIndex = start;
			BLANK_LINES.exec(text);
			return BLANK_LINES.lastIndex;
		}
	};
}

/** Remembers how many totals rows the text last asked about ends with (totalsCount). */
let lastSplit:
	| { text: string; header?: boolean; summary: boolean; totals: number }
	| undefined;

/**
 * Tells what the reading takes out of a table's rows as it does (summaryAtStart, totalsAtEnd): a
 * summary first, how many totals last. Read once per text: each needs every row.
 */
function splitOf(text: string, header?: boolean) {
	if (lastSplit?.text !== text || lastSplit.header !== header) {
		const cells = delimitedCells(text, header);
		lastSplit = {
			text,
			header,
			summary: !!cells.summary,
			totals: cells.totals?.length ?? 0
		};
	}
	return lastSplit;
}

/** Finds where each data row sits in the text, header left out; a quoted line break stays in its row. */
export const rowRanges = (text: string, hasHeader?: boolean) =>
	delimitedLayout(text, {}, hasHeader).rows;

/**
 * Finds where each row sits in the text, and what the header calls its fields, as parseDelimited does.
 * `until`: read only as far as needed, through the row that reaches `offset` or the first `rows`
 * data rows; a cursor near the start of a 90 MB file needs its first rows, not all of them.
 * `hasHeader`: the aui file's `header` (ReadOptions), else guessed as parseDelimited guesses it.
 */
export function delimitedLayout(
	text: string,
	until: { offset?: number; rows?: number } = {},
	hasHeader?: boolean
): {
	rows: LaidRow[];
	names: string[];
	delimiter: string;
	/** Holds the details written before the table, each by its name and line, and its value's place (preambleOf). */
	details?: Omit<Preamble['details'][number], 'value'>[];
	/** Names the field the rows are under when there are details or notes (recordKeys). */
	table?: string;
	/** Holds the notes written after the table (notesAtEnd), each by its line, under `notesKey`. */
	notes?: { start: number; end: number }[];
	notesKey?: string;
	/** Holds the totals rows after the items (totalsAtEnd), under `totalsKey`. */
	totals?: LaidRow[];
	totalsKey?: string;
	/** Holds the summary row before the items (summaryAtStart), under `summaryKey`. */
	summary?: LaidRow;
	summaryKey?: string;
	/** Says where the header's line is, without its line break; unset for a text with no line read. */
	header?: LaidRow;
	/** Holds each line that writes the header again: no row. */
	repeated?: LaidRow[];
} {
	const lead = tableText(text);
	const preamble = preambleIn(lead);
	const from = preamble ? preamble.at : lead.skipped;
	/** Holds each row as read: where it starts and ends past its line break, and its fields' places. */
	type Read = { start: number; end: number; ranges?: number[] };
	const ends: Read[] = [];
	const repeated: Read[] = [];
	let head: string[] | undefined;
	let header: Read | undefined;
	let previous = from;
	// Cut where delimitedCells cuts it: the notes after the table are no rows.
	const { input, guessed, tail } = tableInput(text, lead, from);
	// Past its line break by at most two characters: the row reaches `offset`. A data row
	// at least, which an offset in the header names.
	const enough = (end: number) =>
		ends.length > 0
		&& ((until.offset !== undefined && end >= until.offset + 2)
			|| (until.rows !== undefined && ends.length >= until.rows));
	// Row by row, as delimitedCells reads them: a stray quote's row ends at its own line, and the
	// header written again is no row.
	// Decided as delimitedCells decides it, from the same first rows: the two must agree on which
	// line is row 0, or a click and an edit land a row off.
	const noHeader =
		hasHeader === false
		|| (hasHeader === undefined && !preamble && headerlessIn(input, guessed));
	// The row of labels under the header (secondRowLabels) is no row either; cleared once passed.
	let labels = !noHeader && !preamble && labelsIn(input, guessed);
	// A summary first and totals last, as the reading takes them out; with totals, every row is read.
	const split =
		mayStartWithSummary(input, guessed) || mayEndInTotals(input, guessed)
			? splitOf(text, hasHeader)
			: undefined;
	const counted = split?.totals ?? 0;
	if (counted) until = {};
	else if (split?.summary && until.rows !== undefined)
		until = { ...until, rows: until.rows + 1 };
	const delimiter = walkRows(
		input,
		{ delimiter: guessed, skipEmptyLines: 'greedy' },
		{
			row: (cells, end) => {
				const at = end + from;
				const { ranges } = cells;
				if (!head && noHeader) head = new Array<string>(cells.length).fill('');
				if (!head) {
					head = cells;
					header = { start: previous, end: at, ranges };
				} else if (labels) labels = false;
				else
					(noHeader || !repeatsHeader(cells, head) ? ends : repeated).push({
						start: previous,
						end: at,
						ranges
					});
				previous = at;
				return enough(at);
			}
		}
	);
	const { trimmed, started } = rowBounds(text);
	const laidOf = ({ start, end, ranges }: Read) =>
		laidRow(started(start), trimmed(end), ranges, from);
	const laid = ends.map(laidOf);
	const totals = counted ? laid.splice(-counted) : undefined;
	const summary = split?.summary ? laid.shift() : undefined;
	const keys = recordKeys(preamble);
	return {
		rows: laid,
		names: headerNames(head ?? []),
		delimiter,
		...(header && {
			header: laidRow(header.start, trimmed(header.end), header.ranges, from)
		}),
		...(repeated.length && { repeated: repeated.map(laidOf) }),
		...(preamble && {
			details: preamble.details.map(({ name, start, end, at }) => ({
				name,
				start,
				end: trimmed(end),
				at
			}))
		}),
		...((preamble || tail || totals || summary) && { table: keys.table }),
		...(summary && { summary, summaryKey: keys.summary }),
		...(totals && { totals, totalsKey: keys.totals }),
		...(tail && {
			notes: tail.notes.map(({ start, end }) => ({
				start: start + from,
				end: end + from
			})),
			notesKey: keys.notes
		})
	};
}

/**
 * Names the fields a CSV reads into when details come before its table (preambleOf), or notes
 * (notesAtEnd) or totals (totalsAtEnd) after it, or a summary first (summaryAtStart): `rows`,
 * `summary`, `totals` and `notes`, unless a detail is named so.
 */
export function recordKeys(preamble: Preamble | undefined): {
	table: string;
	summary: string;
	totals: string;
	notes: string;
} {
	const taken = new Set(preamble?.details.map((d) => d.name));
	const table = freeKey(taken, preamble?.title ?? 'rows');
	const summary = freeKey(taken.add(table), 'summary');
	const totals = freeKey(taken.add(summary), 'totals');
	return { table, summary, totals, notes: freeKey(taken.add(totals), 'notes') };
}

/**
 * Tells whether a row is the header written again, as two exports joined into one file write it. A
 * header of one field doesn't count: a value can be its name.
 */
function repeatsHeader(cells: string[], head: string[]): boolean {
	return (
		head.length >= 2
		&& cells.length === head.length
		&& cells.every((c, i) => c === head[i])
	);
}

/**
 * Takes the rows that repeat the header out of `body`, in place; returns where each stood among the
 * rows left, the index of the row after it.
 */
function dropRepeatedHeaders(head: string[], body: string[][]): number[] {
	const at: number[] = [];
	let kept = 0;
	for (const cells of body) {
		if (repeatsHeader(cells, head)) at.push(kept);
		else body[kept++] = cells;
	}
	body.length = kept;
	return at;
}

/**
 * Decides whether pasted text reads as CSV or TSV: a header and rows with the same number of fields, at
 * least two, and not lines of `key: value` (YAML, which some CSV-like text also passes for).
 */
export function looksDelimited(text: string): boolean {
	const { input, sep } = tableText(text, false);
	const sample = input.slice(0, 64_000);
	const lines = sample.split(/\r?\n/).filter((l) => l.trim());
	if (lines.length < 2) return false;
	if (lines.filter((l) => /^\s*[\w"'-]+:\s/.test(l)).length * 2 >= lines.length)
		return false;
	const rows = sampleRows(input, sep);
	const widths = new Set(rows.map((row) => row.length));
	return widths.size === 1 && rows[0].length >= 2 && rows.length >= 2;
}

/**
 * Says why a file named as CSV doesn't read as one (AsCells): how wide its header is and the first row
 * that doesn't fit under it (fitsUnder), read row by row and stopped there.
 */
export function asCellsReason(text: string): AsCells {
	const { input, skipped, sep } = tableText(text);
	let header: number | undefined;
	let start = 0;
	let row = -1;
	let found: { row: number; start: number } | undefined;
	walkRows(
		input,
		{ delimiter: sep ?? delimiterOf(input), skipEmptyLines: 'greedy' },
		{
			row: (cells, end) => {
				if (header === undefined) header = cells.length;
				else if (!fitsUnder(cells, header))
					// Where its first field is: the blank lines before it, `""` among them, are no part of it.
					found = { row, start: cells.ranges?.[0] ?? start };
				row++;
				start = end;
				return !!found;
			}
		},
		64_000
	);
	if (!found) return { header: header ?? 0 };
	const lines = lineCounter(text);
	lines.count(found.start + skipped);
	return {
		header: header ?? 0,
		row: found.row,
		line: lines.line
	};
}

/**
 * Decides whether a file named as CSV or TSV reads as one: a header of two fields or more, and most of
 * the first rows fitting under it (fitsUnder), or none. Its name already says what it is, so a row or
 * two wider (a value with an unquoted comma) doesn't make it text, as it does pasted text (looksDelimited); one that
 * doesn't read as one shows as its grid (asCellsReason says why). Details written before the table
 * (preambleOf) leave it a table too.
 */
export function readsAsDelimitedFile(text: string): boolean {
	const lead = tableText(text);
	// Judged without the notes after the table (notesAtEnd), as they are read: lines of one sentence
	// each would otherwise outnumber a short table's rows.
	const tail = notesAtEnd(lead.input, lead.sep ?? delimiterOf(lead.input));
	const table = tail ? lead.input.slice(0, tail.at) : lead.input;
	return (
		readsAsTable(table, lead.sep)
		|| preambleIn(lead) !== undefined
		|| readsAsOneColumn(lead.input, lead.sep)
	);
}

/**
 * Tells whether the text is one column: a header and rows of one field each, as RFC 4180 allows (a
 * list of e-mails exported with its heading). Only for a file named as CSV: in text nobody named,
 * a column of lines is no evidence of a table. `input` starts where the table does (TableText), `sep`
 * is its delimiter when the text names one.
 */
function readsAsOneColumn(input: string, sep?: string): boolean {
	const [head, ...body] = sampleRows(input, sep);
	return (
		head?.length === 1
		&& body.length > 0
		&& body.every((row) => row.length === 1)
	);
}

/**
 * Tells whether the text, from its first row, is a header of two fields or more and rows that mostly
 * fit under it (fitsUnder); or that header alone, an empty table. Takes the text as readsAsOneColumn
 * does.
 */
function readsAsTable(input: string, sep?: string): boolean {
	const [head, ...body] = sampleRows(input, sep);
	if (!head || head.length < 2) return false;
	const fit = body.filter((row) => fitsUnder(row, head.length)).length;
	return !body.length || fit * 2 > body.length;
}

/**
 * Tells whether a row fits under a header `width` fields wide: as wide, or narrower, as exporters
 * write a row whose last fields are empty; its missing fields are missing values. A row of one field
 * fits only a header of one: under a wider one it is more likely a line of prose, or a row split by
 * another delimiter.
 */
export const fitsUnder = (row: string[], width: number) =>
	row.length === width || (row.length >= 2 && row.length < width);

/**
 * Reads the first 50 rows, whole, as parseDelimited reads them: a stray quote's row as written, a long
 * quoted JSON column whole however far it runs. Read row by row and stopped there: parsing the whole
 * text instead cost ~100x on the 100k-row example, preview or not. The delimiter is `sep` when given.
 */
function sampleRows(text: string, sep?: string): string[][] {
	const rows: string[][] = [];
	// Guessed from the sample, and read from a window its size: Papa guesses line endings from what it
	// reads, and a megabyte cost 20 times the rest of this check.
	const sample = 64_000;
	const delimiter =
		sep
		?? Papa.parse<string[]>(text.slice(0, sample), {
			skipEmptyLines: 'greedy',
			preview: 50,
			newline: lineEnding(text.slice(0, sample)).newline
		}).meta.delimiter;
	walkRows(
		text,
		{ delimiter, skipEmptyLines: 'greedy' },
		{ row: (cells) => rows.push(cells) >= 50 },
		sample
	);
	return rows;
}
