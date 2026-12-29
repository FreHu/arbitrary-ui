// Edits a block of markdown as it reads: the text is the markdown, and its markup is drawn over it.
// Away from the cursor, `**` and `#` and a link's address hide and what they mark shows bold, as a
// heading, as a link; on the lines the cursor is on, they show to be changed. The text stays the
// one written, character for character: what is saved is what is typed. Loaded only when a block
// opens (ProseField), as CodeMirror is no small part of a page.
import {
	cursorLineDown,
	cursorLineUp,
	defaultKeymap,
	history,
	historyKeymap,
	isolateHistory
} from '@codemirror/commands';
import { currentCompletions, startCompletion } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import {
	deleteMarkupBackward,
	insertNewlineContinueMarkupCommand,
	markdownLanguage
} from '@codemirror/lang-markdown';
import {
	EditorSelection,
	EditorState,
	Facet,
	Prec,
	RangeSetBuilder,
	StateEffect,
	StateField,
	type Extension
} from '@codemirror/state';
import {
	Decoration,
	EditorView,
	keymap,
	placeholder,
	WidgetType,
	type DecorationSet
} from '@codemirror/view';
import {
	loadSyntax,
	MAX_COLORED,
	syntaxTokens
} from '@arbitrary-ui/core/infer/values/syntax';
import { TWINKLE_LANGUAGES } from '@arbitrary-ui/core/infer/values/twinkle-languages';
import { writtenTags } from '@arbitrary-ui/core/infer/markdown/written-tags';
import { calloutKind } from '@arbitrary-ui/core/infer/markdown/callouts';
import { GITHUB_KINDS } from './block-templates';
import {
	eraseBack,
	eraseForward,
	homeOf,
	moveItems,
	nestItems,
	nextItem,
	toggleTodos,
	typedBox,
	unnestItems,
	type ListKey
} from './list-keys';
import { intoText, drawLists } from './list-drawing';
import { pasteItems } from './list-paste';
import { ListText, type Selected } from './list-text';
import { markdownInsert, type InsertNames } from './markdown-insert';
import { emphasize, linkify } from './markdown-marks';
import { fenceComponentFor } from '../../plugins';
import type { FilesBeside } from '../context';
import { mount, unmount } from 'svelte';
import { inBackground } from '../in-background';
import CodeLanguagePicker from './CodeLanguage.svelte';

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>['resolve']>;

/**
 * Reads markdown as the files do: CommonMark with GFM's tables, strikethrough and tasks (and
 * subscript, superscript and emoji, which nothing here draws). CodeMirror's own markdown language,
 * so its Enter and Backspace, which continue and take off a list's or a quote's markup, act on it.
 */
const MARKDOWN = markdownLanguage;

/** Lists the marks that hide away from the cursor, what they mark showing as it reads instead. */
const HIDDEN = new Set([
	'EmphasisMark',
	'StrikethroughMark',
	'HeaderMark',
	'LinkMark',
	'URL',
	'LinkTitle'
]);

/** Gives each kind of span the class that draws it as it reads. */
const SPANS: Record<string, string> = {
	Emphasis: 'cm-lp-em',
	StrongEmphasis: 'cm-lp-strong',
	InlineCode: 'au-prose-code'
};

/** Lists what is written only to mark, drawn dimmer than the text where it shows. */
const DIMMED = new Set([
	...HIDDEN,
	'CodeMark',
	'Comment',
	'CommentBlock',
	'Entity',
	'HardBreak',
	'HorizontalRule',
	'HTMLTag',
	'LinkLabel',
	'ListMark',
	'ProcessingInstruction',
	'ProcessingInstructionBlock',
	'QuoteMark',
	'TableDelimiter',
	'TaskMarker'
]);

/** Names a character behind a backslash. */
const ESCAPED = new Set(['Escape']);

/** Matches the tags and comments of a block of HTML. */
const HTML_TAGS = /<!--[^]*?(?:-->|$)|<[/!?]?[a-z][^>]*>/gi;

/**
 * Matches a formula in a line of text, its opening dollars, what is in it and its closing ones, by GitHub's rule for
 * what stands beside them, as the page reads it (the math plugin's markdown-math.ts). An escaped character and a code
 * span match first, without groups: a dollar in either opens nothing.
 */
const FORMULAS =
	/\\[^]|(\$`+)([^`]+)(`+\$)|(?<!`)(`+)(?!`)[^]*?(?<!`)\4(?!`)|(?<![^\s(*_~`\])>])(?:(\$\$)([^$]+)(\$\$)|(\$)(?![\s$])((?:[^$`\\]|\\[^])*)(?<!\s)(\$))(?![\w])/g;
/** Lists the texts a formula can stand in. */
const TEXTS = /^(?:Paragraph|TableCell|(?:ATX|Setext)Heading\d)$/;

const hide = Decoration.replace({});
const dimmed = Decoration.mark({ class: 'au-prose-mark' });
const struck = Decoration.mark({ class: 'cm-lp-strike' });
const linked = Decoration.mark({ class: 'au-prose-link' });
const marks = Object.fromEntries(
	Object.entries(SPANS).map(([k, c]) => [k, Decoration.mark({ class: c })])
);
/** Keeps a mark per kind of colored piece of code: the page's own classes, so its colors. */
const syntaxMarks = new Map<string, Decoration>();
const syntaxMark = (kind: string) => {
	let mark = syntaxMarks.get(kind);
	if (!mark) {
		mark = Decoration.mark({ class: `au-syntax-${kind}` });
		syntaxMarks.set(kind, mark);
	}
	return mark;
};

