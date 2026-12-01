// Colors a CSV's text by column, so you can tell which value lands in which column: each column in
// its own color, delimiters muted. A quoted field may hold delimiters and line breaks (RFC 4180).
import { StreamLanguage, type StringStream } from '@codemirror/language';
import { Tag, tags } from '@lezer/highlight';
import { delimiterOf } from '@arbitrary-ui/core/infer/formats/csv';

/** Holds a tag per column color; columns past the last take them again from the first. */
export const COLUMN_TAGS = Array.from({ length: 5 }, () => Tag.define());

interface CsvState {
	/** Counts the delimiters passed on this row: the column the next field is in. */
	column: number;
	/** Marks a quoted field still open at the end of a line: the next line goes on with it. */
	quoted: boolean;
	/** Holds the delimiter, guessed from the first line as the parser guesses it from the first rows. */
	delimiter?: string;
}

/** Reads a quoted field's text up to its closing quote; `""` is a quote inside it. Leaves `quoted` set when the line ends first. */
function readQuoted(stream: StringStream, state: CsvState) {
	while (!stream.eol()) {
		if (stream.next() !== '"') continue;
		if (stream.peek() === '"') stream.next();
		else {
			state.quoted = false;
			return;
		}
	}
}

export const csvLanguage = StreamLanguage.define<CsvState>({
	name: 'csv',
	startState: () => ({ column: 0, quoted: false }),
	copyState: (s) => ({ ...s }),
	token(stream, state) {
		state.delimiter ??= delimiterOf(stream.string) || ',';
		if (stream.sol() && !state.quoted) state.column = 0;
		const column = `column${state.column % COLUMN_TAGS.length}`;
		if (state.quoted) {
			readQuoted(stream, state);
			return column;
		}
		if (stream.eat(state.delimiter)) {
			state.column++;
			return 'delimiter';
		}
		if (stream.eat('"')) {
			state.quoted = true;
			readQuoted(stream, state);
		}
		// What follows a closing quote up to the delimiter is the same field, as a parser forgives it.
		while (!stream.eol() && stream.peek() !== state.delimiter) stream.next();
		return column;
	},
	tokenTable: {
		delimiter: tags.separator,
		...Object.fromEntries(COLUMN_TAGS.map((tag, i) => [`column${i}`, tag]))
	}
});
