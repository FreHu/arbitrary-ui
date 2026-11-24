// A file too complex to show: one whose parts repeat others into billions of entries (a YAML alias
// bomb), or that goes more levels deep, or loops back into itself more often, than a parser can follow.
// Nothing in such a file runs; it only uses up a program's memory or stack. The viewer shows its text
// and says so, in place of the parser's own words.

/** Says how a file is too complex: parts repeating others, or levels (or a loop) too deep to follow. */
export type Complexity = 'repeats' | 'nests';

/** Holds a parse that stopped because the file is too complex to show, and how. */
export class TooComplexError extends Error {
	readonly complexity: Complexity;
	constructor(complexity: Complexity, cause: unknown) {
		super(`The file is too complex to show (${complexity})`, { cause });
		this.name = 'TooComplexError';
		this.complexity = complexity;
	}
}

/**
 * Tells an error that means the file is too complex from any other, or returns undefined. The YAML
 * library throws a plain ReferenceError for its alias limit, so its message is all that says why. A
 * call stack that runs out is a RangeError in Chromium and Safari, an InternalError in Firefox.
 */
export function complexityOf(e: unknown): Complexity | undefined {
	if (e instanceof TooComplexError) return e.complexity;
	if (!(e instanceof Error)) return undefined;
	if (
		e instanceof ReferenceError
		&& e.message.startsWith('Excessive alias count')
	)
		return 'repeats';
	if (
		(e instanceof RangeError && /call stack/i.test(e.message))
		|| (e.name === 'InternalError' && /recursion/i.test(e.message))
	)
		return 'nests';
	return undefined;
}
