// Colors code with twinkleplop's grammars where it has one for the language, and CSV, Mermaid and ICU
// messages with our own.
import {
	create_language,
	fallback,
	goto,
	match,
	on,
	to_lines,
	type AnnotationPlugin,
	type LanguageOptions,
	type OverlayItem,
	type TokenizeResult,
	type GrammarState
} from '@twinkleplop/core';
import { compile, define_grammar } from '@twinkleplop/core/compile';
import { shiki_notation } from '@twinkleplop/annotation/shiki';
import { tokenize as bash } from '@twinkleplop/bash';
import { tokenize as c } from '@twinkleplop/c';
import { tokenize as cpp } from '@twinkleplop/cpp';
import { tokenize as css } from '@twinkleplop/css';
import { tokenize as diff } from '@twinkleplop/diff';
import { tokenize as dockerfile } from '@twinkleplop/dockerfile';
import { tokenize as dotenv } from '@twinkleplop/dotenv';
import { tokenize as go } from '@twinkleplop/go';
import { tokenize as graphql } from '@twinkleplop/graphql';
import { tokenize as html } from '@twinkleplop/html';
import { tokenize as http } from '@twinkleplop/http';
import { tokenize as ini } from '@twinkleplop/ini';
import { tokenize as javascript } from '@twinkleplop/javascript';
import { tokenize as json } from '@twinkleplop/json';
import { tokenize as jsonc } from '@twinkleplop/jsonc';
import { tokenize as markdown } from '@twinkleplop/markdown';
import { tokenize as powershell } from '@twinkleplop/powershell';
import { tokenize as python } from '@twinkleplop/python';
import { tokenize as rust } from '@twinkleplop/rust';
import { tokenize as shellsession } from '@twinkleplop/shellsession';
import { tokenize as sql } from '@twinkleplop/sql';
import { tokenize as svelte } from '@twinkleplop/svelte';
import { tokenize as toml } from '@twinkleplop/toml';
import { tokenize as tsx } from '@twinkleplop/tsx';
import { tokenize as typescript } from '@twinkleplop/typescript';
import { tokenize as yaml } from '@twinkleplop/yaml';
import type { SyntaxKind, SyntaxToken } from './syntax';
import { icuPieces } from './icu';
import { mermaidGrammar } from './twinkle-mermaid';
import type { TwinkleLanguage } from './twinkle-languages';

/** Reads code into twinkleplop's tokens: [type, start, end] triplets, and the type names they index. */
type Tokenizer = (input: string) => TokenizeResult;
type Factory = (options?: LanguageOptions) => Tokenizer;

/** Lists twinkleplop's languages by the names syntax.ts gives them, without those read by our own grammars. */
const FACTORIES: Record<
	Exclude<TwinkleLanguage, 'csv' | 'tsv' | 'mermaid' | 'icu' | 'plain'>,
	Factory
> = {
	bash,
	c,
	cpp,
	css,
	diff,
	docker: dockerfile,
	dotenv,
	go,
	graphql,
	html,
	http,
	ini,
	js: javascript,
	json,
	jsonc,
	md: markdown,
	powershell,
	py: python,
	rs: rust,
	console: shellsession,
	sql,
	svelte,
	toml,
	tsx,
	ts: typescript,
	yaml
};

/** Holds each language's tokenizer once made: making one compiles its pipeline. */
const made = new Map<string, Tokenizer>();

/** Maps twinkleplop's token types onto the kinds the viewer colors; a type not here stays plain. */
const KINDS: Record<string, SyntaxKind> = {
	keyword: 'keyword',
	tag_name: 'keyword',
	selector: 'keyword',
	selector_class: 'type',
	selector_id: 'type',
	selector_pseudo: 'function',
	doctype: 'keyword',
	string: 'string',
	template: 'string',
	regex: 'string',
	url: 'string',
	code: 'string',
	number: 'number',
	unit: 'number',
	boolean: 'boolean',
	constant: 'boolean',
	comment: 'comment',
	function: 'function',
	builtin: 'function',
	decorator: 'function',
	variable: 'variable',
	parameter: 'variable',
	property: 'variable',
	attr_name: 'variable',
	css_variable: 'variable',
	type: 'type',
	class_name: 'type',
	namespace: 'type',
	attribute: 'type',
	operator: 'operator',
	arrow: 'arrow',
	heading: 'heading',
	heading_marker: 'heading',
	inserted: 'added',
	inserted_marker: 'added',
	deleted: 'removed',
	deleted_marker: 'removed',
	escape: 'escape',
	string_escape: 'escape',
	entity: 'escape',
	delimiter: 'delimiter',
	column0: 'column0',
	column1: 'column1',
	column2: 'column2',
	column3: 'column3',
	column4: 'column4'
};

