// HTTP status codes: which keys hold one, the tone its class reads in, and its reason phrase.
import statuses from 'statuses';
import type { Tone } from '../values';

const PHRASES: Readonly<Record<string, string | undefined>> = statuses.message;

/** Holds the words before a key's last `code` that make it an HTTP status: `statusCode`, `response_code`. */
const CODE_OF = new Set(['status', 'response', 'http']);

/**
 * Tells whether a key names an HTTP status: one ending in `status`, or in `code` after a word that
 * says whose (`statusCode`, `http_code`). A bare `code` is too loose: an area code runs 200–999, an
 * `error_code` is the app's own.
 */
export function namesHttpStatus(words: readonly string[]): boolean {
	const last = words.at(-1);
	if (last === 'status') return true;
	return last === 'code' && words.slice(0, -1).some((w) => CODE_OF.has(w));
}

/** Holds what an HTTP status shows: the tone of its class, and its reason phrase where it has one. */
export interface HttpStatus {
	tone: Tone;
	phrase: string | undefined;
}

/**
 * Reads `n` as an HTTP status under a key that names one (namesHttpStatus): a whole number from 100
 * to 599. Success reads good, a client's error a warning, a server's error bad, the rest neutral.
 */
export function httpStatusOf(
	words: readonly string[],
	n: number
): HttpStatus | undefined {
	if (!Number.isInteger(n) || n < 100 || n > 599 || !namesHttpStatus(words))
		return undefined;
	const tone: Tone = [undefined, 'neutral', 'good', 'neutral', 'warn', 'bad'][
		Math.floor(n / 100)
	] as Tone;
	return { tone, phrase: PHRASES[String(n)] };
}
