// Writes the markdown of a block the `/` list puts down (markdown-insert.ts), from what was typed
// after its keyword: `/table id,name` names a table's columns, `/table 3x2` sizes it, `/code sql`
// gives a fence its language, `/warning Zone C is full` and `/task Call` give the first line.

/** Lists the callout kinds GitHub draws (its alerts), in the order it lists them. */
export const GITHUB_KINDS = [
	'note',
	'tip',
	'important',
	'warning',
	'caution'
] as const;

/** Lists each block's keyword, typed after `/` in any language: GitHub's callouts, then the rest. */
export const BLOCKS = [...GITHUB_KINDS, 'code', 'table', 'task'] as const;
export type BlockKeyword = (typeof BLOCKS)[number];

/** Holds a block's markdown and where in it the cursor goes. */
export interface Written {
	text: string;
	cursor: number;
}

/** Caps a table's size: what is typed by mistake (`/table 300`) mustn't fill the field. */
const MAX_COLUMNS = 20;
const MAX_ROWS = 50;

/** Writes a table cell's text: a `|` in it is escaped, as it would end the cell. */
const cell = (text: string) => text.replaceAll('|', '\\|');

/**
 * Writes a table from what follows `/table`: column names split by commas, a size as columns ×
 * rows (`3x2`), a number of columns, or nothing for two. The cursor goes in the first cell to fill:
 * the first row's where the columns are named, else the first heading's.
 */
function table(arg: string): Written | undefined {
	const size = /^(\d+)(?:\s*[x×*]\s*(\d+))?$/i.exec(arg);
	const names = size || !arg ? undefined : arg.split(',').map((n) => n.trim());
	if (names?.some((n) => !n)) return undefined;
	const columns = Math.min(
		names?.length ?? (size ? Number(size[1]) : 2),
		MAX_COLUMNS
	);
	const rows = Math.min(size?.[2] ? Number(size[2]) : 1, MAX_ROWS);
	if (columns < 1 || rows < 1) return undefined;
	const empty = `|${'  |'.repeat(columns)}`;
	const head = names ? `| ${names.map(cell).join(' | ')} |` : empty;
	const rule = `|${' --- |'.repeat(columns)}`;
	const text = [head, rule, ...Array<string>(rows).fill(empty)].join('\n');
	return {
		text,
		cursor: names ? head.length + rule.length + 4 : 2
	};
}

/**
 * Writes the block `keyword` names, `arg` what was typed after it; undefined where `arg` can't
 * make one (a table's column left without a name).
 */
export function blockMarkdown(
	keyword: BlockKeyword,
	arg = ''
): Written | undefined {
	const given = arg.trim();
	if (keyword === 'table') return table(given);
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
