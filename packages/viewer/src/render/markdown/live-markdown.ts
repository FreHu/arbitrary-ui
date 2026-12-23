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
	type ChangeSpec,
	type SelectionRange,
	RangeSetBuilder,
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
	MAX_COLORED,
	syntaxTokens
} from '@arbitrary-ui/core/infer/values/syntax';
import { TWINKLE_LANGUAGES } from '@arbitrary-ui/core/infer/values/twinkle-languages';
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
import type { FilesBeside } from '../context';
import { mount, unmount } from 'svelte';
import { inBackground } from '../in-background';
import CodeLanguagePicker from './CodeLanguage.svelte';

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
	Strikethrough: 'cm-lp-strike',
	InlineCode: 'cm-lp-code',
	Link: 'cm-lp-link',
	Image: 'cm-lp-link'
};

const hide = Decoration.replace({});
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
			const known = calloutKind(kind).known;
			pick.append(
				new Option(
					known
						? this.names.calloutTitle(calloutKind(kind).kind)
						: kind.charAt(0).toUpperCase() + kind.slice(1),
					kind,
					false,
					kind.toLowerCase() === lower
				)
			);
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
		}
		return true;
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
				const from = opens ? first.to + 1 : node.from;
				const to = closes ? last.from - 1 : node.to;
				if (to >= from) {
					lineClass(from, to, lines.code);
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
				if (callout(node.from, node.to)) return undefined;
				lineClass(node.from, node.to, lines.quote);
			}
			// A callout's `[!type]` is the widget's: its brackets aren't a link's.
			if (claimed.some((c) => node.from >= c.from && node.to <= c.to))
				return false;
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
			if (!HIDDEN.has(node.name) || onActive(node.from, node.to)) return;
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
		tr.docChanged || tr.selection ? decorations(tr.state) : deco,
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
	'.cm-line': { padding: '0' },
	'.cm-lp-h': { fontWeight: '600', lineHeight: '1.25' },
	'.cm-lp-h1': { fontSize: '1.6em' },
	'.cm-lp-h2': { fontSize: '1.3em' },
	'.cm-lp-h3': { fontSize: '1.1em' },
	'.cm-lp-strong': { fontWeight: '600' },
	'.cm-lp-em': { fontStyle: 'italic' },
	'.cm-lp-strike': { textDecoration: 'line-through' },
	'.cm-lp-code, .cm-lp-pre': {
		fontFamily: 'var(--font-mono)',
		background: 'var(--color-tint)'
	},
	'.cm-lp-code': { fontSize: '0.9em', borderRadius: 'var(--radius-sm)' },
	// A code block's lines in the page's code block's type and inset (blocks.css, `.code-block`).
	'.cm-line.cm-lp-pre': {
		paddingInline: '0.75rem',
		fontSize: 'var(--text-xs)',
		lineHeight: 'var(--text-xs--line-height)'
	},
	'.cm-line.cm-lp-pre-top': { paddingTop: '0.75rem' },
	'.cm-line.cm-lp-pre-bottom': { paddingBottom: '0.75rem' },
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
	'.cm-lp-link': {
		color: 'var(--color-accent)',
		textDecoration: 'underline'
	},
	'.cm-lp-quote': {
		borderInlineStart: '3px solid var(--color-line)',
		color: 'var(--color-ink-soft)'
	},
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
	'.cm-lp-callout-title': { color: 'var(--callout)', fontWeight: '600' },
	// The kind's icon and name, a list that looks like the title it stands for.
	'.cm-lp-callout-kind': {
		display: 'inline-flex',
		marginInlineEnd: '0.4em',
		verticalAlign: 'baseline'
	},
	'.cm-lp-callout-kind select': {
		appearance: 'none',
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
	'.cm-lp-callout-kind select:hover, .cm-lp-callout-kind select:focus-visible':
		{
			background: 'color-mix(in oklab, var(--callout) 12%, transparent)',
			outline: 'none'
		}
});

/** Counts the `*` right before `at` (`dir` -1) or right after it (1), up to three. */
function stars(text: string, at: number, dir: -1 | 1) {
	let n = 0;
	while (n < 3 && text[dir < 0 ? at - 1 - n : at + n] === '*') n++;
	return n;
}

/** Names what holds code: markup in it is written as it is, so nothing formats it. */
const CODE = new Set(['FencedCode', 'CodeBlock', 'InlineCode']);

