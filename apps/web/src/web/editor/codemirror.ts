import {
	autocompletion,
	closeBrackets,
	closeBracketsKeymap,
	completionKeymap,
	type CompletionContext,
	snippet
} from '@codemirror/autocomplete';
import {
	defaultKeymap,
	history,
	historyKeymap,
	indentWithTab
} from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { sql } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import {
	bracketMatching,
	foldGutter,
	foldKeymap,
	HighlightStyle,
	indentOnInput,
	indentUnit,
	LanguageDescription,
	StreamLanguage,
	syntaxHighlighting,
	LanguageSupport
} from '@codemirror/language';
import { linter, lintKeymap } from '@codemirror/lint';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { EditorState, StateEffect, type Extension } from '@codemirror/state';
import {
	drawSelection,
	dropCursor,
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	highlightSpecialChars,
	hoverTooltip,
	keymap,
	lineNumbers
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { mount } from 'svelte';
import IconChevronRight from '~icons/lucide/chevron-right';
import type { EditorLanguage } from './languages';
import { COLUMN_TAGS, csvLanguage } from './csv-language';
import { toml as tomlMode } from '@codemirror/legacy-modes/mode/toml';
import { ASSIST_LIMIT, complete, hover, problems } from './json-service';

/** Colors TOML (Cargo.toml, pyproject.toml) with CodeMirror's stream mode for it: keys, tables, strings, dates. */
const toml = () => new LanguageSupport(StreamLanguage.define(tomlMode));

/** Lists the languages a markdown file's fenced blocks are colored in. */
const FENCED = [
	LanguageDescription.of({
		name: 'JSON',
		alias: ['jsonc', 'json5'],
		support: json()
	}),
	LanguageDescription.of({ name: 'YAML', alias: ['yml'], support: yaml() }),
	LanguageDescription.of({ name: 'TOML', support: toml() }),
	LanguageDescription.of({
		name: 'XML',
		alias: ['html', 'svg'],
		support: xml()
	}),
	LanguageDescription.of({ name: 'CSS', support: css() }),
	LanguageDescription.of({ name: 'SQL', support: sql() }),
	LanguageDescription.of({
		name: 'CSV',
		alias: ['tsv'],
		support: new LanguageSupport(csvLanguage)
	})
];

/**
 * Lists what only a text light enough gets: its language's colors and bracket matching. Matching
 * scans the text around the cursor, which on a 20 MB line is the whole line: 118 ms a keystroke
 * (measured).
 */
export const colored = (language: EditorLanguage): Extension => [
	languageOf(language),
	bracketMatching()
];

/** Gives each language the editor colors its support; plain text gets none. */
function languageOf(language: EditorLanguage): LanguageSupport | [] {
	switch (language) {
		case 'json':
			return json();
		case 'yaml':
			return yaml();
		case 'toml':
			return toml();
		case 'xml':
			return xml();
		case 'css':
			return css();
		case 'csv':
			return new LanguageSupport(csvLanguage);
		case 'sql':
			return sql();
		case 'markdown':
			return markdown({ codeLanguages: FENCED });
		default:
			return [];
	}
}

/**
 * Colors code by the page's roles (tokens.css), so it follows the theme and dark mode with no
 * color of its own: keys as shown in the outline, strings and numbers in the colors values take.
 */
const highlight = HighlightStyle.define([
	{
		tag: [tags.propertyName, tags.tagName, tags.heading],
		color: 'var(--color-key)'
	},
	{ tag: tags.heading, fontWeight: '600' },
	{
		tag: [tags.string, tags.special(tags.string)],
		color: 'var(--color-good-ink)'
	},
	{ tag: [tags.number, tags.integer, tags.float], color: 'var(--color-info)' },
	{
		tag: [
			tags.bool,
			tags.null,
			tags.keyword,
			tags.atom,
			tags.definitionKeyword
		],
		color: 'var(--color-accent)'
	},
	{
		tag: [tags.attributeName, tags.className, tags.labelName],
		color: 'var(--color-warn)'
	},
	{
		tag: [tags.comment, tags.meta, tags.processingInstruction],
		color: 'var(--color-muted)'
	},
	{
		tag: [tags.link, tags.url],
		color: 'var(--color-accent)',
		textDecoration: 'underline'
	},
	{ tag: tags.emphasis, fontStyle: 'italic' },
	{ tag: tags.strong, fontWeight: '600' },
	{ tag: tags.monospace, color: 'var(--color-ink-soft)' },
	{ tag: tags.invalid, color: 'var(--color-bad)' },
	{ tag: tags.separator, color: 'var(--color-muted)' },
	// A CSV's columns, each in a color meant for text, so values stay readable on the surface.
	...[
		'var(--color-ink)',
		'var(--color-key)',
		'var(--color-good-ink)',
		'var(--color-info-ink)',
		'var(--color-warn-ink)'
	].map((color, i) => ({ tag: COLUMN_TAGS[i], color }))
]);

/** Paints the editor in the page's colors and fonts, read live from its custom properties. */
const look = EditorView.theme({
	'&': {
		height: '100%',
		fontSize: '13px',
		backgroundColor: 'var(--color-surface)',
		color: 'var(--color-ink)'
	},
	'&.cm-focused': { outline: 'none' },
	'.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.45' },
	'.cm-content': { caretColor: 'var(--color-accent-solid)' },
	'.cm-cursor, .cm-dropCursor': {
		borderLeftColor: 'var(--color-accent-solid)'
	},
	'&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection':
		{
			backgroundColor:
				'color-mix(in oklab, var(--color-accent-line) 60%, transparent)'
		},
	'.cm-gutters': {
		backgroundColor: 'var(--color-surface)',
		color: 'var(--color-muted)',
		border: 'none'
	},
	'.cm-foldGutter .cm-gutterElement > span': { cursor: 'pointer' },
	'.cm-foldGutter [data-open] > svg': { rotate: '90deg' },
	'.cm-activeLineGutter': {
		color: 'var(--color-ink)',
		backgroundColor: 'transparent'
	},
	// See-through: the selection is drawn on a layer behind the text, which an opaque line would cover.
	'.cm-activeLine': {
		backgroundColor: 'color-mix(in oklab, var(--color-ink) 3%, transparent)'
	},
	'.cm-selectionMatch': { backgroundColor: 'var(--color-tint)' },
	'&.cm-focused .cm-matchingBracket': {
		backgroundColor: 'var(--color-tint)',
		outline: '1px solid var(--color-line-strong)'
	},
	'.cm-searchMatch': {
		backgroundColor: 'var(--color-warn-tint, var(--color-tint))'
	},
	'.cm-searchMatch.cm-searchMatch-selected': {
		backgroundColor: 'var(--color-accent-soft)'
	},
	'.cm-foldPlaceholder': {
		backgroundColor: 'var(--color-tint)',
		border: 'none',
		color: 'var(--color-muted)'
	},
	'.cm-tooltip': {
		backgroundColor: 'var(--color-surface)',
		color: 'var(--color-ink)',
		border: '1px solid var(--color-line)',
		borderRadius: 'var(--radius-sm)',
		boxShadow: 'var(--shadow-md)'
	},
	'.cm-tooltip-autocomplete > ul > li[aria-selected]': {
		backgroundColor: 'var(--color-accent-soft)',
		color: 'var(--color-ink)'
	},
	'.cm-completionInfo, .cm-hover': {
		maxWidth: '28rem',
		padding: '0.25rem 0.5rem',
		whiteSpace: 'pre-wrap',
		fontFamily: 'var(--font-sans)'
	},
	'.cm-panels': {
		backgroundColor: 'var(--color-subtle)',
		color: 'var(--color-ink)'
	},
	'.cm-panels-bottom': { borderTop: '1px solid var(--color-line)' },
	'.cm-textfield': {
		backgroundColor: 'var(--color-surface)',
		color: 'var(--color-ink)',
		border: '1px solid var(--color-line)'
	},
	'.cm-button': {
		backgroundImage: 'none',
		backgroundColor: 'var(--color-surface)',
		color: 'var(--color-ink)',
		border: '1px solid var(--color-line)'
	},
	'.cm-diagnostic-error': { borderLeftColor: 'var(--color-bad)' },
	'.cm-diagnostic-warning': { borderLeftColor: 'var(--color-warn)' }
});

