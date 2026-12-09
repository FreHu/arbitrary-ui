// Matches a file name against the patterns an aui file's entries name their files by: `*` stands for
// any run of characters, `?` for one, and everything else for itself. A pattern names files in one
// folder, so it has no `/` and no `**`. Letter case doesn't count, as on Windows and macOS.

/** Holds what `*` and `?` stand for in a regular expression. */
const WILDCARDS: Record<string, string> = { '*': '.*', '?': '.' };

/** Turns a file name pattern into a regular expression that matches a whole name. */
function patternRegex(pattern: string): RegExp {
	const body = [...pattern]
		.map((c) => WILDCARDS[c] ?? c.replace(/[.+^${}()|[\]\\]/g, '\\$&'))
		.join('');
	return new RegExp(`^${body}$`, 'iu');
}

/** Tells whether `name` matches any of `patterns`. */
export function matchesName(
	patterns: readonly string[],
	name: string
): boolean {
	return patterns.some((p) => patternRegex(p).test(name));
}

/** Tells whether a pattern can name files at all: not empty, and no folder in it. */
export const isNamePattern = (pattern: string) =>
	pattern.trim() !== '' && !/[/\\]/.test(pattern);