const lines = {
	heading: (level: number) =>
		Decoration.line({ class: `cm-lp-h cm-lp-h${level}` }),
	code: Decoration.line({ class: 'cm-lp-pre' }),
	/** Sets code among other text off from it: a field of code alone is its box. */
	codeAmong: Decoration.line({ class: 'cm-lp-pre-among' }),
	codeTop: Decoration.line({ class: 'cm-lp-pre-top' }),
	codeBottom: Decoration.line({ class: 'cm-lp-pre-bottom' }),
	quote: Decoration.line({ class: 'cm-lp-quote' }),
	/** Draws a callout's line in the page's box of its kind (hooks.css, `.au-callout`). */
	callout: (kind: string, edge: string) =>
		Decoration.line({
			class: `au-callout cm-lp-callout${edge}`,
			attributes: { 'data-callout': kind }
		})
};
/** Matches the marks a quote's line starts with. */
const QUOTE_MARKS = /^ {0,3}(?:>[ \t]?)+/;
/** Draws a quote's `>` in the room the page has between its bar and its text; `inner` for one in another. */
const quoteMark = Decoration.mark({ class: 'cm-lp-quote-mark' });
const innerQuoteMark = Decoration.mark({
	class: 'cm-lp-quote-mark cm-lp-quote-inner'
});
/** Sets a quote's line in as the page does, `depth` quotes deep, its `marks` hanging in that room. */
const quoteLine = (depth: number, marks: boolean) => {
	const room = `calc(${depth} * 0.75rem + ${2 * (depth - 1)}px)`;
	return Decoration.line({
		attributes: {
			style: `padding-inline-start: ${room}${marks ? `; text-indent: calc(-1 * ${room})` : ''}`
		}
	});
};

const calloutTitle = Decoration.mark({ class: 'cm-lp-callout-title' });

/** Holds the field's words in the reader's language (FieldNames). */
const fieldNames = Facet.define<FieldNames, FieldNames>({
	combine: (v) =>
		v[0] ?? {
			done: 'Done',
			open: 'Not done',
			language: 'Language',
			calloutKind: 'Callout',
			calloutTitle: (kind) => kind,
			codeBlock: 'Code block',
			table: 'Table',
			taskList: 'Task list',
			embed: 'File shown in place',
			column: (n) => `Column ${n}`
		}
});

/** Holds the language of a field whose text is code, not markdown: front matter's. */
const codeLanguage = Facet.define<string, string | undefined>({
	combine: (v) => v[0]
});
/** Says the grammars that color code have loaded: the text is drawn anew. */
const grammarsLoaded = StateEffect.define<null>();

/** Tells whether a link names no address and no definition (`[TODO]`): the page shows it as written, but for a definition elsewhere in the file. */
const isBracketed = (link: SyntaxNode) =>
	link.name === 'Link'
	&& !link.getChild('URL')
	&& !link.getChild('LinkLabel')
	&& link.getChildren('LinkMark').length < 3;

/** Matches a callout's opening on a quote's first line: its `>`, its `[!type]` and its fold marker. */
const CALLOUT_LINE = /^>[ \t]?(\[!([a-z][\w-]*)\]([+-]?))/i;

/** Writes `kind` in the letter case `like` is written in: `WARNING`, `warning` or `Warning`. */
function inCaseOf(like: string, kind: string) {
	if (like === like.toUpperCase()) return kind.toUpperCase();
	if (like === like.toLowerCase()) return kind;
	return kind.charAt(0).toUpperCase() + kind.slice(1);
}

/**
 * Draws a callout's `[!type]` as the page draws its title: the kind's icon and name, in a list that
 * changes the kind. It offers GitHub's kinds; a type written otherwise (Obsidian's, the author's
 * own) stays offered as written. A kind picked is written over the type, in its letter case.
 */
class CalloutKind extends WidgetType {
	readonly type: string;
	/** Holds where the type starts, after `[!`. */
	readonly at: number;
	readonly names: FieldNames;
	constructor(type: string, at: number, names: FieldNames) {
		super();
		this.type = type;
		this.at = at;
		this.names = names;
	}
	eq(other: CalloutKind) {
		return other.type === this.type && other.at === this.at;
	}
	toDOM(view: EditorView) {
		const box = document.createElement('span');
		box.className = 'au-callout-title cm-lp-callout-kind';
		const pick = document.createElement('select');
		pick.setAttribute('aria-label', this.names.calloutKind);
		const lower = this.type.toLowerCase();
		const kinds: string[] = (GITHUB_KINDS as readonly string[]).includes(lower)
			? [...GITHUB_KINDS]
			: [this.type, ...GITHUB_KINDS];
		for (const kind of kinds) {
			const { kind: drawn, known } = calloutKind(kind);
			const option = new Option(
				known
					? this.names.calloutTitle(drawn)
					: kind.charAt(0).toUpperCase() + kind.slice(1),
				kind,
				false,
				kind.toLowerCase() === lower
			);
			option.className = 'au-callout-option';
			option.dataset.callout = drawn;
			pick.append(option);
		}
		// The keyboard stays with the list while it is open; picked, it goes back to the text.
		pick.addEventListener('change', () => {
			const to = inCaseOf(this.type, pick.value);
			if (to.toLowerCase() !== lower)
				view.dispatch({
					changes: {
						from: this.at,
						to: this.at + this.type.length,
						insert: to
					},
					annotations: isolateHistory.of('full'),
					userEvent: 'input.format'
				});
			view.focus();
		});
		box.append(pick);
		return box;
	}
	ignoreEvent() {
		return true;
	}
}

/**
 * Draws a task's `[ ]` or `[x]` as the box the page shows: a click ticks it or clears it in the text,
 * as typing the `x` would.
 */
