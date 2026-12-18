/**
 * PapaParse's string parser, from Papa Parse 5.7.2 (https://github.com/mholt/PapaParse, MIT, see
 * LICENSE beside this file), trimmed to what core reads with: a string parsed with a given or guessed
 * delimiter and line ending, blank rows skipped, a preview, and a step that may abort. Its parse loop
 * is upstream's, line for line, with our changes (packages/core/AGENTS.md, "PapaParse is vendored").
 *
 * Left out: workers, reading a File, a URL or a stream, chunks, pause and resume, `unparse`, header
 * mode, dynamic typing, transforms, comments, and quote or escape characters other than `"`.
 */
/* eslint-disable max-depth -- the parse loop nests as upstream's does, kept so its fixes carry over */

/** Describes how a parse went: the delimiter used, and where it stopped. */
export interface Meta {
	/** Holds the delimiter used, given or guessed. */
	delimiter: string;
	/** Holds the line ending used, given or guessed. */
	linebreak: string;
	/** Tells whether a step aborted the parse. */
	aborted: boolean;
	/** Tells whether `preview` stopped parsing before the end of the input. */
	truncated: boolean;
	/** Holds where parsing stopped, in characters: past the last row read. */
	cursor: number;
}

/** Stops a parse from a step. */
export interface Parser {
	abort(): void;
}

export interface ParseConfig<T> {
	/** Sets the delimiter; unset, it is guessed from the input. */
	delimiter?: string;
	/** Drops empty rows; `'greedy'` also drops rows of whitespace only. */
	skipEmptyLines?: boolean | 'greedy';
	/** Sets the line ending, `\n`, `\r\n` or `\r`; unset, it is guessed from the input's first megabyte. */
	newline?: string;
	/** Limits the rows to parse. */
	preview?: number;
	/**
	 * Lists on each row with quoted fields their indexes, as `quoted` (QuotedRow). Ours: not in
	 * upstream PapaParse.
	 */
	markQuoted?: boolean;
	/**
	 * Reads spaces before an opening quote (`1, "x,y"`) as the start of a quoted field, when the field
	 * closes as a quoted one does; else as written. Ours: not in upstream PapaParse.
	 */
	quoteAfterSpaces?: boolean;
	/**
	 * Gives each row where its fields sit in the input, as `ranges` (QuotedRow). Ours: not in upstream
	 * PapaParse.
	 */
	fieldPositions?: boolean;
	/** Receives each row in turn; the result then holds no rows. */
	step?: (
		row: { data: T; errors: ParseError[]; meta: Meta },
		parser: Parser
	) => void;
}

/** Describes a problem found while parsing: `MissingQuotes` is a quoted field never closed. */
export interface ParseError {
	type: string;
	code: string;
	message: string;
	/** Holds the row it was found in, counted from 0. */
	row?: number;
	/** Holds where in the input it was found, in characters: for `MissingQuotes`, just past the field's opening quote. */
	index?: number;
}

/**
 * Holds a row's cells, and what was asked for besides:
 * - `quoted`, the indexes of the cells written in quotes (`markQuoted`); none, no field;
 * - `ranges`, where each field sits in the input as written, a start and an end per field
 *   (`fieldPositions`). A field runs from where it starts, spaces and quotes included, to the
 *   delimiter or line break after it. Positions count from after a byte order mark, as `meta.cursor`.
 */
export type QuotedRow = string[] & { quoted?: number[]; ranges?: number[] };

export interface ParseResult<T> {
	data: T[];
	errors: ParseError[];
	meta: Meta;
}

/** Holds what one parse of the core parser gives, before blank rows are dropped. */
interface Parsed {
	data: QuotedRow[];
	errors: ParseError[];
	meta: Meta;
}