/** Tells whether either end of `range` is in code. */
function inCode(state: EditorState, range: SelectionRange) {
	const tree = syntaxTree(state);
	return [
		tree.resolveInner(range.from, 1),
		tree.resolveInner(range.to, -1)
	].some((node) => {
		for (let n: typeof node | null = node; n; n = n.parent)
			if (CODE.has(n.name)) return true;
		return false;
	});
}

/**
 * Makes each selection bold (`n` 2, `**`) or italic (`n` 1, `*`), or takes it off where the stars
 * around it (or selected with it) say it is: one or three stars are italic, two or three bold. A
 * cursor takes the word it is in; outside a word, it puts the stars down with the cursor between
 * them, to type into.
 */
export function emphasize(view: EditorView, n: 1 | 2): boolean {
	const text = view.state.doc.toString();
	const marks = '*'.repeat(n);
	return format(view, (range, from, to) => {
		if (from === to)
			return {
				changes: { from, insert: marks + marks },
				range: EditorSelection.cursor(from + n)
			};
		const has = (count: number) => (n === 1 ? count % 2 === 1 : count >= 2);
		// The stars selected along with the text: `**bold**` taken whole.
		const inside = Math.min(stars(text, from, 1), stars(text, to, -1));
		if (to - from > 2 * inside && has(inside))
			return {
				changes: [
					{ from, to: from + n },
					{ from: to - n, to }
				],
				range: EditorSelection.range(range.from, range.to - 2 * n)
			};
		const around = Math.min(stars(text, from, -1), stars(text, to, 1));
		if (has(around))
			return {
				changes: [
					{ from: from - n, to: from },
					{ from: to, to: to + n }
				],
				range: EditorSelection.range(range.from - n, range.to - n)
			};
		return {
			changes: [
				{ from, insert: marks },
				{ from: to, insert: marks }
			],
			range: EditorSelection.range(range.from + n, range.to + n)
		};
	});
}

/**
 * Changes each selection as `each` says, given what it covers: the word a cursor is in, or the cursor
 * where there is none. Code is left as it is: markup in it is written, not drawn. Each change is its
 * own step back on Ctrl+Z, however soon after the last one. Takes the key whatever it changed, so it
 * goes no further (VS Code's own keys).
 */
function format(
	view: EditorView,
	each: (
		range: SelectionRange,
		from: number,
		to: number
	) => { changes: ChangeSpec; range: SelectionRange }
): boolean {
	const { state } = view;
	const change = state.changeByRange((range) => {
		if (inCode(state, range)) return { range };
		let { from, to } = range;
		if (from === to) {
			const word = state.wordAt(from);
			if (word) ({ from, to } = word);
		}
		return each(range, from, to);
	});
	view.dispatch({
		...change,
		annotations: isolateHistory.of('full'),
		userEvent: 'input.format'
	});
	return true;
}

/** Matches a web address selected alone: it becomes the link's address, not its text. */
const ADDRESS = /^(?:https?:\/\/|mailto:)\S+$/;
/** Matches a link selected whole, `[text](address)`, to take back to its text. */
const WHOLE_LINK = /^\[([^\]]*)\]\([^)]*\)$/;

/**
 * Makes each selection a link (Ctrl+K): `[text]()`, the cursor where the address goes. A web
 * address selected becomes the address, the cursor where the text goes; a link selected whole goes
 * back to its text. A cursor takes the word it is in, else puts `[]()` down to type into.
 */
export function linkify(view: EditorView): boolean {
	return format(view, (_, from, to) => {
		const selected = view.state.sliceDoc(from, to);
		const whole = WHOLE_LINK.exec(selected);
		if (whole)
			return {
				changes: { from, to, insert: whole[1] },
				range: EditorSelection.range(from, from + whole[1].length)
			};
		if (ADDRESS.test(selected))
			return {
				changes: { from, to, insert: `[](${selected})` },
				range: EditorSelection.cursor(from + 1)
			};
		const link = `[${selected}]()`;
		return {
			changes: { from, to, insert: link },
			range: EditorSelection.cursor(
				from === to ? from + 1 : from + link.length - 1
			)
		};
	});
}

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
				if (e.detail === 1 && !e.shiftKey) intoText(view);
				return false;
			}
		}),
		reads,
		fieldNames.of(o.names),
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
	// Opened on a `/` alone (InsertGap's Add a block): the blocks are listed at once, as typing it would.
	if (o.text === '/') startCompletion(view);
	return view;
}
