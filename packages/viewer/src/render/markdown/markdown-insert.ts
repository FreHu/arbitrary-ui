// Offers markdown's blocks as they are written, in the field a markdown block opens in
// (live-markdown.ts): `[!` at a line's start lists GitHub's callout kinds, `/` at a line's start
// lists blocks to put down (a callout, a code block, a table, a task list), made from what follows
// the keyword (`/table id,name`, block-templates.ts). A pick writes the block's markdown, the
// cursor where its text goes: what is saved is still what is in the field.
import {
	autocompletion,
	type Completion,
	type CompletionContext,
	type CompletionResult
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { CalloutKind } from '@arbitrary-ui/core/infer/markdown/callouts';
import type { FilesBeside } from '../context';
import {
	BLOCKS,
	blockMarkdown,
	GITHUB_KINDS,
	type BlockKeyword,
	type ColumnName,
	type Written
} from './block-templates';
import { fold } from '@arbitrary-ui/core/infer/fold';

/** Holds the words the lists show: a callout's kind as the page titles it, and each block's name. */
export interface InsertNames {
	calloutTitle: (kind: CalloutKind) => string;
	codeBlock: string;
	table: string;
	taskList: string;
	/** Names the link that shows a file in its place (`/embed`). */
	embed: string;
	/** Names a new table's `n`th column where none was typed: `Column 1`. */
	column: ColumnName;
}

/**
 * Writes `text` over what was typed from `from` (the trigger included, `back` characters before
 * it), the cursor `cursor` characters into it, or selecting from there to `selectTo`.
 */
const writes =
	({ text, cursor, selectTo }: Written, back = 0): Completion['apply'] =>
	(view: EditorView, _c: Completion, from: number, to: number) => {
		const at = from - back;
		view.dispatch({
			changes: { from: at, to, insert: text },
			selection: { anchor: at + cursor, head: at + (selectTo ?? cursor) },
			userEvent: 'input.complete'
		});
	};

/** Writes a callout of `kind`, without its first `> ` where `quoted` (one is typed), the cursor on its first line of text. */
const callout = (
	kind: (typeof GITHUB_KINDS)[number],
	quoted: boolean
): Written => {
	const { text } = blockMarkdown(kind)!;
	const written = quoted ? text.slice(2) : text;
	return { text: written, cursor: written.length };
};

/** Matches `[!` at a line's start, in a quote or not, and the kind typed after it. */
const CALLOUT_START = /^(>[ \t]?)?\[!(\w*)$/;

/** Lists GitHub's callout kinds after `[!` at a line's start: a pick writes the callout, a quote if it wasn't one. */
function calloutKinds(names: InsertNames) {
	return (ctx: CompletionContext): CompletionResult | null => {
		const line = ctx.state.doc.lineAt(ctx.pos);
		const m = CALLOUT_START.exec(ctx.state.sliceDoc(line.from, ctx.pos));
		if (!m) return null;
		const quoted = !!m[1];
		return {
			from: line.from + (m[1]?.length ?? 0),
			options: GITHUB_KINDS.map((kind) => ({
				label: `[!${kind.toUpperCase()}]`,
				displayLabel: names.calloutTitle(kind),
				apply: writes(callout(kind, quoted))
			})),
			validFor: /^\[!\w*$/
		};
	};
}

/** Matches `/` at a line's start, the keyword typed after it, and what follows the keyword. */
const SLASH = /^\/(\p{L}*)(?:[ \t]+(.*))?$/u;

/**
 * Lists blocks to put down after `/` at a line's start, those whose keyword or name starts with
 * what is typed: the slash goes, the block's markdown takes its place. What follows the keyword
 * makes the block (block-templates.ts): `/table id,name`, `/code sql`.
 */
function blocks(names: InsertNames) {
	const own: Partial<Record<BlockKeyword, string>> = {
		code: names.codeBlock,
		table: names.table,
		task: names.taskList,
		embed: names.embed
	};
	const named = (keyword: BlockKeyword) =>
		own[keyword]
		?? names.calloutTitle(keyword as (typeof GITHUB_KINDS)[number]);
	return (ctx: CompletionContext): CompletionResult | null => {
		const line = ctx.state.doc.lineAt(ctx.pos);
		const m = SLASH.exec(ctx.state.sliceDoc(line.from, ctx.pos));
		if (!m) return null;
		const typed = fold(m[1]);
		const options = BLOCKS.flatMap((keyword, i): Completion[] => {
			const label = named(keyword);
			if (!keyword.startsWith(typed) && !fold(label).startsWith(typed))
				return [];
			const block = blockMarkdown(keyword, m[2], names.column);
			if (!block) return [];
			return [
				{
					label,
					// What it writes first, the argument in it: `| id | name |`, ```` ```sql ````.
					detail: block.text.split('\n', 1)[0].trimEnd(),
					apply: writes(block, 1),
					// In the order listed, not by name.
					boost: BLOCKS.length - i
				}
			];
		});
		// Filtered here: CodeMirror's filter stops at the space before an argument, and knows no keyword.
		return { from: line.from + 1, options, filter: false };
	};
}

/** Caps the files listed at once: typing narrows them. */
const MAX_LISTED = 50;

/**
 * Lists the files beside the document after `/embed ` (the keyword whole), those whose path holds
 * what is typed: a pick writes the link that shows it in place. The folder is read once per field.
 */
function embedFiles(names: InsertNames, files: FilesBeside) {
	let listed: Promise<string[]> | undefined;
	return async (ctx: CompletionContext): Promise<CompletionResult | null> => {
		const line = ctx.state.doc.lineAt(ctx.pos);
		const m = SLASH.exec(ctx.state.sliceDoc(line.from, ctx.pos));
		if (!m || m[1].toLowerCase() !== 'embed' || m[2] === undefined) return null;
		listed ??= files().catch(() => []);
		const typed = fold(m[2].trim());
		const paths = (await listed)
			.filter((p) => fold(p).includes(typed))
			.slice(0, MAX_LISTED);
		if (!paths.length) return null;
		return {
			from: line.from + 1,
			options: paths.map((path, i) => ({
				label: path,
				detail: names.embed,
				apply: writes(blockMarkdown('embed', path)!, 1),
				boost: paths.length - i
			})),
			filter: false
		};
	};
}

/**
 * Offers callouts after `[!` and blocks after `/`, each at a line's start, as the field is typed in;
 * after `/embed `, the files beside the document where the host lists them (`files`).
 */
export const markdownInsert = (
	names: InsertNames,
	files?: FilesBeside
): Extension =>
	autocompletion({
		override: [
			calloutKinds(names),
			...(files ? [embedFiles(names, files)] : []),
			blocks(names)
		],
		icons: false,
		// Drawn as the page's other suggestion lists (blocks.css); live-markdown.ts' theme lets it.
		tooltipClass: () => 'listbox'
	});