const QUOTE = '"';
const BYTE_ORDER_MARK = '﻿';
/** Lists what can't be a delimiter: a line break, the quote, the byte order mark. */
const BAD_DELIMITERS = ['\r', '\n', QUOTE, BYTE_ORDER_MARK];
/** Lists the delimiters tried, in order, when none is given. */
const GUESSED = [
	',',
	'\t',
	'|',
	';',
	String.fromCharCode(30),
	String.fromCharCode(31)
];
/**
 * Limits the text the delimiter is guessed from, in characters: ten rows of up to 25 KB each, a
 * thousand columns or so. Each delimiter tried that isn't the file's may read all of it
 * (guessDelimiter).
 */
const GUESS_SAMPLE = 256 * 1024;
/** Gives the delimiter used when none could be guessed. */
const DEFAULT_DELIMITER = ',';
/** Matches a doubled quote inside a quoted field. */
const DOUBLED_QUOTE = /""/g;

/** Tells whether every cell is empty or whitespace: a row greedy skipEmptyLines drops. */
function isBlankRow(row: string[]): boolean {
	for (let i = 0; i < row.length; i++) if (row[i].trim() !== '') return false;
	return true;
}

/** Tells whether `skipEmptyLines` drops a row. */
function isSkipped(row: string[], skip: boolean | 'greedy' | undefined) {
	return skip === 'greedy'
		? isBlankRow(row)
		: !!skip && row.length === 1 && row[0].length === 0;
}

/**
 * Guesses the line ending from the first megabyte, with what sits between quotes taken out: `\n`
 * when it comes first or `\r` never does, `\r\n` when most `\r` are followed by `\n`, else `\r`.
 */
export function guessLineEndings(input: string): '\n' | '\r\n' | '\r' {
	const text = input.substring(0, 1024 * 1024).replace(/"([^]*?)"/gm, '');
	const r = text.split('\r');
	const n = text.split('\n');
	const nAppearsFirst = n.length > 1 && n[0].length < r[0].length;
	if (r.length === 1 || nAppearsFirst) return '\n';
	let numWithN = 0;
	for (let i = 0; i < r.length; i++) if (r[i][0] === '\n') numWithN++;
	return numWithN >= r.length / 2 ? '\r\n' : '\r';
}

/**
 * Guesses the delimiter from the first ten rows: the one whose rows vary least in their number of
 * fields, at about two fields or more; the average number of fields breaks a tie. Undefined when
 * none gives two fields.
 */
function guessDelimiter(
	input: string,
	newline: string,
	skipEmptyLines: boolean | 'greedy' | undefined
): string | undefined {
	let bestDelim: string | undefined;
	let bestDelta: number | undefined;
	let maxFieldCount = 0;
	// The ten rows come from the text's start (GUESS_SAMPLE), cut after a line. With a delimiter
	// that isn't the file's, a quoted field's closing quote is followed by neither it nor a line break, so
	// the search for a valid one would run to the end of the text, an error per quote on the way.
	const cut =
		input.length > GUESS_SAMPLE ? input.lastIndexOf(newline, GUESS_SAMPLE) : -1;
	const sample =
		input.length > GUESS_SAMPLE
			? input.slice(0, cut > 0 ? cut + newline.length : GUESS_SAMPLE)
			: input;
	for (const delim of GUESSED) {
		let delta = 0;
		let avgFieldCount = 0;
		let emptyLinesCount = 0;
		let fieldCountPrevRow: number | undefined;
		const preview = new CoreParser({
			delimiter: delim,
			newline,
			preview: 10
		}).parse(sample);
		for (const row of preview.data) {
			if (skipEmptyLines && isSkipped(row, skipEmptyLines)) {
				emptyLinesCount++;
				continue;
			}
			const fieldCount = row.length;
			avgFieldCount += fieldCount;
			if (fieldCountPrevRow === undefined) {
				fieldCountPrevRow = fieldCount;
				continue;
			} else if (fieldCount > 0) {
				delta += Math.abs(fieldCount - fieldCountPrevRow);
				fieldCountPrevRow = fieldCount;
			}
		}
		if (preview.data.length > 0)
			avgFieldCount /= preview.data.length - emptyLinesCount;
		// Lowest delta (most consistent field count across rows) wins; average
		// field count only breaks ties between equally consistent delimiters.
		if (
			avgFieldCount > 1.99
			&& (bestDelta === undefined
				|| delta < bestDelta
				|| (delta === bestDelta && avgFieldCount > maxFieldCount))
		) {
			bestDelta = delta;
			bestDelim = delim;
			maxFieldCount = avgFieldCount;
		}
	}
	return bestDelim;
}