class TaskBox extends WidgetType {
	readonly isMark = true;
	readonly done: boolean;
	/** Holds where its `[` is. */
	readonly at: number;
	readonly names: FieldNames;
	constructor(done: boolean, at: number, names: FieldNames) {
		super();
		this.done = done;
		this.at = at;
		this.names = names;
	}
	eq(other: TaskBox) {
		return other.done === this.done && other.at === this.at;
	}
	toDOM(view: EditorView) {
		const mark = document.createElement('span');
		mark.className = 'cm-lp-mark';
		const box = document.createElement('input');
		box.type = 'checkbox';
		box.className = 'cm-lp-task';
		mark.append(box);
		box.checked = this.done;
		box.setAttribute(
			'aria-label',
			this.done ? this.names.done : this.names.open
		);
		// The keyboard stays in the text, where the change is.
		mark.addEventListener('mousedown', (e) => e.preventDefault());
		// The whole margin is the box's: a box is smaller than a fingertip.
		mark.addEventListener('click', (e) => {
			e.preventDefault();
			view.dispatch({
				changes: {
					from: this.at + 1,
					to: this.at + 2,
					insert: this.done ? ' ' : 'x'
				}
			});
		});
		return mark;
	}
	ignoreEvent() {
		return true;
	}
}

/** Matches a fence's opening line: its indent, its fence, and the language its info string starts with. */
const FENCE_LINE = /^(\s*)(`{3,}|~{3,})([^\s`]*)/;

/** Lists the languages the page colors, offered for a code block's language (any may be typed). */
const LANGUAGES = [...TWINKLE_LANGUAGES].sort();

/**
 * Holds a field's words: a task's box ticked and not, a code block's language, a callout's kind, and
 * the blocks the `/` list puts down (InsertNames).
 */
export interface FieldNames extends InsertNames {
	done: string;
	open: string;
	language: string;
	/** Names the list that changes a callout's kind, for a screen reader. */
	calloutKind: string;
}

/**
 * Draws a code block's opening fence as its language, in a field that takes a name typed or picked
 * from those the page colors: changed, it is written over the fence's language. The backticks stay
 * in the text, out of sight.
 */
