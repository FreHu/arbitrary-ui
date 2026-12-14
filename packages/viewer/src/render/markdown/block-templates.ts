// Writes the markdown of a block the `/` list puts down (markdown-insert.ts), from what was typed
// after its keyword: `/table id,name` names a table's columns, `/table 3x2` sizes it, `/code sql`
// gives a fence its language, `/warning Zone C is full` and `/task Call` give the first line,
// `/embed data/timings.csv` shows that file in place.
import { fileStem } from '@arbitrary-ui/core/input/file-name';

/** Lists the callout kinds GitHub draws (its alerts), in the order it lists them. */
export const GITHUB_KINDS = [
	'note',
	'tip',
	'important',
	'warning',
	'caution'
] as const;

/** Lists each block's keyword, typed after `/` in any language: GitHub's callouts, then the rest. */
export const BLOCKS = [
	...GITHUB_KINDS,
	'code',
	'table',
	'task',
	'embed'
] as const;
export type BlockKeyword = (typeof BLOCKS)[number];

/** Holds a block's markdown and where in it the cursor goes, or what it selects, to type over. */
export interface Written {
	text: string;
	cursor: number;
	/** Holds where the selection ends, from `cursor`: a word written to be replaced. */
	selectTo?: number;
}

/** Names a table's `n`th column (from 1) where what was typed names none: `Column 1`, in the reader's words. */
export type ColumnName = (n: number) => string;

/** Caps a table's size: what is typed by mistake (`/table 300`) mustn't fill the field. */
const MAX_COLUMNS = 20;
const MAX_ROWS = 50;

/** Writes a table cell's text: a `|` in it is escaped, as it would end the cell. */
const cell = (text: string) => text.replaceAll('|', '\\|');

/**
 * Writes a table from what follows `/table`: column names split by commas, a size as columns ×
 * rows (`3x2`), a number of columns, or nothing for two. Columns no name was given for are named
 * by `column` (a table's view needs its headings), the first name selected to type over; named,
 * the cursor goes in the first row's first cell.
 */
function table(arg: string, column: ColumnName): Written | undefined {
	const size = /^(\d+)(?:\s*[x×*]\s*(\d+))?$/i.exec(arg);
	const given = size || !arg ? undefined : arg.split(',').map((n) => n.trim());
	if (given?.some((n) => !n)) return undefined;
	const columns = Math.min(
		given?.length ?? (size ? Number(size[1]) : 2),
		MAX_COLUMNS
	);
	const rows = Math.min(size?.[2] ? Number(size[2]) : 1, MAX_ROWS);
	if (columns < 1 || rows < 1) return undefined;
	const names =
		given ?? Array.from({ length: columns }, (_, i) => column(i + 1));
	const empty = `|${'  |'.repeat(columns)}`;
	const head = `| ${names.map(cell).join(' | ')} |`;
	const rule = `|${' --- |'.repeat(columns)}`;
	const text = [head, rule, ...Array<string>(rows).fill(empty)].join('\n');
	if (given) return { text, cursor: head.length + rule.length + 4 };
	return { text, cursor: 2, selectTo: 2 + cell(names[0]).length };
}

/**
 * Writes a link that shows the file `path` names in its place (core's markdown-embeds.ts: titled
 * `embed`, alone in its paragraph), its text the file's name without its extension. A path with a
 * space goes in `<…>`, as a link's address can't hold one bare. Without a path, the cursor goes
 * where one is typed.
 */
function embed(path: string): Written {
	if (!path) return { text: '[]( "embed")', cursor: 3 };
	const name = fileStem(path.slice(path.lastIndexOf('/') + 1));
	const address = /\s/.test(path) ? `<${path}>` : path;
	const text = `[${name.replace(/[[\]]/g, '\\$&')}](${address} "embed")`;
	return { text, cursor: text.length };
}

/**
 * Writes the block `keyword` names, `arg` what was typed after it; undefined where `arg` can't
 * make one (a table's column left without a name).
 */
export function blockMarkdown(
	keyword: BlockKeyword,
	arg = '',
	column: ColumnName = (n) => `Column ${n}`
): Written | undefined {
	const given = arg.trim();
	if (keyword === 'table') return table(given, column);
	if (keyword === 'embed') return embed(given);
	if (keyword === 'code') {
		// The language only: a fence's first word.
		const lang = given.split(/\s/, 1)[0];
		return { text: `\`\`\`${lang}\n\n\`\`\``, cursor: 4 + lang.length };
	}
	const text =
		keyword === 'task'
			? `- [ ] ${given}`
			: `> [!${keyword.toUpperCase()}]\n> ${given}`;
	return { text, cursor: text.length };
}
