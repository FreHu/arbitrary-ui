// The part of papaparse core uses: parsing a string. @types/papaparse declares the whole library,
// and its Node stream API brings Node's globals into every program that includes core.
declare module 'papaparse' {
	interface Meta {
		/** The delimiter used, given or guessed. */
		delimiter: string;
		/** Where parsing stopped, in characters. */
		cursor: number;
		/** Stopped by `preview` before the end of the input. */
		truncated: boolean;
	}

	interface Parser {
		abort(): void;
	}

	interface ParseConfig<T> {
		/** Unset, guessed from the input. */
		delimiter?: string;
		skipEmptyLines?: boolean | 'greedy';
		/** Rows to parse at most. */
		preview?: number;
		/** Called with each row in turn; the result then holds no rows. */
		step?: (row: { data: T; meta: Meta }, parser: Parser) => void;
	}

	interface ParseResult<T> {
		data: T[];
		meta: Meta;
	}

	const Papa: {
		parse<T>(input: string, config?: ParseConfig<T>): ParseResult<T>;
	};
	export default Papa;
}