let chevron: Element | undefined;

/** Draws the arrow beside a line that folds: the chevron tables and the outline open with, turned down while open. */
function foldMarker(open: boolean): HTMLElement {
	if (!chevron) {
		const target = document.createElement('div');
		mount(IconChevronRight, { target, props: { class: 'line-icon' } });
		chevron = target.firstElementChild!;
	}
	const marker = document.createElement('span');
	marker.toggleAttribute('data-open', open);
	// CodeMirror's own words, which its arrows have.
	marker.title = open ? 'Fold line' : 'Unfold line';
	marker.append(chevron.cloneNode(true));
	return marker;
}

/**
 * Lists what every editor has: line numbers, folding, undo, find, bracket help, multiple cursors
 * (Ctrl/Cmd+click), 2-space indents, the page's look.
 */
export function basics(): Extension {
	return [
		lineNumbers(),
		highlightActiveLineGutter(),
		highlightSpecialChars(),
		history(),
		foldGutter({ markerDOM: foldMarker }),
		drawSelection(),
		dropCursor(),
		EditorState.allowMultipleSelections.of(true),
		indentOnInput(),
		syntaxHighlighting(highlight),
		closeBrackets(),
		autocompletion(),
		highlightActiveLine(),
		highlightSelectionMatches(),
		EditorState.tabSize.of(2),
		indentUnit.of('  '),
		look,
		keymap.of([
			...closeBracketsKeymap,
			...defaultKeymap,
			...searchKeymap,
			...historyKeymap,
			...foldKeymap,
			...completionKeymap,
			...lintKeymap,
			indentWithTab
		])
	];
}