class CodeLanguage extends WidgetType {
	readonly lang: string;
	readonly names: FieldNames;
	constructor(lang: string, names: FieldNames) {
		super();
		this.lang = lang;
		this.names = names;
	}
	eq(other: CodeLanguage) {
		return other.lang === this.lang;
	}
	toDOM(view: EditorView) {
		const row = document.createElement('div');
		row.className = 'cm-lp-fence';
		let written = false;
		const write = (typed: string) => {
			// Once, and only while it is in the page: the change replaces this row, and taking the
			// field out of the page blurs it, which writes again, inside that update.
			if (written || !view.contentDOM.contains(row)) return;
			const to = typed.replace(/[\s`]/g, '');
			const line = view.state.doc.lineAt(view.posAtDOM(row));
			const m = FENCE_LINE.exec(line.text);
			if (!m || m[3] === to) return;
			const from = line.from + m[1].length + m[2].length;
			written = true;
			view.dispatch({
				changes: { from, to: from + m[3].length, insert: to },
				annotations: isolateHistory.of('full'),
				userEvent: 'input.format'
			});
		};
		pickers.set(
			row,
			mount(CodeLanguagePicker, {
				target: row,
				props: {
					lang: this.lang,
					label: this.names.language,
					languages: LANGUAGES,
					onwrite: write,
					ondone: () => view.focus()
				}
			})
		);
		return row;
	}
	destroy(dom: HTMLElement) {
		const picker = pickers.get(dom);
		if (picker) inBackground(unmount(picker));
	}
	ignoreEvent() {
		return true;
	}
}

/** Keeps the language picker mounted in each fence's row, to unmount with it. */
const pickers = new WeakMap<HTMLElement, Record<string, unknown>>();

/**
 * Draws the markdown as it reads: its spans styled, its headings sized, a task's box drawn, a code
 * block's fences as its language, and outside the lines the selection touches, the marks that say
 * so hidden.
 */
function decorations(state: EditorState): DecorationSet {
	const active = new Set<number>();
	for (const r of state.selection.ranges) {
		const first = state.doc.lineAt(r.from).number;
		const last = state.doc.lineAt(r.to).number;
		for (let n = first; n <= last; n++) active.add(n);
	}
	const onActive = (from: number, to: number) => {
		const a = state.doc.lineAt(from).number;
		const b = state.doc.lineAt(to).number;
		for (let n = a; n <= b; n++) if (active.has(n)) return true;
		return false;
	};
	/** Colors a fenced block's code as the page does (core's syntax.ts), where its language has a grammar. */
	const colored = (lang: string, at: number, code: string) => {
		if (code.length > MAX_COLORED) return;
		let pos = at;
		for (const token of syntaxTokens(code, lang) ?? []) {
			const end = pos + token.text.length;
			if (token.kind && end > pos)
				out.push({ from: pos, to: end, deco: syntaxMark(token.kind) });
			pos = end;
		}
	};
	const touched = (from: number, to: number) =>
		state.selection.ranges.some((r) => r.from <= to && r.to >= from);
	// Collected first, then sorted: a builder takes ranges in order only.
	const out: { from: number; to: number; deco: Decoration }[] = [];
	let lastDim: { from: number; to: number; deco: Decoration } | undefined;
	/** Dims a mark, as one piece with the mark just before it: the fewer pieces a line has, the faster it is typed in. */
	const dim = (from: number, to: number) => {
		if (to <= from) return;
		if (lastDim?.to === from) lastDim.to = to;
		else out.push((lastDim = { from, to, deco: dimmed }));
	};
	const lineClass = (from: number, to: number, deco: Decoration) => {
		for (let pos = from; pos <= to; pos = state.doc.lineAt(pos).to + 1) {
			const line = state.doc.lineAt(pos);
			out.push({ from: line.from, to: line.from, deco });
		}
	};
	/** Holds what is drawn as a whole, where nothing else is drawn: a callout's `[!type]`, an item's markup. */
	const claimed: { from: number; to: number }[] = [];
	/** Holds where each callout is, for its `>` to hide. */
	const callouts: { from: number; to: number }[] = [];
	const inCallout = (pos: number) =>
		callouts.some((c) => pos >= c.from && pos <= c.to);
	/**
	 * Draws the quote at `from`…`to` as a callout's box when its first line opens with `[!type]`, its
	 * type as the list of kinds away from the cursor, a title after it as the box's title. Tells
	 * whether it did.
	 */
	const callout = (from: number, to: number) => {
		const first = state.doc.lineAt(from);
		const m = CALLOUT_LINE.exec(state.sliceDoc(from, first.to));
		if (!m) return false;
		const { kind } = calloutKind(m[2]);
		const last = state.doc.lineAt(to);
		for (let n = first.number; n <= last.number; n++) {
			const line = state.doc.line(n);
			const edge =
				(n === first.number ? ' cm-lp-callout-top' : '')
				+ (n === last.number ? ' cm-lp-callout-bottom' : '');
			out.push({
				from: line.from,
				to: line.from,
				deco: lines.callout(kind, edge)
			});
		}
		callouts.push({ from, to });
		const markerFrom = from + m[0].length - m[1].length;
		const markerTo = from + m[0].length;
		const title = { from: markerTo, to: first.to };
		if (title.to > title.from) out.push({ ...title, deco: calloutTitle });
		if (!onActive(first.from, first.to)) {
			// The space after the marker goes with it: the title follows the kind's name.
			const to =
				state.doc.sliceString(markerTo, markerTo + 1) === ' '
					? markerTo + 1
					: markerTo;
			claimed.push({ from: markerFrom, to });
			out.push({
				from: markerFrom,
				to,
				deco: Decoration.replace({
					widget: new CalloutKind(m[2], markerFrom + 2, state.facet(fieldNames))
				})
			});
		} else {
			claimed.push({ from: markerFrom, to: markerTo });
			dim(markerFrom, markerTo);
		}
		return true;
	};
	/** Holds the formulas of the text being read, in order: what is in one is no markdown. */
	let formulas: { from: number; to: number }[] = [];
	const drawsMath = !!fenceComponentFor('math', { inline: true });
	/** Dims the dollars of the formulas in the text at `from`…`to`, where the page draws them. */
	const findFormulas = (from: number, to: number) => {
		formulas = [];
		if (!drawsMath) return;
		const text = state.sliceDoc(from, to);
		if (!text.includes('$')) return;
		for (const m of text.matchAll(FORMULAS)) {
			const open = m[1] ?? m[5] ?? m[8];
			if (!open) continue;
			const at = from + m.index;
			const end = at + m[0].length;
			formulas.push({ from: at, to: end });
			dim(at, at + open.length);
			dim(end - (m[3] ?? m[7] ?? m[10]).length, end);
		}
	};
	const inFormula = (from: number, to: number) => {
		while (formulas.length && formulas[0].to <= from) formulas.shift();
		return (
			!!formulas.length && from >= formulas[0].from && to <= formulas[0].to
		);
	};
	/** Draws a link's text as a link, its brackets and its address left to their own nodes. */
	const link = (node: SyntaxNode) => {
		const [open, close] = node.getChildren('LinkMark');
		if (close && close.from > open.to)
			out.push({ from: open.to, to: close.from, deco: linked });
	};
	/**
	 * Draws a footnote's mark (`[^1]`), or the start of its text (`[^1]:`); tells whether it was one. To the
	 * grammar it is a link.
	 */
	const footnote = (from: number, to: number) => {
		const m = /^\[\^([^\]\s]+)\]:?/.exec(state.sliceDoc(from, to));
		if (!m) return false;
		const label = from + 2;
		dim(from, label);
		out.push({ from: label, to: label + m[1].length, deco: linked });
		dim(label + m[1].length, from + m[0].length);
		return true;
	};
	let written: ReturnType<typeof writtenTags> | undefined;
	/** Tells whether the tag at a place is text in brackets (`<repository-url>`), as the page shows it. */
	const isText = (at: number) =>
		(written ??= writtenTags(state.doc.toString()))(at);
	const whole = state.facet(codeLanguage);
	if (whole !== undefined) {
		colored(whole, 0, state.doc.toString());
		return Decoration.set(out.map((d) => d.deco.range(d.from, d.to)));
	}
	/** Draws the quote at `from`…`to` with its text where the page has it; a callout hides its `>` away from the cursor. */
	const quote = (from: number, to: number, hides: boolean) => {
		let depth = 1;
		const last = state.doc.lineAt(to).number;
		for (let n = state.doc.lineAt(from).number; n <= last; n++) {
			const line = state.doc.line(n);
			const written = QUOTE_MARKS.exec(line.text)?.[0] ?? '';
			const at = [...written.matchAll(/>[ \t]?/g)];
			// A line without its marks goes on in the paragraph before it.
			if (at.length) depth = at.length;
			if (hides && !active.has(n)) continue;
			out.push({
				from: line.from,
				to: line.from,
				deco: quoteLine(depth, at.length > 0)
			});
			for (const [i, m] of at.entries())
				out.push({
					from: line.from + m.index,
					to: line.from + m.index + m[0].length,
					deco: i ? innerQuoteMark : quoteMark
				});
		}
	};
	const code = new Set<number>();
	syntaxTree(state).iterate({
		enter: (node) => {
			if (node.name !== 'FencedCode' && node.name !== 'CodeBlock')
				return undefined;
			for (let p = node.from; p <= node.to; p = state.doc.lineAt(p).to + 1)
				code.add(state.doc.lineAt(p).from);
			return false;
		}
	});
	const names = state.facet(fieldNames);
	for (const d of drawLists(
		state,
		(done, at) => new TaskBox(done, at, names),
		(from) => code.has(from)
	)) {
		out.push(d);
		if (d.to > d.from) claimed.push(d);
	}
	syntaxTree(state).iterate({
		enter: (node) => {
			const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(node.name);
			if (heading)
				lineClass(node.from, node.to, lines.heading(Number(heading[1])));
			else if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
				const first = state.doc.lineAt(node.from);
				const last = state.doc.lineAt(node.to);
				const fences = node.node.getChildren('CodeMark');
				// Its fences as its language, away from the cursor: out of reach of the arrows, they
				// show as written only where typing just made them.
				const opens =
					node.name === 'FencedCode' && !onActive(first.from, first.to);
				const closes =
					opens
					&& fences.length > 1
					&& last.number > first.number
					&& !onActive(last.from, last.to);
				if (opens)
					out.push({
						from: first.from,
						to: first.to,
						deco: Decoration.replace({
							block: true,
							widget: new CodeLanguage(
								FENCE_LINE.exec(first.text)?.[3] ?? '',
								state.facet(fieldNames)
							)
						})
					});
				if (closes)
					out.push({
						from: last.from,
						to: last.to,
						deco: Decoration.replace({ block: true })
					});
				if (!opens && fences.length) dim(node.from, first.to);
				if (!closes && fences.length > 1) dim(fences[1].from, fences[1].to);
				const from = opens ? first.to + 1 : node.from;
				const to = closes ? last.from - 1 : node.to;
				if (to >= from) {
					lineClass(from, to, lines.code);
					if (node.from > 0 || node.to < state.doc.length)
						lineClass(from, to, lines.codeAmong);
					// The page's code block's room above and below the code (blocks.css), so it stays
					// where it was, the language over the room above.
					lineClass(from, from, lines.codeTop);
					lineClass(to, to, lines.codeBottom);
				}
				const info = node.node.getChild('CodeInfo');
				const code = node.node.getChild('CodeText');
				if (info && code)
					colored(
						state.sliceDoc(info.from, info.to),
						code.from,
						state.sliceDoc(code.from, code.to)
					);
				// Code shows as written: nothing inside it is markup.
				return false;
			} else if (node.name === 'Blockquote') {
				const boxed = callout(node.from, node.to);
				if (!boxed) lineClass(node.from, node.to, lines.quote);
				if (node.node.parent?.name === 'Document')
					quote(node.from, node.to, boxed);
				if (boxed) return undefined;
			}
			// A callout's `[!type]` is the widget's: its brackets aren't a link's.
			if (claimed.some((c) => node.from >= c.from && node.to <= c.to))
				return false;
			if (inFormula(node.from, node.to)) return false;
			if (TEXTS.test(node.name)) findFormulas(node.from, node.to);
			// A callout's `>` hides away from the cursor, as its box says the same.
			if (
				node.name === 'QuoteMark'
				&& inCallout(node.from)
				&& !onActive(node.from, node.to)
			) {
				const to =
					state.doc.sliceString(node.to, node.to + 1) === ' '
						? node.to + 1
						: node.to;
				out.push({ from: node.from, to, deco: hide });
				return undefined;
			}
			// A task's box, as written only while the selection is on it.
			if (node.name === 'TaskMarker' && !touched(node.from, node.to)) {
				const done = /x/i.test(state.doc.sliceString(node.from, node.to));
				out.push({
					from: node.from,
					to: node.to,
					deco: Decoration.replace({
						widget: new TaskBox(done, node.from, state.facet(fieldNames))
					})
				});
				return undefined;
			}
			const mark = marks[node.name];
			if (mark && node.to > node.from)
				out.push({ from: node.from, to: node.to, deco: mark });
			switch (node.name) {
				case 'Link':
				case 'LinkReference':
					if (footnote(node.from, node.to)) return false;
					// It shows nowhere else: all of it stays in sight.
					if (node.name === 'LinkReference') {
						dim(node.from, node.to);
						return false;
					}
					if (node.name === 'Link' && !isBracketed(node.node)) link(node.node);
					return undefined;
				case 'Image':
					link(node.node);
					return undefined;
				case 'Strikethrough': {
					const [open, close] = node.node.getChildren('StrikethroughMark');
					if (close && close.from > open.to)
						out.push({ from: open.to, to: close.from, deco: struck });
					return undefined;
				}
				case 'HTMLBlock':
					for (const m of state
						.sliceDoc(node.from, node.to)
						.matchAll(HTML_TAGS))
						if (!isText(node.from + m.index))
							dim(node.from + m.index, node.from + m.index + m[0].length);
					return undefined;
			}
			// Of an escaped character, the backslash.
			if (ESCAPED.has(node.name)) dim(node.from, node.from + 1);
			if (!DIMMED.has(node.name)) return undefined;
			if (node.name === 'HTMLTag' && isText(node.from)) return undefined;
			const parent = node.node.parent!;
			if (node.name === 'LinkMark' && isBracketed(parent)) return undefined;
			// A bare address is the link's text.
			if (
				node.name === 'URL'
				&& !['Link', 'Image', 'LinkReference'].includes(parent.name)
			) {
				out.push({ from: node.from, to: node.to, deco: linked });
				return undefined;
			}
			if (!HIDDEN.has(node.name) || onActive(node.from, node.to)) {
				// A title goes with the address before it, the space between them too.
				const before = lastDim?.to ?? node.from;
				const joins =
					node.name === 'LinkTitle'
					&& before < node.from
					&& !state.sliceDoc(before, node.from).trim();
				dim(joins ? before : node.from, node.to);
				return undefined;
			}
			// A heading's `#` takes the space after it along.
			const to =
				node.name === 'HeaderMark'
				&& state.doc.sliceString(node.to, node.to + 1) === ' '
					? node.to + 1
					: node.to;
			if (to > node.from) out.push({ from: node.from, to, deco: hide });
			return undefined;
		}
	});
	out.sort(
		(a, b) =>
			a.from - b.from || a.deco.startSide - b.deco.startSide || a.to - b.to
	);
	const builder = new RangeSetBuilder<Decoration>();
	let hiddenTo = -1;
	for (const d of out) {
		// What replaces text may not overlap: a link's address inside a hidden link mark.
		if (d.deco.spec.widget || d.deco === hide) {
			if (d.from < hiddenTo) continue;
			hiddenTo = d.to;
		}
		builder.add(d.from, d.to, d.deco);
	}
	return builder.finish();
}

/** Holds an item's drawn markup together for the arrow keys: they step over it. */
const wholeMarks = EditorView.atomicRanges.of((view) =>
	view.state.field(livePreview).update({
		filter: (from, to, d) => to > from && d.spec.widget?.isMark === true
	})
);

// A state field, not a view plugin: only it may hide whole lines (a code block's fences).
const livePreview = StateField.define<DecorationSet>({
	create: (state) => decorations(state),
	update: (deco, tr) =>
		tr.docChanged
		|| tr.selection
		|| tr.effects.some((e) => e.is(grammarsLoaded))
			? decorations(tr.state)
			: deco,
	provide: (f) => EditorView.decorations.from(f)
});

/**
 * Makes the field read as the page does: its font and line height, the markup drawn. A theme, not
 * the viewer's CSS: CodeMirror's own styles sit outside the cascade layers, and would win over them.
 */
const reads = EditorView.theme({
	// No frame of its own: the text stays where the page had it (ProseField marks the field).
	'&': { color: 'inherit', background: 'transparent' },
	'&.cm-focused': { outline: 'none' },
	// Its lines wrap: nothing to scroll, and an item's long number may stand out into the margin.
	'.cm-scroller': {
		fontFamily: 'inherit',
		lineHeight: 'inherit',
		overflow: 'visible'
	},
	'.cm-content': { padding: '0', caretColor: 'var(--color-ink)' },
	// A line breaks where the page breaks it: a space at its end takes no room.
	'.cm-content.cm-lineWrapping': { whiteSpace: 'pre-wrap' },
	'.cm-line': { padding: '0' },
	'.cm-lp-h': { fontWeight: '600', lineHeight: '1.25' },
	'.cm-lp-h1': { fontSize: '1.6em' },
	'.cm-lp-h2': { fontSize: '1.3em' },
	'.cm-lp-h3': { fontSize: '1.1em' },
	'.cm-lp-strong': { fontWeight: '600' },
	'.cm-lp-em': { fontStyle: 'italic' },
	'.cm-lp-strike': { textDecoration: 'line-through' },
	'.cm-lp-pre': { fontFamily: 'var(--font-mono)' },
	'.cm-lp-pre-among': { background: 'var(--color-code-in-field)' },
	// A code block's lines in the page's code block's type and inset (blocks.css, `.code-block`).
	'.cm-line.cm-lp-pre': {
		paddingInline: '0.75rem',
		// Inline code's size within a block's (hooks.css), on the block's lines.
		fontSize: 'calc(0.9 * var(--text-xs))',
		lineHeight: 'calc(var(--text-xs) * var(--text-xs--line-height))'
	},
	'.cm-line.cm-lp-pre-top': {
		paddingTop: '0.75rem',
		borderStartStartRadius: 'var(--radius-lg)',
		borderStartEndRadius: 'var(--radius-lg)'
	},
	'.cm-line.cm-lp-pre-bottom': {
		paddingBottom: '0.75rem',
		borderEndStartRadius: 'var(--radius-lg)',
		borderEndEndRadius: 'var(--radius-lg)'
	},
	// A list as the page's (hooks.css): each mark in the margin its text is set in by.
	'.cm-line.cm-lp-item-next': { paddingTop: '0.125rem' },
	'.cm-line.cm-lp-gap': {
		height: '0.75em',
		lineHeight: '0.75em',
		fontSize: '0.75em'
	},
	'.cm-lp-item .cm-lp-mark': { width: 'var(--au-hangs)' },
	'.cm-lp-mark': {
		position: 'relative',
		display: 'inline-flex',
		justifyContent: 'flex-end',
		textIndent: '0',
		whiteSpace: 'pre'
	},
	'.cm-lp-dot': { verticalAlign: 'calc(0.5cap - 0.15625em)' },
	'.cm-lp-dot::before': {
		content: '""',
		width: '0.3125em',
		height: '0.3125em',
		marginInlineEnd: '0.6em',
		borderRadius: '50%',
		background: 'currentColor'
	},
	'.cm-lp-mark:has(.cm-lp-task)': { display: 'inline-block' },
	'.cm-lp-mark:has(.cm-lp-task)::before': {
		content: '""',
		position: 'absolute',
		insetBlock: '0',
		insetInline: '-0.3em 0'
	},
	'.cm-lp-task': {
		// Over the room around it that takes its clicks.
		position: 'relative',
		width: '0.875em',
		height: '0.875em',
		margin: '0',
		verticalAlign: 'calc(0.5cap - 0.4375em)'
	},
	// A code block's language (CodeLanguage.svelte), where its opening fence was: no line of its own.
	// Its picker lies over the code's top corner.
	'.cm-lp-fence': { position: 'relative', height: '0' },
	'.cm-lp-quote': {
		borderInlineStart: '2px solid var(--color-line)',
		color: 'var(--color-muted)'
	},
	'.cm-lp-quote-mark': {
		display: 'inline-block',
		width: '0.75rem',
		// Small enough to leave a space before the text.
		fontSize: '0.75em',
		lineHeight: '1',
		textIndent: '0',
		whiteSpace: 'pre'
	},
	'.cm-lp-quote-inner': { width: 'calc(0.75rem + 2px)' },
	// A callout's lines as one box: the page's box (hooks.css) gives each its color and border, and
	// only the first and last take its room above and below and its rounded corners.
	'.cm-line.cm-lp-callout': {
		paddingBlock: '0',
		paddingInline: '0.75rem',
		borderRadius: '0',
		margin: '0',
		color: 'var(--color-ink)'
	},
	'.cm-line.cm-lp-callout-top': {
		paddingTop: '0.5rem',
		borderStartEndRadius: 'var(--radius-lg)'
	},
	'.cm-line.cm-lp-callout-bottom': {
		paddingBottom: '0.5rem',
		borderEndEndRadius: 'var(--radius-lg)'
	},
	// Its parts are blocks on the page, with room between them (hooks.css), and a line's pieces here.
	'.cm-lp-callout > *': { marginBlock: '0' },
	// The room the page has under a callout's title.
	'.cm-line.cm-lp-callout-top:not(.cm-lp-callout-bottom)': {
		paddingBottom: '0.5rem'
	},
	'.cm-lp-callout-title': { color: 'var(--callout)', fontWeight: '600' },
	// The kind's icon and name, a list that looks like the title it stands for.
	'.cm-lp-callout-kind': {
		display: 'inline-flex',
		marginInlineEnd: '0.4em',
		verticalAlign: 'baseline'
	},
	'.cm-lp-callout-kind select': {
		minWidth: '0',
		minHeight: '0',
		padding: '0',
		border: 'none',
		borderRadius: 'var(--radius-sm)',
		background: 'transparent',
		color: 'inherit',
		font: 'inherit',
		cursor: 'pointer'
	},
	// The `[!` and `/` lists (markdown-insert.ts) take the page's suggestion list, blocks.css' `.listbox`,
	// as their box's class. CodeMirror's own rules sit outside any cascade layer, so they beat it: each
	// it sets is reverted here to the layers', the `.listbox` rule's.
	'.cm-tooltip.cm-tooltip-autocomplete': {
		border: 'revert-layer',
		backgroundColor: 'revert-layer',
		// The list inside scrolls, not the box.
		maxHeight: 'none',
		overflow: 'visible'
	},
	// As specific as CodeMirror's own rule, which sets a monospace font.
	'.cm-tooltip.cm-tooltip-autocomplete > ul': {
		minWidth: '12rem',
		maxHeight: '16rem',
		fontFamily: 'revert-layer'
	},
	// Each block's markdown at the row's end.
	'.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
		display: 'flex',
		gap: '1rem',
		justifyContent: 'space-between',
		padding: 'revert-layer',
		lineHeight: 'revert-layer'
	},
	'.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
		background: 'revert-layer',
		color: 'revert-layer'
	},
	'.cm-completionDetail': {
		fontFamily: 'var(--font-mono)',
		fontVariantLigatures: 'none',
		fontStyle: 'normal',
		color: 'var(--color-ink-soft)',
		whiteSpace: 'nowrap'
	},
	'.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '600' },
	'.cm-lp-callout-kind select::picker-icon': { display: 'none' },
	'.cm-lp-callout-kind select:hover, .cm-lp-callout-kind select:focus-visible':
		{
			background: 'color-mix(in oklab, var(--callout) 12%, transparent)',
			outline: 'none'
		}
});

