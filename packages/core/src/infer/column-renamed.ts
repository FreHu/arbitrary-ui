// Says what a rename of a column needs to know of the document for the aui file to follow it (aui-rename.ts): the names
// options reach the table by, and whether the column's names, old and new, are anywhere else in it.
import { queried } from './as-shown';
import type { Path } from './aui';
import type { Renamed } from './aui-rename';
import { valueAt } from './guards';
import { MarkdownDoc } from './markdown';
import { namesOfBlock } from './markdown/markdown-options';

/**
 * Tells whether `root` has a field called `name` anywhere but in the rows `own`. With `texts`, one that may be a field
 * counts too: a text that is its name (a list of pairs reads as an object), or a text that holds JSON with it.
 */
function named(
	root: unknown,
	name: string,
	own: unknown,
	texts: boolean
): boolean {
	const left: unknown[] = [root];
	while (left.length) {
		const v = left.pop();
		if (typeof v === 'string') {
			if (texts && (v === name || (/^\s*[[{]/.test(v) && v.includes(name))))
				return true;
			continue;
		}
		if (typeof v !== 'object' || v === null || v === own) continue;
		if (!Array.isArray(v) && Object.hasOwn(v, name)) return true;
		for (const child of Object.values(v)) left.push(child);
	}
	return false;
}

/** Lists what of the document options reach but the rows `own`: of a markdown file its data, and whether all of it is at hand. */
function dataOf(
	value: unknown,
	own: unknown
): { data: unknown; whole: boolean } {
	if (!(value instanceof MarkdownDoc)) return { data: value, whole: true };
	return {
		data: [
			value.frontMatter,
			...value.blocks.map((b) => {
				// A table may have columns and no rows yet.
				if (b.kind === 'table')
					return b.rows === own
						? undefined
						: [Object.fromEntries(b.names.map((n) => [n, null])), b.rows];
				return b.kind === 'data' ? b.value : undefined;
			})
		],
		// A file shown in the page is read apart.
		whole: !value.blocks.some((b) => b.kind === 'embed')
	};
}

/** Lists the fields a markdown file's data is held in: a bare key of one's name reaches all that is in it. */
const HOLDERS = new Set(['frontMatter', 'text', 'value', 'rows']);

/** Describes the rename of column `from` of the table at `table` in the document `value`, for the aui file to follow. */
export function columnRenamed(
	value: unknown,
	table: Path,
	from: string,
	to: string
): Renamed & { kind: 'column' } {
	const rows: unknown = valueAt(queried(value), table);
	const { data, whole } = dataOf(value, rows);
	return {
		kind: 'column',
		// A plain list: a host may send it on, which a proxy can't be.
		table: [...table],
		names:
			value instanceof MarkdownDoc && typeof table[1] === 'number'
				? namesOfBlock(value, table[1])
				: [],
		others: !whole || named(data, from, rows, true),
		taken:
			(value instanceof MarkdownDoc && HOLDERS.has(to))
			|| named(data, to, rows, false),
		from,
		to
	};
}