/** Holds how many colors a CSV's columns take turns in. */
const COLUMN_COLORS = 5;

/**
 * Builds a grammar that colors a CSV by column for `delimiter`: column N in color N mod 5, the
 * delimiters apart. A quoted field may hold delimiters, line breaks and `""` (RFC 4180); text after
 * its closing quote up to the delimiter is the same field, as the parser forgives it.
 */
function csvGrammar(delimiter: string) {
	const states: Record<string, GrammarState> = {};
	for (let i = 0; i < COLUMN_COLORS; i++) {
		const column = `column${i}`;
		const next = `field_${(i + 1) % COLUMN_COLORS}`;
		// A line ends in the first column's state, which takes the break: goto doesn't consume it, so
		// the other columns hand it over and the first one moving to itself would read it forever.
		states[`field_${i}`] = {
			rules: [
				i === 0 ? on(['\n', '\r']) : on(['\n', '\r'], goto('field_0')),
				match(delimiter, 'delimiter', goto(next)),
				match('"', column, goto(`quoted_${i}`)),
				fallback({ token: column })
			]
		};
		states[`quoted_${i}`] = {
			rules: [
				match('"', column, goto(`quote_end_${i}`)),
				fallback({ token: column })
			]
		};
		// `""` is a quote inside the field; anything else ends the quoted part.
		states[`quote_end_${i}`] = {
			rules: [
				match('"', column, goto(`quoted_${i}`)),
				fallback(goto(`field_${i}`))
			]
		};
	}
	return define_grammar({ name: 'csv', states });
}

/**
 * Makes, once, a tokenizer that colors nothing: text in a language without a grammar still renders
 * through twinkleplop, so its lines and marked ranges (a diff's changed words) show as any code's.
 */
function plainTokenizer(): Tokenizer {
	let made_ = made.get('plain');
	if (!made_) {
		made_ = create_language(
			compile(
				define_grammar({
					name: 'plain',
					states: { text: { rules: [fallback()] } }
				})
			),
			[]
		)();
		made.set('plain', made_);
	}
	return made_;
}

/** Makes, once, the tokenizer for Mermaid, whose grammar is ours (twinkle-mermaid.ts). */
function mermaidTokenizer(): Tokenizer {
	let made_ = made.get('mermaid');
	if (!made_) {
		made_ = create_language(compile(mermaidGrammar()), [])();
		made.set('mermaid', made_);
	}
	return made_;
}

/** Hands on icu.ts's pieces as twinkleplop's tokens, each kind its own type name. */
function icuTokenizer(input: string): TokenizeResult {
	const token_types: string[] = [];
	const tokens = icuPieces(input).flatMap(([start, end, kind]) => {
		let type = token_types.indexOf(kind);
		if (type < 0) type = token_types.push(kind) - 1;
		return [type, start, end];
	});
	return { tokens: Uint32Array.from(tokens), token_types };
}

/** Makes a CSV tokenizer for `delimiter`, once per delimiter. */
function csvTokenizer(delimiter: string): Tokenizer {
	const key = `csv:${delimiter}`;
	let made_ = made.get(key);
	if (!made_) {
		made_ = create_language(compile(csvGrammar(delimiter)), [])();
		made.set(key, made_);
	}
	return made_;
}

/** Finds the tokenizer for `lang`, made once; undefined for a language it has no grammar for. */
function tokenizerOf(
	lang: string,
	delimiter?: string,
	notation = false
): Tokenizer | undefined {
	if (lang === 'csv' || lang === 'tsv')
		return csvTokenizer(lang === 'tsv' ? '\t' : delimiter || ',');
	if (lang === 'plain') return plainTokenizer();
	if (lang === 'icu') return icuTokenizer;
	if (lang === 'mermaid') return mermaidTokenizer();
	if (!Object.hasOwn(FACTORIES, lang)) return undefined;
	const key = notation ? `${lang}:notation` : lang;
	let tokenize = made.get(key);
	if (!tokenize) {
		const make = FACTORIES[lang as keyof typeof FACTORIES];
		tokenize = notation
			? make({ annotation: { plugins: [SHIKI_NOTATION], on_error: () => {} } })
			: make();
		made.set(key, tokenize);
	}
	return tokenize;
}

/**
 * Reads Shiki's notation in code (`// [!code ++]`, `[!code focus:2]`, `[!code word:total]`), as docs
 * written for VitePress and other Shiki sites mark lines and words: the markers go, and the lines and
 * words they name get an `au-code-<kind>` class (diff-add, diff-del, highlight, focus, error, warning,
 * info). Prefixed, as `info` and `error` alone are classes of the page's own.
 */