/** Goes on in a quote, and in an item's further paragraphs; an item's own line is `nextItem`'s. */
const continueMarkup = insertNewlineContinueMarkupCommand({
	nonTightLists: false
});

/** Gives the text and the main selection as the list's keys take them. */
const selectedIn = ({ doc, selection: { main } }: EditorState): Selected => ({
	text: doc.toString(),
	anchor: main.anchor,
	head: main.head
});

/**
 * Runs a list's key in the field: writes only the characters that differ, as one step of its own on undo. Leaves
 * several cursors to the editor.
 */
export function pressInList(view: EditorView, key: ListKey, userEvent: string) {
	const { state } = view;
	if (state.selection.ranges.length > 1 || state.readOnly) return false;
	const was = selectedIn(state);
	const next = key(was);
	if (!next) return false;
	const least = Math.min(was.text.length, next.text.length);
	let from = 0;
	while (from < least && was.text[from] === next.text[from]) from++;
	let same = 0;
	while (
		same < least - from
		&& was.text.at(-1 - same) === next.text.at(-1 - same)
	)
		same++;
	view.dispatch({
		changes: {
			from,
			to: was.text.length - same,
			insert: next.text.slice(from, next.text.length - same)
		},
		selection: { anchor: next.anchor, head: next.head },
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
		userEvent
	});
	return true;
}

