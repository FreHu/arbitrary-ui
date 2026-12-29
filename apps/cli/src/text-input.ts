// Reads text a command is given beside its data (options, CSS, a schema) from its bytes as the data file is
// read: a byte-order mark says the encoding and is no part of the text.
import { existsSync, readFileSync } from 'node:fs';
import { decodeBytes } from '@arbitrary-ui/core/input/decode';
import { untimed } from './time-limit';

/** Reads text from its bytes, in the encoding they are in. */
export const textIn = (bytes: Uint8Array): string => decodeBytes(bytes).text;

/** Reads a file's text; undefined where there is no file at `path`. */
export const textOf = (path: string): string | undefined =>
	existsSync(path) ? textIn(readFileSync(path)) : undefined;

/** Tells whether an argument is JSON written in place (`{…}`) rather than a file's name. */
export const writtenInPlace = (value: string) =>
	value.trimStart().startsWith('{');

/** Reads text from a file, stdin (`-`), or written in place when `inline` allows it. */
export function textArg(value: string | undefined, inline: boolean) {
	if (value === undefined) return undefined;
	if (value === '-') return textIn(untimed(() => readFileSync(0)));
	if (inline && writtenInPlace(value)) return value;
	return textIn(readFileSync(value));
}
