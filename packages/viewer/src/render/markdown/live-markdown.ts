// Edits a block of markdown as it reads: the text is the markdown, and its markup is drawn over it.
// Away from the cursor, `**` and `#` and a link's address hide and what they mark shows bold, as a
// heading, as a link; on the lines the cursor is on, they show to be changed. The text stays the
// one written, character for character: what is saved is what is typed. Loaded only when a block
// opens (ProseField), as CodeMirror is no small part of a page.
import {
	defaultKeymap,
	history,
	historyKeymap,
	isolateHistory
} from '@codemirror/commands';
import {
	defineLanguageFacet,
	Language,
	syntaxTree
} from '@codemirror/language';
import {
	EditorSelection,
	EditorState,
	Facet,
	RangeSetBuilder,
	StateField,
	type Extension
} from '@codemirror/state';
import {
	Decoration,
	EditorView,
	keymap,
	WidgetType,
	type DecorationSet
} from '@codemirror/view';
import { GFM, parser } from '@lezer/markdown';
import {
	MAX_COLORED,
	syntaxTokens
} from '@arbitrary-ui/core/infer/values/syntax';
import { TWINKLE_LANGUAGES } from '@arbitrary-ui/core/infer/values/twinkle-languages';

/** Reads markdown as the files do: CommonMark with GFM's tables, strikethrough and tasks. */
const MARKDOWN = new Language(
	defineLanguageFacet(),
	parser.configure(GFM),
	[],
	'markdown'
);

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
	quote: Decoration.line({ class: 'cm-lp-quote' })
};

/** Holds the field's words in the reader's language (FieldNames). */
const fieldNames = Facet.define<FieldNames, FieldNames>({
	combine: (v) =>
		v[0] ?? { done: 'Done', open: 'Not done', language: 'Language' }
});

/**
 * Draws a task's `[ ]` or `[x]` as the box the page shows: a click ticks it or clears it in the text,
 * as typing the `x` would.
 */
class TaskBox extends WidgetType {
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
		const box = document.createElement('input');
		box.type = 'checkbox';
		box.className = 'cm-lp-task';
		box.checked = this.done;
		box.setAttribute(
			'aria-label',
			this.done ? this.names.done : this.names.open
		);
		// The keyboard stays in the text, where the change is.
		box.addEventListener('mousedown', (e) => e.preventDefault());
		box.addEventListener('click', (e) => {
			e.preventDefault();
			view.dispatch({
				changes: {
					from: this.at + 1,
					to: this.at + 2,
					insert: this.done ? ' ' : 'x'
				}
			});
		});
		return box;
	}
	ignoreEvent() {
		return true;
	}
}

/** Matches a fence's opening line: its indent, its fence, and the language its info string starts with. */
const FENCE_LINE = /^(\s*)(`{3,}|~{3,})([^\s`]*)/;

/** Lists the languages the page colors, offered for a code block's language (any may be typed). */
const LANGUAGES = [...TWINKLE_LANGUAGES].sort();