/** Makes items of lines pasted on a list's item; Ctrl+Shift+V pastes them as they are. */
function itemsPasted(): Extension {
	let asWritten = false;
	return EditorView.domEventHandlers({
		keydown: (e) => {
			asWritten = e.shiftKey && (e.ctrlKey || e.metaKey) && e.code === 'KeyV';
			return false;
		},
		paste: (e, view) => {
			const pasted = e.clipboardData?.getData('text/plain');
			const plain = asWritten;
			asWritten = false;
			if (plain || !pasted) return false;
			if (!pressInList(view, pasteItems(pasted), 'input.paste')) return false;
			e.preventDefault();
			return true;
		}
	});
}

/** Binds a key to what it does in a list. */
const listKey =
	(key: ListKey, userEvent = 'input') =>
	(view: EditorView) =>
		pressInList(view, key, userEvent);

/** Runs what the buttons beside an on-screen keyboard do (TouchListKeys.svelte). */
export const listPresses = {
	nest: listKey(nestItems, 'input.indent'),
	unnest: listKey(unnestItems, 'delete.dedent'),
	up: listKey(moveItems(-1), 'move.line'),
	down: listKey(moveItems(1), 'move.line')
};

/** Tells whether the cursor is in a list's item. */
export function inList({ state }: EditorView): boolean {
	const text = new ListText(selectedIn(state));
	return !!text.itemAt(text.range()[0]);
}