/** Holds what the core parser reads with, the delimiter and line ending settled. */
interface CoreConfig {
	delimiter: string;
	newline: string;
	preview?: number;
	markQuoted?: boolean;
	quoteAfterSpaces?: boolean;
	fieldPositions?: boolean;
	step?: (results: Parsed) => void;
}

/** Reads CSV text into rows of fields: upstream's core parser, its loop unchanged. */
class CoreParser {
	private readonly config: CoreConfig;
	private readonly delim: string;
	private readonly newline: string;
	private aborted = false;

	constructor(config: CoreConfig) {
		this.config = config;
		const { delimiter, newline } = config;
		// Delimiter must be valid
		this.delim =
			typeof delimiter !== 'string'
			|| delimiter === ''
			|| BAD_DELIMITERS.includes(delimiter)
				? ','
				: delimiter;
		// Newline must be valid: \r, \n, or \r\n
		this.newline =
			newline !== '\n' && newline !== '\r' && newline !== '\r\n'
				? '\n'
				: newline;
	}

	/** Sets the abort flag. */
	abort() {
		this.aborted = true;
	}

	parse(input: string): Parsed {
		const { preview, step } = this.config;
		const delim = this.delim;
		const newline = this.newline;
		const markQuoted = this.config.markQuoted === true;
		// Reads spaces after a delimiter before an opening quote (`1, "x,y"`) as the start of a quoted
		// field, when the field closes as a quoted one does; else the field is read as written, spaces
		// and quotes kept.
		const quoteAfterSpaces = this.config.quoteAfterSpaces === true;
		const positions = this.config.fieldPositions === true;
		const inputLen = input.length;
		const delimLen = delim.length;
		const newlineLen = newline.length;
		// eslint-disable-next-line @typescript-eslint/no-this-alias -- the loop's helpers read the abort flag a step sets
		const parser = this;

		// Establish starting state
		let cursor = 0;
		let data: QuotedRow[] = [];
		let errors: ParseError[] = [];
		let row: QuotedRow = [];
		let lastCursor = 0;

		/** Marks the field about to be pushed as quoted, when asked to (markQuoted). */
		const quoted = () => {
			if (markQuoted) (row.quoted ??= []).push(row.length);
		};

		/** Holds where the field being read starts, spaces before an opening quote included. */
		let fieldStart = 0;
		/** Records where the field about to be pushed sits, up to `end`, when asked to (fieldPositions). */
		const place = (end: number) => {
			if (positions) (row.ranges ??= []).push(fieldStart, end);
		};

		const pushRow = (r: QuotedRow) => {
			data.push(r);
			lastCursor = cursor;
		};

		/** Splits a line without quotes at the delimiter, its fields placed from `start` when asked to. */
		const split = (line: string, start: number): QuotedRow => {
			const cells: QuotedRow = line.split(delim);
			if (positions) {
				const ranges: number[] = [];
				let at = start;
				for (const cell of cells) {
					ranges.push(at, at + cell.length);
					at += cell.length + delimLen;
				}
				cells.ranges = ranges;
			}
			return cells;
		};

		/** Returns an object with the results, errors, and meta. */
		const returnable = (stopped?: boolean): Parsed => ({
			data,
			errors,
			meta: {
				delimiter: delim,
				linebreak: newline,
				aborted: parser.aborted,
				truncated: !!stopped,
				cursor: lastCursor
			}
		});

		/** Executes the step and resets data & errors. */
		const doStep = () => {
			step!(returnable());
			data = [];
			errors = [];
		};

		if (!input) return returnable();

		if (!input.includes(QUOTE)) {
			// Line by line, so a preview (the delimiter guess's ten rows among them) reads
			// only the lines it returns.
			for (let i = 0, lineStart = 0; lineStart <= input.length; i++) {
				const lineEnd = input.indexOf(newline, lineStart);
				const isLastRow = lineEnd === -1;
				const line = input.substring(
					lineStart,
					isLastRow ? input.length : lineEnd
				);
				const start = lineStart;
				lineStart = isLastRow ? input.length + 1 : lineEnd + newline.length;
				cursor += line.length;
				if (!isLastRow) cursor += newline.length;
				if (step) {
					data = [];
					pushRow(split(line, start));
					doStep();
					if (this.aborted) return returnable();
				} else pushRow(split(line, start));
				if (preview && i >= preview) {
					data = data.slice(0, preview);
					return returnable(true);
				}
			}
			return returnable();
		}

		let nextDelim = input.indexOf(delim, cursor);
		let nextNewline = input.indexOf(newline, cursor);
		let quoteSearch = input.indexOf(QUOTE, cursor);

		/**
		 * Checks if there are extra spaces after closing quote and given index without any text.
		 * If yes, returns the number of spaces.
		 */
		const extraSpaces = (index: number) => {
			let spaceLength = 0;
			if (index !== -1) {
				const between = input.substring(quoteSearch + 1, index);
				if (between && between.trimStart() === '') spaceLength = between.length;
			}
			return spaceLength;
		};

		/**
		 * Appends the current row to the results. It sets the cursor to newCursor and finds the
		 * nextNewline. The caller should take care to execute the step and check for preview and end
		 * parsing if necessary.
		 */
		const saveRow = (newCursor: number) => {
			cursor = newCursor;
			pushRow(row);
			row = [];
			nextNewline = input.indexOf(newline, cursor);
		};

		/** Appends the remaining input from cursor to the end into row, saves the row, calls step, and returns the results. */
		const finish = (value?: string) => {
			place(inputLen);
			row.push(value ?? input.substring(cursor));
			cursor = inputLen; // important in case parsing is paused
			pushRow(row);
			if (step) doStep();
			return returnable();
		};

		// Parser loop
		for (;;) {
			fieldStart = cursor;
			// A delimiter, spaces, then an opening quote: read from the quote on (quoteAfterSpaces).
			let spacedFrom = -1;
			// Keep the next delimiter and line break found before the spaces, for a field read as written:
			// searching again from each such field would take the square of a long line's length.
			let spacedDelim = -1;
			let spacedNewline = -1;
			if (quoteAfterSpaces && input[cursor] === ' ' && row.length > 0) {
				let spaceEnd = cursor + 1;
				while (input[spaceEnd] === ' ') spaceEnd++;
				if (input[spaceEnd] === QUOTE) {
					spacedFrom = cursor;
					spacedDelim = nextDelim;
					spacedNewline = nextNewline;
					cursor = spaceEnd;
				}
			}

			// Field has opening quote
			if (input[cursor] === QUOTE) {
				// Set when a field opened after spaces doesn't close as a quoted one: read it as written.
				let asWritten = false;

				// Start our search for the closing quote where the cursor is
				quoteSearch = cursor;

				// Skip the opening quote
				cursor++;

				for (;;) {
					// Find closing quote
					quoteSearch = input.indexOf(QUOTE, quoteSearch + 1);

					// No other quotes are found - no other delimiters
					if (quoteSearch === -1) {
						if (spacedFrom !== -1) {
							asWritten = true;
							break;
						}
						// No closing quote... what a pity
						errors.push({
							type: 'Quotes',
							code: 'MissingQuotes',
							message: 'Quoted field unterminated',
							row: data.length, // row has yet to be inserted
							index: cursor
						});
						quoted();
						return finish();
					}

					// Closing quote at EOF
					if (quoteSearch === inputLen - 1) {
						const value = input
							.substring(cursor, quoteSearch)
							.replace(DOUBLED_QUOTE, QUOTE);
						quoted();
						return finish(value);
					}

					// If this quote is escaped, it's part of the data; skip it
					if (input[quoteSearch + 1] === QUOTE) {
						quoteSearch++;
						// Ours: a quote the writer didn't double at the value's end, then the closing quote
						// (`"Smart Tv 43"";"4201"`). Read as an escaped quote, it would take the next field
						// or row into this one. A writer that doubles quotes writes `""`, the delimiter or a
						// line break, and a lone quote only where that quote closes the field (`""","` for
						// the value `",`): the delimiter, a line break or the end follows it. Where text
						// follows instead, that quote opens the next field: the second quote here closes
						// this one, and the first is the value's own.
						const after = quoteSearch + 1;
						let next = -1;
						if (input.startsWith(delim, after)) next = after + delimLen;
						else if (input.startsWith(newline, after))
							next = after + newlineLen;
						const opensText =
							next >= 0
							&& input[next] === QUOTE
							&& next + 1 < inputLen
							&& !'" \r\n'.includes(input[next + 1])
							&& !input.startsWith(delim, next + 1);
						if (!opensText) continue;
					}

					if (nextDelim !== -1 && nextDelim < quoteSearch + 1)
						nextDelim = input.indexOf(delim, quoteSearch + 1);
					if (nextNewline !== -1 && nextNewline < quoteSearch + 1)
						nextNewline = input.indexOf(newline, quoteSearch + 1);
					// Check up to nextDelim or nextNewline, whichever is closest
					const checkUpTo =
						nextNewline === -1 ? nextDelim : Math.min(nextDelim, nextNewline);
					const spacesBetweenQuoteAndDelimiter = extraSpaces(checkUpTo);

					// Closing quote followed by delimiter or 'unnecessary spaces + delimiter'
					if (
						input.startsWith(
							delim,
							quoteSearch + 1 + spacesBetweenQuoteAndDelimiter
						)
					) {
						quoted();
						place(quoteSearch + 1 + spacesBetweenQuoteAndDelimiter);
						row.push(
							input.substring(cursor, quoteSearch).replace(DOUBLED_QUOTE, QUOTE)
						);
						cursor =
							quoteSearch + 1 + spacesBetweenQuoteAndDelimiter + delimLen;

						// If char after following delimiter is not quoteChar, we find next quote char position
						if (
							input[quoteSearch + 1 + spacesBetweenQuoteAndDelimiter + delimLen]
							!== QUOTE
						)
							quoteSearch = input.indexOf(QUOTE, cursor);
						if (nextDelim !== -1 && nextDelim < cursor)
							nextDelim = input.indexOf(delim, cursor);
						if (nextNewline !== -1 && nextNewline < cursor)
							nextNewline = input.indexOf(newline, cursor);
						break;
					}

					const spacesBetweenQuoteAndNewLine = extraSpaces(nextNewline);

					// Closing quote followed by newline or 'unnecessary spaces + newLine'
					if (
						input.substring(
							quoteSearch + 1 + spacesBetweenQuoteAndNewLine,
							quoteSearch + 1 + spacesBetweenQuoteAndNewLine + newlineLen
						) === newline
					) {
						quoted();
						place(quoteSearch + 1 + spacesBetweenQuoteAndNewLine);
						row.push(
							input.substring(cursor, quoteSearch).replace(DOUBLED_QUOTE, QUOTE)
						);
						saveRow(
							quoteSearch + 1 + spacesBetweenQuoteAndNewLine + newlineLen
						);
						// Only search again if we skipped a delimiter in the quoted field.
						if (nextDelim !== -1 && nextDelim < cursor)
							nextDelim = input.indexOf(delim, cursor);
						quoteSearch = input.indexOf(QUOTE, cursor); // we search for first quote in next line

						if (step) {
							doStep();
							if (this.aborted) return returnable();
						}

						if (preview && data.length >= preview) return returnable(true);

						break;
					}

					// Closing quote followed by spaces up to the end of the text, a stray `\r` at the end among them
					// (from upstream PR mholt/PapaParse#1178)
					if (extraSpaces(inputLen)) {
						const value = input
							.substring(cursor, quoteSearch)
							.replace(DOUBLED_QUOTE, QUOTE);
						quoted();
						return finish(value);
					}

					// Checks for valid closing quotes are complete (escaped quotes or quote followed by
					// EOF/delimiter/newline) -- assume these quotes are part of an invalid text string
					if (spacedFrom !== -1) {
						asWritten = true;
						break;
					}
					errors.push({
						type: 'Quotes',
						code: 'InvalidQuotes',
						message: 'Trailing quote on quoted field is malformed',
						row: data.length, // row has yet to be inserted
						index: cursor
					});

					quoteSearch++;
					continue;
				}

				if (!asWritten) continue;
				cursor = spacedFrom;
				nextDelim = spacedDelim;
				nextNewline = spacedNewline;
			}

			// Next delimiter comes before next newline, so we've reached end of field
			if (nextDelim !== -1 && (nextDelim < nextNewline || nextNewline === -1)) {
				place(nextDelim);
				row.push(input.substring(cursor, nextDelim));
				cursor = nextDelim + delimLen;
				// we look for next delimiter char
				nextDelim = input.indexOf(delim, cursor);
				continue;
			}

			// End of row
			if (nextNewline !== -1) {
				place(nextNewline);
				row.push(input.substring(cursor, nextNewline));
				saveRow(nextNewline + newlineLen);

				if (step) {
					doStep();
					if (this.aborted) return returnable();
				}

				if (preview && data.length >= preview) return returnable(true);

				continue;
			}

			break;
		}

		return finish();
	}
}

