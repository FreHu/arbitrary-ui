// Declares the part of papaparse core uses: parsing a string. @types/papaparse declares the whole library,
// and its Node stream API brings Node's globals into every program that includes core.
declare module 'papaparse' {
	interface Meta {
		/** Holds the delimiter used, given or guessed. */
		delimiter: string;
		/** Holds where parsing stopped, in characters. */
		cursor: number;
		/** Tells whether `preview` stopped parsing before the end of the input. */
		truncated: boolean;
	}

	interface Parser {
		abort(): void;
	}

	interface ParseConfig<T> {
		/** Sets the delimiter; unset, it is guessed from the input. */
		delimiter?: string;
		skipEmptyLines?: boolean | 'greedy';
		/** Sets the line ending, `\n`, `\r\n` or `\r`; unset, it is guessed from the input's first megabyte. */
		newline?: string;
		/** Limits the rows to parse. */
		preview?: number;
		/**
		 * Lists on each row with quoted fields their indexes, as `quoted` (QuotedRow). Added by the
		 * product's patch (`patches/papaparse+*.patch`).
		 */
		markQuoted?: boolean;
		/**
		 * Reads spaces before an opening quote (`1, "x,y"`) as the start of a quoted field, when the field
		 * closes as a quoted one does; else as written. Added by the product's patch.
		 */
		quoteAfterSpaces?: boolean;
		/** Receives each row in turn; the result then holds no rows. */
		step?: (
			row: { data: T; errors: ParseError[]; meta: Meta },
			parser: Parser
		) => void;
	}

	/** Describes a problem found while parsing: `MissingQuotes` is a quoted field never closed. */
	interface ParseError {
		type: string;
		code: string;
		/** Holds the row it was found in, counted from 0. */
		row?: number;
		/** Holds where in the input it was found, in characters: for `MissingQuotes`, just past the field's opening quote. */
		index?: number;
	}

	/** Holds a row's cells, and the indexes of those written in quotes when `markQuoted` asked; none, no field. */
	export type QuotedRow = string[] & { quoted?: number[] };

	interface ParseResult<T> {
		data: T[];
		errors: ParseError[];
		meta: Meta;
	}

	const Papa: {
		parse<T>(input: string, config?: ParseConfig<T>): ParseResult<T>;
	};
	export default Papa;
}