/** Goes to an item's text on Home before the line's start; `select` selects up to there. */
const home = (select: boolean) => (view: EditorView) => {
	const { state } = view;
	const { main } = state.selection;
	if (state.selection.ranges.length > 1) return false;
	const to = homeOf(
		selectedIn(state),
		view.moveToLineBoundary(main, false).head
	);
	if (to === undefined) return false;
	view.dispatch({
		selection: { anchor: select ? main.anchor : to, head: to },
		scrollIntoView: true,
		userEvent: 'select'
	});
	return true;
};

export interface LiveMarkdownOptions {
	text: string;
	caret: number;
	/** Holds the other end of what is selected; unset, nothing is. */
	anchor?: number;
	/** Names the field for a screen reader. */
	label: string;
	/** Holds the id of the element that tells a screen reader how to leave the field. */
	describedBy: string;
	/** Says what to type while the field is empty: a new element's. */
	placeholder?: string;
	/** Names the language of a text that is code, not markdown: front matter's. */
	code?: string;
	/** Lists the files beside the document, which `/embed` offers (RenderSettings.filesBeside). */
	files?: FilesBeside;
	/** Holds the field's words: a task's box, ticked and not, and a code block's language. */
	names: FieldNames;
	/** Hears each change, with where the caret and the other end of the selection are after it. */
	onchange: (text: string, caret: number, anchor: number) => void;
	/** Writes it (Ctrl+Enter). */
	onsave: () => void;
	/** Leaves the field (Esc), which writes it too. */
	onclose: () => void;
}