const SHIKI_NOTATION: AnnotationPlugin = (() => {
	const plugin = shiki_notation();
	return {
		...plugin,
		handle(input) {
			const out = plugin.handle(input);
			return out?.overlays
				? {
						...out,
						overlays: out.overlays.map((o) =>
							'classification' in o
								? { ...o, classification: `au-code-${o.classification}` }
								: o
						)
					}
				: out;
		}
	};
})();

/** Holds code read by twinkleplop: what its renderer takes, and the kind each token colors as, by its start. */
interface Read {
	result: TokenizeResult;
	kinds: Map<number, SyntaxKind>;
}

/**
 * Reads code with `lang`'s grammar and gives each token the kind the viewer colors it as. A JSON
 * string followed by `:` is a key, colored apart from the strings it names.
 */
function read(
	text: string,
	lang: string,
	delimiter?: string,
	notation = false
): Read | undefined {
	const tokenize = tokenizerOf(lang, delimiter, notation);
	if (!tokenize) return undefined;
	const result = tokenize(text);
	const { tokens, token_types } = result;
	const keys = lang === 'json' || lang === 'jsonc';
	const kinds = new Map<number, SyntaxKind>();
	for (let i = 0; i < tokens.length; i += 3) {
		let kind = KINDS[token_types[tokens[i]]];
		if (
			keys
			&& kind === 'string'
			&& token_types[tokens[i + 3]] === 'punctuation'
			&& text.startsWith(':', tokens[i + 4])
		)
			kind = 'variable';
		if (kind) kinds.set(tokens[i + 1], kind);
	}
	return { result, kinds };
}

/**
 * Splits code into colored pieces with twinkleplop, the text between its tokens kept plain; undefined
 * for a language it has no grammar for. `delimiter` picks a CSV's (a TSV's is a tab).
 */
export function twinkleTokens(
	text: string,
	lang: string,
	delimiter?: string
): SyntaxToken[] | undefined {
	const r = read(text, lang, delimiter);
	if (!r) return undefined;
	const { tokens } = r.result;
	const out: SyntaxToken[] = [];
	const push = (piece: string, kind: SyntaxKind | undefined) => {
		if (!piece) return;
		const last = out[out.length - 1];
		if (last && last.kind === kind) last.text += piece;
		else out.push(kind ? { text: piece, kind } : { text: piece });
	};
	let at = 0;
	for (let i = 0; i < tokens.length; i += 3) {
		const start = tokens[i + 1];
		const end = tokens[i + 2];
		if (start > at) push(text.slice(at, start), undefined);
		push(text.slice(start, end), r.kinds.get(start));
		at = Math.max(at, end);
	}
	push(text.slice(at), undefined);
	return out;
}

/** Describes how code renders beyond its colors. */
export interface TwinkleRender {
	/** Picks a CSV's delimiter (a TSV's is a tab). */
	delimiter?: string;
	/** Marks ranges and lines of the code with classes (twinkleplop's overlays). */
	overlays?: OverlayItem[];
	/** Numbers the lines, from 1 or from `start`. */
	lineNumbers?: boolean | { start: number };
	/**
	 * Reads Shiki's notation (`// [!code ++]`): for code an author wrote to show, such as a markdown
	 * code block, never for data shown as written, whose text must stay whole.
	 */
	notation?: boolean;
	/**
	 * Swaps a string literal for other HTML: given its text, returns what builds that HTML from the
	 * literal as rendered, or undefined to keep it.
	 */
	swap?: (literal: string) => ((rendered: string) => string) | undefined;
}

/** Matches a token the swap marked: its whole span, the literal inside not split by an overlay. */
const SWAPPED = /<span class="[^"]*" data-au-swap="(\d+)">([^<]*)<\/span>/g;

/**
 * Turns code into HTML with twinkleplop's renderer, a `span.l` per line and each token in its
 * `au-syntax-<kind>` class; undefined for a language it has no grammar for.
 */
export function twinkleHtml(
	text: string,
	lang: string,
	render: TwinkleRender = {}
): string | undefined {
	const r = read(text, lang, render.delimiter, render.notation);
	if (!r) return undefined;
	const swaps: ((rendered: string) => string)[] = [];
	const html = to_lines(text, r.result, {
		...(render.overlays && { overlays: render.overlays }),
		...(render.lineNumbers && { line_numbers: render.lineNumbers }),
		token: (_type, start, end) => {
			const kind = r.kinds.get(start);
			if (!kind) return undefined;
			const swap =
				kind === 'string' ? render.swap?.(text.slice(start, end)) : undefined;
			if (!swap) return { class: `au-syntax-${kind}` };
			swaps.push(swap);
			return {
				class: `au-syntax-${kind}`,
				attrs: { 'data-au-swap': swaps.length - 1 }
			};
		}
	});
	return swaps.length
		? html.replace(SWAPPED, (span, i: string) =>
				swaps[Number(i)](span.replace(/ data-au-swap="\d+"/, ''))
			)
		: html;
}
