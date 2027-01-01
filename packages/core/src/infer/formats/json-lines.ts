// Lays JSON lines out as the list of records they read as, each record where it stands in the text, for finding
// and changing a value in one (locate.ts, json-layout.ts). wire.ts reads their values, logs.ts those with broken lines.
import { parseTree, type Node, type ParseError } from 'jsonc-parser';

/** Matches guards some APIs put before JSON so a <script> tag can't run it: Google's `)]}'`, `for(;;);`, `while(1);`. */
export const GUARD =
	/^\s*(?:\)\]\}'|for\s*\(\s*;\s*;\s*\)\s*;|while\s*\(\s*1\s*\)\s*;)/;
/** Matches a chunk size: hex in HTTP chunked encoding (Reddit), decimal in Google's batchexecute. */
export const SIZE = /^[0-9a-f]+$/i;

/** Gives a line's node, and all in it, at its place in the text, where the line starts at `by`. */
const movedBy = (
	{ type, value, offset, length, colonOffset, children }: Node,
	by: number
): Node => ({
	type,
	value,
	offset: offset + by,
	length,
	...(colonOffset !== undefined && { colonOffset: colonOffset + by }),
	...(children && { children: children.map((c) => movedBy(c, by)) })
});

/** Lays out the record on the line `line`, which starts at `start`: a line that is no whole object has nothing in it to change. */
function recordAt(line: string, start: number): Node {
	const errors: ParseError[] = [];
	// JSON alone, no comments: a line with one shows as its text once another line is broken.
	const node = parseTree(line, errors, { disallowComments: true });
	if (node?.type !== 'object' || errors.length)
		return { type: 'null', offset: start, length: line.length };
	return movedBy(node, start);
}

/**
 * Lays out JSON lines as a list with an item for each line that isn't blank, as they read: a record ends at `\n`, as
 * JSON Lines says. Undefined where lines and records count differently: after a guard, in HTTP chunks, and with a
 * bare `\r`, which ends a line in a log read for its broken lines (lines.ts).
 */
export function jsonLinesTree(text: string): Node | undefined {
	if (GUARD.test(text) || /\r(?!\n)/.test(text)) return undefined;
	const children: Node[] = [];
	for (let start = 0; start <= text.length;) {
		const next = text.indexOf('\n', start);
		const end = next < 0 ? text.length : next;
		const line = text.slice(start, end);
		const record = line.trim();
		if (record) {
			if (!children.length && SIZE.test(record)) return undefined;
			children.push(recordAt(record, start + line.indexOf(record)));
		}
		start = end + 1;
	}
	return { type: 'array', offset: 0, length: text.length, children };
}