/** Puts a field in `parent` that edits `text` as markdown that reads as it will show. */
export function liveMarkdown(
	parent: HTMLElement,
	o: LiveMarkdownOptions
): EditorView {
	const extensions: Extension[] = [
		// Before the suggestion list's own Esc, which takes the key while it only looks for something to list.
		Prec.highest(
			keymap.of([
				{
					key: 'Escape',
					run: (view) => {
						if (currentCompletions(view.state).length) return false;
						o.onclose();
						return true;
					}
				}
			])
		),
		MARKDOWN,
		history(),
		EditorView.lineWrapping,
		livePreview,
		wholeMarks,
		EditorView.domEventHandlers({
			click: (e, view) => {
				if (e.detail === 1 && !e.shiftKey && !o.code) intoText(view);
				return false;
			}
		}),
		reads,
		fieldNames.of(o.names),
		...(o.code ? [codeLanguage.of(o.code)] : []),
		markdownInsert(o.names, o.files),
		...(o.placeholder ? [placeholder(o.placeholder)] : []),
		EditorView.contentAttributes.of({
			'aria-label': o.label,
			'aria-describedby': o.describedBy,
			spellcheck: 'true'
		}),
		keymap.of([
			{
				key: 'Mod-Enter',
				run: () => {
					o.onsave();
					return true;
				}
			},
			{ key: 'Mod-b', run: (view) => emphasize(view, 2) },
			{ key: 'Mod-i', run: (view) => emphasize(view, 1) },
			{ key: 'Mod-k', run: linkify },
			{ key: 'Enter', run: listKey(nextItem) },
			{ key: 'Enter', run: continueMarkup },
			{ key: 'Backspace', run: listKey(eraseBack, 'delete.backward') },
			// A quote's `>`.
			{ key: 'Backspace', run: deleteMarkupBackward },
			{ key: 'Delete', run: listKey(eraseForward, 'delete.forward') },
			{
				key: 'Tab',
				run: listKey(nestItems, 'input.indent'),
				shift: listKey(unnestItems, 'delete.dedent')
			},
			// Past an item's mark into its text, where the line starts further in than the one before.
			{ key: 'ArrowUp', run: (view) => cursorLineUp(view) && intoText(view) },
			{
				key: 'ArrowDown',
				run: (view) => cursorLineDown(view) && intoText(view)
			},
			{ key: 'Mod-Shift-9', run: listKey(toggleTodos, 'input.format') },
			{ key: 'Alt-ArrowUp', run: listKey(moveItems(-1), 'move.line') },
			{ key: 'Alt-ArrowDown', run: listKey(moveItems(1), 'move.line') },
			{
				key: 'Home',
				mac: 'Cmd-ArrowLeft',
				run: home(false),
				shift: home(true)
			},
			...historyKeymap,
			...defaultKeymap
		]),
		itemsPasted(),
		EditorView.inputHandler.of(
			(view, from, to, typed) =>
				typed === ' '
				&& from === to
				&& pressInList(view, typedBox, 'input.type')
		),
		EditorView.updateListener.of((u) => {
			if (!u.docChanged && !u.selectionSet) return;
			const { head, anchor } = u.state.selection.main;
			o.onchange(u.state.doc.toString(), head, anchor);
		})
	];
	const inText = (at: number) => Math.min(at, o.text.length);
	const caret = inText(o.caret);
	const view = new EditorView({
		parent,
		state: EditorState.create({
			doc: o.text,
			selection: EditorSelection.single(inText(o.anchor ?? caret), caret),
			extensions
		})
	});
	// A key the field took (Esc, Ctrl+B, Ctrl+Z) goes no further: listened after CodeMirror's own
	// listener, which marks what it took. The page around it would take Esc too (a table maximized),
	// and VS Code's webview hands every key that reaches its window to VS Code's own keys: Ctrl+B
	// would hide the sidebar, Ctrl+Z undo a second time.
	view.contentDOM.addEventListener('keydown', (e) => {
		if (e.defaultPrevented) e.stopPropagation();
	});
	// The page may hold no other code, whose grammars would be here by now.
	if (o.code)
		inBackground(
			loadSyntax().then(() => {
				if (view.dom.isConnected)
					view.dispatch({ effects: grammarsLoaded.of(null) });
			})
		);
	// Opened on a `/` alone (InsertGap's Add a block): the blocks are listed at once, as typing it would.
	if (o.text === '/') startCompletion(view);
	return view;
}
