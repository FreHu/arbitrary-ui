// Remembers what a document holds as its file writes it, where its texts were read as numbers and dates
// (source-strings.ts): a schema describes the file. Imports nothing, as the schema check's worker loads it.
const WRITTEN = new WeakMap<object, unknown>();

/** Remembers that `read` was made from `written`. */
export const rememberTexts = (read: object, written: unknown) =>
	void WRITTEN.set(read, written);

/** Gives a document as its file writes it; one whose texts weren't read, itself. */
export const textsAsWritten = (value: unknown): unknown =>
	typeof value === 'object' && value !== null && WRITTEN.has(value)
		? WRITTEN.get(value)
		: value;
