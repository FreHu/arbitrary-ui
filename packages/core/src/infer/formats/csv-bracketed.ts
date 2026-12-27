import type { Path } from '../aui';
import { memoLong } from '../memo';
import {
	delimiterOf,
	headerNames,
	laidRow,
	rowBounds,
	tableText,
	walkRows,
	withoutTrailingBlanks,
	type LaidRow,
	type QuoteMark
} from './csv';

/**
 * Holds one `[Name]` section of a CSV written in them (bracketedOf): where its name's line and its
 * lines are, and what it reads as.
 */
export interface Bracketed {
	/** Names the section, numbered where a name is written again: `Data 2`. */
	key: string;
	/** Says where the `[Name]` line is, without its line break. */
	head: { start: number; end: number };
	/** Says where the section's text starts (past its name's line) and ends (before the next one's). */
	start: number;
	end: number;
	/**
	 * Says what the section reads as: a record of `name,value` lines, a list of one value a line, or a
	 * table whose first line is its header.
	 */
	kind: 'record' | 'list' | 'table';
	/** Holds the delimiter the file is read by, the same in every section. */
	delimiter: string;
	/** Holds each line that isn't blank: its cells up to the last filled one, and where it is; `mark` where a quote in it is out of place, counted in the whole text. */
	lines: { cells: string[]; row: LaidRow; mark?: QuoteMark }[];
}

/** Matches a section's line: its name in brackets, then nothing but empty cells. */
const SECTION_LINE = /^\s*\[([^\]]+)\][\s,;\t|]*$/;

/**
 * Finds the sections of a CSV written in `[Name]` sections, as Illumina's sample sheets are: `[Header]`
 * and `[Settings]` lines of a name and a value, `[Reads]` a value a line, `[Data]` a table. The text
 * must start with a section, and hold two at least; undefined otherwise, and then it reads as before.
 */
export const bracketedOf = memoLong((text: string): Bracketed[] | undefined => {
	const { input, skipped, sep } = tableText(text);
	const nl = input.indexOf('\n');
	if (!SECTION_LINE.test(input.slice(0, nl < 0 ? input.length : nl)))
		return undefined;
	const heads: { name: string; start: number; end: number; next: number }[] =
		[];
	for (let at = 0; at < input.length;) {
		const br = input.indexOf('\n', at);
		const next = br < 0 ? input.length : br + 1;
		const cut = br < 0 ? input.length : br;
		const end = input[cut - 1] === '\r' ? cut - 1 : cut;
		const name = SECTION_LINE.exec(input.slice(at, end))?.[1].trim();
		if (name) heads.push({ name, start: at, end, next });
		at = next;
	}
	if (heads.length < 2) return undefined;
	const delimiter = sep ?? delimiterOf(input);
	const { trimmed, started } = rowBounds(text);
	const seen = new Map<string, number>();
	return heads.map((h, i) => {
		const start = h.next + skipped;
		const end = (heads[i + 1]?.start ?? input.length) + skipped;
		const lines: Bracketed['lines'] = [];
		let previous = start;
		walkRows(
			text.slice(start, end),
			{ delimiter, skipEmptyLines: 'greedy' },
			{
				row: (cells, rowEnd, mark) => {
					const at = rowEnd + start;
					const filled = withoutTrailingBlanks(cells);
					if (filled.length)
						lines.push({
							cells: filled,
							row: laidRow(started(previous), trimmed(at), cells.ranges, start),
							...(mark && { mark: { ...mark, quote: mark.quote + start } })
						});
					previous = at;
				}
			}
		);
		const n = (seen.get(h.name) ?? 0) + 1;
		seen.set(h.name, n);
		return {
			key: n > 1 ? `${h.name} ${n}` : h.name,
			head: { start: h.start + skipped, end: h.end + skipped },
			start,
			end,
			kind: kindOf(lines.map((l) => l.cells)),
			delimiter,
			lines
		};
	});
});

/**
 * Tells what a section reads as, from its lines: one value each, a list; a name and a value each, a
 * record (none, an empty one); else a table.
 */
function kindOf(lines: string[][]): Bracketed['kind'] {
	if (lines.length && lines.every((l) => l.length === 1)) return 'list';
	return lines.every((l) => l.length <= 2 && !!l[0]?.trim())
		? 'record'
		: 'table';
}

/** Names a record section's lines, numbered where a name is written twice (headerNames). */
export const recordNames = (section: Bracketed) =>
	headerNames(section.lines.map((l) => l.cells[0]));

/**
 * Finds where a path leads in a CSV of sections: a section's line or a line of it, with whether the
 * value alone is there; or a table section and the path inside its text.
 */
export function bracketedPath(
	sections: Bracketed[],
	path: Path
):
	| { range: { start: number; end: number }; exact: boolean }
	| { section: Bracketed; inner: Path }
	| undefined {
	const section = sections.find((s) => s.key === path[0]);
	if (!section) return undefined;
	if (path.length === 1)
		return {
			range: { start: section.head.start, end: section.end },
			exact: false
		};
	if (section.kind === 'table') return { section, inner: path.slice(1) };
	const i =
		section.kind === 'list'
			? Number(path[1])
			: recordNames(section).indexOf(String(path[1]));
	const line = section.lines[i];
	if (!line) return undefined;
	// The value's own field: a list's first, a record's second.
	const field = line.row.fields[section.kind === 'list' ? 0 : 1];
	return field && path.length === 2
		? { range: field, exact: true }
		: { range: { start: line.row.start, end: line.row.end }, exact: false };
}

/** Finds the path of what is at `offset` in a CSV of sections, or the table section and the offset in its text. */
export function bracketedPathAt(
	sections: Bracketed[],
	offset: number
): Path | { section: Bracketed; offset: number } {
	// The last section whose name's line starts at or before the offset: each runs to the next one's.
	const section = sections.findLast((s) => offset >= s.head.start);
	if (!section) return [];
	if (offset <= section.head.end) return [section.key];
	if (section.kind === 'table')
		return { section, offset: offset - section.start };
	const i = section.lines.findIndex(
		(l) => offset >= l.row.start && offset <= l.row.end
	);
	if (i < 0) return [section.key];
	return [section.key, section.kind === 'list' ? i : recordNames(section)[i]];
}
