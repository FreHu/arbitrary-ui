// Says warnings on stderr, apart from what a command gives on stdout. Every read of a data file says what
// it found wrong in the file through here, so a command gets those warnings by reading.
import {
	fileWarnings,
	type FileRead
} from '@arbitrary-ui/core/input/file-warnings';
import { namedLeftOut } from '@arbitrary-ui/core/infer/left-out';

export const warn = (warnings: readonly string[]) => {
	for (const w of warnings) console.error(`warning: ${w}`);
};

/** Names at most this many of the linked files in a page. */
const LINKED_NAMED = 5;

/** Says which files a page holds because its document links to them: no mistake, and seen nowhere on the page. */
export function sayLinked(linked: readonly string[]) {
	if (linked.length) console.error(linkedLine(linked));
}

/** Words the linked files in a page, in one line. */
export const linkedLine = (linked: readonly string[]) =>
	`Also in the page, ${linked.length === 1 ? 'a linked file' : `${linked.length} linked files`}: ${namedLeftOut([...linked], LINKED_NAMED)}.`;

/** Says what reading the file called `name` found wrong in it, and gives the lines for a JSON list. */
export function sayFileWarnings(
	name: string,
	read: FileRead,
	locale?: string
): string[] {
	const lines = fileWarnings(name, read, locale);
	warn(lines);
	return lines;
}
