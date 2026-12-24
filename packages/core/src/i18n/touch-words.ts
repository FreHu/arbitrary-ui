// What the UI's words lose where the pointer is a finger (pointer: coarse): the keys they name, which
// a touch screen has none to press. Told from the catalog's message, before anything from a file is
// put into it, so a value in parentheses stays.

const CHORD = String.raw`(?:Ctrl|Alt|Shift)\+`;

/** Matches a key in parentheses: `(Ctrl+S)`, `(Shift+click heading)`, `(Esc)`, `(E)`, `({key})`. */
const IN_PARENTHESES = new RegExp(
	String.raw`\s*\((?:${CHORD}[^()]*|Esc|Enter|F\d{1,2}|[A-Z]|\{key\})\)`,
	'g'
);
/** Matches a later sentence that starts with a chord: "Ctrl+Z takes a change back." */
const SENTENCE = new RegExp(String.raw`(?<=\.)\s+${CHORD}\S[^.]*\.`, 'g');
/** Matches a last facet about Esc: "Applies on close or Enter · Esc cancels". */
const ESC_FACET = /\s*·\s*Esc\b[^·{}]*$/;

/** Returns `message` without the keyboard shortcuts it names. */
export const withoutKeys = (message: string): string =>
	message
		.replace(IN_PARENTHESES, '')
		.replace(SENTENCE, '')
		.replace(ESC_FACET, '');

const finger =
	typeof matchMedia === 'function'
		? matchMedia('(pointer: coarse)')
		: undefined;

/** Tells whether the pointer is a finger, as the styles' `(pointer: coarse)` does. */
export const touchPointer = (): boolean => !!finger?.matches;
