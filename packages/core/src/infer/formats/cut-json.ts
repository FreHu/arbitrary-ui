import {
	createScanner,
	getLocation,
	parse,
	type ParseError
} from 'jsonc-parser';
import { ScanErrors, Token, TRIVIA } from './json-tokens';
import { memoLong } from '../memo';

/** Holds JSON that stopped partway, closed where it stopped so it shows. */
export interface CutJson {
	value: object;
	/**
	 * Gives the value the cut fell inside (a string or number that may have run on), by its path from
	 * the top: `[0, 'quote']`. None when the cut fell between values.
	 */
	cutAt?: (string | number)[];
}

/** Matches an ellipsis where a tool cut the text short: `…` or `...`. */
export const CUT_SHORT = /(?:…|\.\.\.)\s*$/;
/** Limits repair to longer text: shorter cut-off JSON shows more truly as the text it is. */
const MIN_LENGTH = 32;
/** Repairing or decoding megabytes on every render isn't worth it for a guess. */
export const MAX_GUESS_LENGTH = 1024 * 1024;

/**
 * Closes JSON cut short (a query's `left(json, 700)`, a log line clipped to its width) where it
 * stops: an unfinished string or number kept as far as it goes, a key without its value
 * dropped, the open objects and lists closed. Only when every fault lies at the end: JSON broken
 * earlier, or text that only starts like JSON, gives undefined.
 */
export const repairCutJson = memoLong((s: string): CutJson | undefined => {
	// Never valid JSON, so it goes.
	const text = s.trim().replace(CUT_SHORT, '');
	if (text.length < MIN_LENGTH || text.length > MAX_GUESS_LENGTH)
		return undefined;
	if (text[0] !== '{' && text[0] !== '[') return undefined;

	const scanner = createScanner(text, true);
	let last = {
		kind: Token.EOF,
		offset: 0,
		error: ScanErrors.None
	};
	for (let kind = scanner.scan(); kind !== Token.EOF; kind = scanner.scan())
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
		(last.kind === Token.String
			&& last.error === ScanErrors.UnexpectedEndOfString)
		|| last.kind === Token.Number;
	if (!runsOn) return { value };
	const where = getLocation(text, text.length);
	return where.isAtPropertyKey ? { value } : { value, cutAt: where.path };
});
