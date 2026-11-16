import {
	createScanner,
	getLocation,
	parse,
	type ParseError,
	type ScanError,
	type SyntaxKind
} from 'jsonc-parser';
import { memoLong } from './memo';

/** JSON that stopped partway, closed where it stopped so it shows. */
export interface CutJson {
	value: object;
	/**
	 * The value the cut fell inside (a string or number that may have run on), by its path from
	 * the top: `[0, 'quote']`. None when the cut fell between values.
	 */
	cutAt?: (string | number)[];
}

/** jsonc-parser's const enums, which this build can't read from its declarations. */
const STRING_LITERAL = 10 as SyntaxKind;
const NUMERIC_LITERAL = 11 as SyntaxKind;
const EOF = 17 as SyntaxKind;
/** Comments, line breaks and whitespace. */
const TRIVIA = new Set([12, 13, 14, 15] as SyntaxKind[]);
const NO_ERROR = 0 as ScanError;
const UNEXPECTED_END_OF_STRING = 2 as ScanError;

/** An ellipsis that a tool put where it cut the text: never valid JSON, so it goes. */
const ELLIPSIS = /(?:…|\.\.\.)\s*$/;
/** Shorter cut-off JSON shows more truly as the text it is. */
const MIN_LENGTH = 32;
/** Repairing megabytes on every render isn't worth it for a guess. */
const MAX_LENGTH = 1024 * 1024;

/**
 * JSON cut short (a query's `left(json, 700)`, a log line clipped to its width), closed where it
 * stops: an unfinished string or number kept as far as it goes, a key without its value
 * dropped, the open objects and lists closed. Only when every fault lies at the end: JSON broken
 * earlier, or text that only starts like JSON, gives undefined.
 */
export const repairCutJson = memoLong((s: string): CutJson | undefined => {
	const text = s.trim().replace(ELLIPSIS, '');
	if (text.length < MIN_LENGTH || text.length > MAX_LENGTH) return undefined;
	if (text[0] !== '{' && text[0] !== '[') return undefined;

	const scanner = createScanner(text, true);
	let last = {
		kind: EOF,
		offset: 0,
		error: NO_ERROR
	};
	for (let kind = scanner.scan(); kind !== EOF; kind = scanner.scan())
		if (!TRIVIA.has(kind))
			last = {
				kind,
				offset: scanner.getTokenOffset(),
				error: scanner.getTokenError()
			};

	const errors: ParseError[] = [];
	const value: unknown = parse(text, errors, { disallowComments: true });
	if (errors.length === 0 || errors.some((e) => e.offset < last.offset))
		return undefined;
	if (typeof value !== 'object' || value === null) return undefined;

	const runsOn =
		(last.kind === STRING_LITERAL && last.error === UNEXPECTED_END_OF_STRING)
		|| last.kind === NUMERIC_LITERAL;
	if (!runsOn) return { value };
	const where = getLocation(text, text.length);
	return where.isAtPropertyKey ? { value } : { value, cutAt: where.path };
});
