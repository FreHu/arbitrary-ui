// Says warnings on stderr, apart from what a command gives on stdout. Every read of a data file says what
// it found wrong in the file through here, so a command gets those warnings by reading.
import {
	fileWarnings,
	type FileRead
} from '@arbitrary-ui/core/input/file-warnings';

export const warn = (warnings: readonly string[]) => {
	for (const w of warnings) console.error(`warning: ${w}`);
};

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
