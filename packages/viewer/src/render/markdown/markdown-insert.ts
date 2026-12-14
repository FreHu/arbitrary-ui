// Offers markdown's blocks as they are written, in the field a markdown block opens in
// (live-markdown.ts): `[!` at a line's start lists GitHub's callout kinds, `/` at a line's start
// lists blocks to put down (a callout, a code block, a table, a task list). A pick writes the
// block's markdown, the cursor where its text goes: what is saved is still what is in the field.
import {
	autocompletion,
	type Completion,
	type CompletionContext,
	type CompletionResult
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { CalloutKind } from '@arbitrary-ui/core/infer/markdown/callouts';

/** Lists the callout kinds GitHub draws (its alerts), in the order it lists them. */
export const GITHUB_KINDS = [
	'note',
	'tip',
	'important',
	'warning',
	'caution'
] as const;

/** Holds the words the lists show: a callout's kind as the page titles it, and each block's name. */
export interface InsertNames {
	calloutTitle: (kind: CalloutKind) => string;
	codeBlock: string;
	table: string;
	taskList: string;
}

/**
 * Writes `text` over what was typed from `from` (the trigger included), the cursor `cursor`
 * characters into it.
 */
const writes =
	(text: string, cursor: number, back = 0): Completion['apply'] =>
	(view: EditorView, _c: Completion, from: number, to: number) => {
		view.dispatch({
			changes: { from: from - back, to, insert: text },
			selection: { anchor: from - back + cursor },
			userEvent: 'input.complete'
		});
	};

/** Writes a callout of `kind` (`> ` before it where `quoted` is false), the cursor on its first line of text. */
const callout = (kind: string, quoted: boolean) => {
	const text = `${quoted ? '' : '> '}[!${kind.toUpperCase()}]\n> `;
	return { text, cursor: text.length };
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
			options: GITHUB_KINDS.map((kind) => {
				const { text, cursor } = callout(kind, quoted);
				return {
					label: `[!${kind.toUpperCase()}]`,
					displayLabel: names.calloutTitle(kind),
					apply: writes(text, cursor)
				};
			}),
			validFor: /^\[!\w*$/
		};
	};
}

/** Lists blocks to put down after `/` at a line's start: the slash goes, the block's markdown takes its place. */
function blocks(names: InsertNames) {
	const table = '|  |  |\n| --- | --- |\n|  |  |';
	const listed: Completion[] = [
		...GITHUB_KINDS.map((kind) => {
			const { text, cursor } = callout(kind, false);
			return {
				label: names.calloutTitle(kind),
				detail: `> [!${kind.toUpperCase()}]`,
				apply: writes(text, cursor, 1)
			};
		}),
		{
			label: names.codeBlock,
			detail: '```',
			// The cursor on the code's line: the fence's language is a field over it (CodeLanguage).
			apply: writes('```\n\n```', 4, 1)
		},
		{
			label: names.table,
			detail: '| --- |',
			apply: writes(table, 2, 1)
		},
		{
			label: names.taskList,
			detail: '- [ ]',
			apply: writes('- [ ] ', 6, 1)
		}
	];
	// In the order listed, not by name: CodeMirror sorts what scores the same by its label.
	const options = listed.map((o, i) => ({ ...o, boost: listed.length - i }));
	return (ctx: CompletionContext): CompletionResult | null => {
		const line = ctx.state.doc.lineAt(ctx.pos);
		const m = /^\/(\w*)$/.exec(ctx.state.sliceDoc(line.from, ctx.pos));
		if (!m) return null;
		return { from: line.from + 1, options, validFor: /^\w*$/ };
	};
}

/** Offers callouts after `[!` and blocks after `/`, each at a line's start, as the field is typed in. */
export const markdownInsert = (names: InsertNames): Extension =>
	autocompletion({
		override: [calloutKinds(names), blocks(names)],
		icons: false
	});