/**
 * Parses CSV text into rows of fields. A byte order mark at its start is dropped; positions
 * (`meta.cursor`, an error's `index`) count from after it.
 */
function parse<T = QuotedRow>(
	input: string,
	config: ParseConfig<T> = {}
): ParseResult<T> {
	const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
	const { skipEmptyLines, preview, step } = config;
	const newline = config.newline || guessLineEndings(text);
	let delimiter = config.delimiter;
	let delimiterError = false;
	if (!delimiter) {
		delimiter = guessDelimiter(text, newline, skipEmptyLines);
		if (!delimiter) {
			delimiterError = true; // add error after parsing (otherwise it would be overwritten)
			delimiter = DEFAULT_DELIMITER;
		}
	}

	/** Adds the delimiter guess's failure to the first results that come out, and drops skipped rows. */
	const processResults = (results: Parsed) => {
		if (delimiterError) {
			results.errors.push({
				type: 'Delimiter',
				code: 'UndetectableDelimiter',
				message: `Unable to auto-detect delimiting character; defaulted to '${DEFAULT_DELIMITER}'`
			});
			delimiterError = false;
		}
		if (skipEmptyLines)
			results.data = results.data.filter((d) => !isSkipped(d, skipEmptyLines));
	};

	let stepCounter = 0;
	const handle: Parser = {
		abort() {
			core.abort();
		}
	};
	const core: CoreParser = new CoreParser({
		delimiter,
		newline,
		preview,
		markQuoted: config.markQuoted,
		quoteAfterSpaces: config.quoteAfterSpaces,
		fieldPositions: config.fieldPositions,
		step:
			step
			&& ((results) => {
				processResults(results);
				// It's possible that this line was empty and there's no row here after all
				if (results.data.length === 0) return;
				stepCounter += results.data.length;
				if (preview && stepCounter > preview) core.abort();
				else step({ ...results, data: results.data[0] as T }, handle);
			})
	});
	const results = core.parse(text);
	processResults(results);
	return results as unknown as ParseResult<T>;
}

const Papa = { parse };
export default Papa;