/**
 * Adds JSON's checks under an address: problems as you type, and the schema's completion and
 * hovers where one applies (the options tab's, or a JSON Schema's own drafts). Long texts get
 * problems only: completion and hovers parse the whole text on each use.
 */
export function jsonAssist(uri: string): Extension {
	// One source and one list for the editor's life: completion drops a pending answer from a
	// source it doesn't recognize as the one it asked.
	const data = [
		{
			autocomplete: (ctx: CompletionContext) =>
				ctx.state.doc.length > ASSIST_LIMIT
					? null
					: complete(uri, ctx.state.doc, ctx.pos, (t) => snippet(t))
		}
	];
	return [
		linter((view) => problems(uri, view.state.doc)),
		EditorState.languageData.of(() => data),
		hoverTooltip(async (view, pos) =>
			view.state.doc.length > ASSIST_LIMIT
				? null
				: tipOf(await hover(uri, view.state.doc, pos))
		)
	];
}

/** Shows text over a range as a hover. */
const tipOf = (found: Explained | null | undefined) =>
	found
		? {
				pos: found.from,
				end: found.to,
				create: () => {
					const dom = document.createElement('div');
					// The theme's .cm-hover wraps it at a reading width.
					dom.className = 'cm-hover';
					dom.textContent = found.text;
					return { dom };
				}
			}
		: null;

/** Tells the editor the page's help changed: its marks are read again. */
export const helpChanged = StateEffect.define<null>();

/** Holds what the page offers where a key is being typed, `from`..`to` the text it replaces. */
export interface Suggestions {
	from: number;
	to: number;
	options: { label: string; apply: string; type: string; detail?: string }[];
}

/** Holds a problem the page found in the text, at a range of it. */
export interface Mark {
	from: number;
	to: number;
	severity: 'error' | 'warning';
	message: string;
}

/** Holds what the page says about a range of the text. */
export interface Explained {
	from: number;
	to: number;
	text: string;
}

/** Holds the page's help for one editor, read each time it is asked. */
export interface PageHelp {
	suggest?: (text: string, offset: number) => Suggestions | null;
	/** Holds the problems the page found, with the text they were found in. */
	marks?: { text: string; list: Mark[] };
	explain?: (offset: number) => Explained | null;
	/** Holds the page's copy of the editor's text: marks found in another text aren't shown. */
	value: string;
	/** Tells whether the text is too heavy to explain: finding a place parses it up to there. */
	plain: boolean;
	/** Turns an offset in `value` into a place in the editor, and back: `marks` and `explain` go by `value`. */
	docPlace: (offset: number) => number;
	valueOffset: (place: number) => number;
}

/**
 * Adds the page's help: its keys offered as you type, its problems marked in the text, what a
 * value reads as on hover. `help` is read on each use, so it follows the page.
 */
export function pageHelp(help: () => PageHelp): Extension {
	const data = [
		{
			autocomplete: (ctx: CompletionContext) => {
				const suggest = help().suggest;
				const found = suggest && suggest(ctx.state.doc.toString(), ctx.pos);
				return found?.options.length
					? { from: found.from, to: found.to, options: found.options }
					: null;
			}
		}
	];
	return [
		EditorState.languageData.of(() => data),
		linter(
			(view) => {
				const { marks, value, docPlace } = help();
				if (!marks || marks.text !== value) return [];
				const end = view.state.doc.length;
				return marks.list
					.map((m) => ({ ...m, from: docPlace(m.from), to: docPlace(m.to) }))
					.filter((m) => m.to <= end);
			},
			{
				needsRefresh: (u) =>
					u.transactions.some((tr) => tr.effects.some((e) => e.is(helpChanged)))
			}
		),
		hoverTooltip((_view, pos) => {
			const { explain, plain, docPlace, valueOffset } = help();
			const found = plain ? null : explain?.(valueOffset(pos));
			return tipOf(
				found && {
					...found,
					from: docPlace(found.from),
					to: docPlace(found.to)
				}
			);
		})
	];
}

/** Holds where an editor is: its selection and how far it is scrolled. */
export interface EditorPlace {
	anchor: number;
	head: number;
	top: number;
}