/** Holds a field's words: a task's box ticked and not, a code block's language. */
export interface FieldNames {
	done: string;
	open: string;
	language: string;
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
		const input = document.createElement('input');
		const list = document.createElement('datalist');
		list.id = `cm-lp-languages-${Math.random().toString(36).slice(2)}`;
		for (const lang of LANGUAGES) list.append(new Option(lang));
		input.setAttribute('list', list.id);
		input.value = this.lang;
		input.placeholder = this.names.language;
		input.setAttribute('aria-label', this.names.language);
		input.spellcheck = false;
		input.className = 'cm-lp-language';
		let written = false;
		const write = () => {
			// Once: the change replaces this row, and taking a changed input out of the page fires
			// `change` again, inside that update.
			if (written || !view.contentDOM.contains(row)) return;
			const to = input.value.trim().replace(/[\s`]/g, '');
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
		input.addEventListener('change', write);
		input.addEventListener('keydown', (e) => {
			if (e.key !== 'Enter' && e.key !== 'Escape') return;
			// The key is the language's: back into the code, the field stays open.
			e.preventDefault();
			e.stopPropagation();
			if (e.key === 'Enter') write();
			else input.value = this.lang;
			view.focus();
		});
		row.append(input, list);
		return row;
	}
	ignoreEvent() {
		return true;
	}
}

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
			} else if (node.name === 'Blockquote')
				lineClass(node.from, node.to, lines.quote);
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
	'.cm-scroller': { fontFamily: 'inherit', lineHeight: 'inherit' },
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
	'.cm-lp-task': { margin: '0 0.25em 0 0', verticalAlign: 'middle' },
	// A code block's language, where its opening fence was: no line of its own, over the code's top
	// corner as the page's buttons are, as wide as the name, quiet until used.
	'.cm-lp-fence': { position: 'relative', height: '0' },
	'.cm-lp-language': {
		position: 'absolute',
		top: '0',
		insetInlineEnd: '0.5rem',
		zIndex: '1',
		fieldSizing: 'content',
		minWidth: '2ch',
		padding: '0 0.25rem',
		border: '1px solid transparent',
		borderRadius: 'var(--radius-sm)',
		background: 'var(--color-tint)',
		color: 'var(--color-muted)',
		fontFamily: 'var(--font-mono)',
		fontSize: 'var(--text-xs)',
		lineHeight: 'var(--text-xs--line-height)'
	},
	// The list opens as a name is typed, or on Alt+Down: no arrow drawn.
	'.cm-lp-language::-webkit-calendar-picker-indicator': { display: 'none' },
	'.cm-lp-language:hover, .cm-lp-language:focus': {
		borderColor: 'var(--color-line)',
		background: 'var(--color-canvas)',
		color: 'var(--color-ink)',
		outline: 'none'
	},
	// A block without a language says where one goes only while the field is pointed at.
	'.cm-content:not(:hover) .cm-lp-language:placeholder-shown:not(:focus)': {
		opacity: '0'
	},
	'.cm-lp-link': {
		color: 'var(--color-accent)',
		textDecoration: 'underline'
	},
	'.cm-lp-quote': {
		borderInlineStart: '3px solid var(--color-line)',
		color: 'var(--color-ink-soft)'
	}
});

/** Counts the `*` right before `at` (`dir` -1) or right after it (1), up to three. */
function stars(text: string, at: number, dir: -1 | 1) {
	let n = 0;
	while (n < 3 && text[dir < 0 ? at - 1 - n : at + n] === '*') n++;
	return n;
}

/**
 * Makes each selection bold (`n` 2, `**`) or italic (`n` 1, `*`), or takes it off where the stars
 * around it (or selected with it) say it is: one or three stars are italic, two or three bold. A
 * cursor takes the word it is in; outside a word, it puts the stars down with the cursor between
 * them, to type into.
 */
export function emphasize(view: EditorView, n: 1 | 2): boolean {
	const { state } = view;
	const text = state.doc.toString();
	const marks = '*'.repeat(n);
	const change = state.changeByRange((range) => {
		let { from, to } = range;
		if (from === to) {
			const word = state.wordAt(from);
			if (!word) {
				return {
					changes: { from, insert: marks + marks },
					range: EditorSelection.cursor(from + n)
				};
			}
			({ from, to } = word);
		}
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
	// Each its own step back on Ctrl+Z, however soon after the last change.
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
	const { state } = view;
	const change = state.changeByRange((range) => {
		let { from, to } = range;
		if (from === to) {
			const word = state.wordAt(from);
			if (word) ({ from, to } = word);
		}
		const selected = state.sliceDoc(from, to);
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
	view.dispatch({
		...change,
		annotations: isolateHistory.of('full'),
		userEvent: 'input.format'
	});
	return true;
}

export interface LiveMarkdownOptions {
	text: string;
	caret: number;
	/** Names the field for a screen reader, and says what its keys do. */
	label: string;
	hint: string;
	/** Holds the field's words: a task's box, ticked and not, and a code block's language. */
	names: FieldNames;
	/** Hears each change, with where the caret is after it. */
	onchange: (text: string, caret: number) => void;
	/** Writes it (Ctrl+Enter), or puts it back (Esc). */
	onsave: () => void;
	onclose: () => void;
}

/** Puts a field in `parent` that edits `text` as markdown that reads as it will show. */
export function liveMarkdown(
	parent: HTMLElement,
	o: LiveMarkdownOptions
): EditorView {
	const extensions: Extension[] = [
		MARKDOWN,
		history(),
		EditorView.lineWrapping,
		livePreview,
		reads,
		fieldNames.of(o.names),
		EditorView.contentAttributes.of({
			'aria-label': o.label,
			title: o.hint,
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
			{
				key: 'Escape',
				run: () => {
					o.onclose();
					return true;
				}
			},
			{ key: 'Mod-b', run: (view) => emphasize(view, 2) },
			{ key: 'Mod-i', run: (view) => emphasize(view, 1) },
			{ key: 'Mod-k', run: linkify },
			...historyKeymap,
			...defaultKeymap
		]),
		EditorView.updateListener.of((u) => {
			if (u.docChanged || u.selectionSet)
				o.onchange(u.state.doc.toString(), u.state.selection.main.head);
		})
	];
	const caret = Math.min(o.caret, o.text.length);
	const view = new EditorView({
		parent,
		state: EditorState.create({
			doc: o.text,
			selection: EditorSelection.cursor(caret),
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
	return view;
}
