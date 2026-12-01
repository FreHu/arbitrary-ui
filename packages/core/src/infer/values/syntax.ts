import {
	tokenizeWith,
	type ShjGrammar,
	type ShjLanguageData,
	type ShjToken
} from '@speed-highlight/core/tokenize';
import * as languages from '@speed-highlight/core/languages';
import { escapeHtml } from './escape-html';
import { own } from '../record';

// Colors code by its language's grammar alone. highlight.ts adds decoding base64 JSON inside it,
// which needs the UI's words and a JSON formatter: a page that only colors code (the site's) imports
// this module and loads neither.

/**
 * Colors code by what each piece is: a fenced block in markdown, a query in a string. The
 * grammars are speed-highlight's, run synchronously over the languages bundled here.
 */
export type SyntaxKind =
	| 'keyword'
	| 'string'
	| 'number'
	| 'boolean'
	| 'comment'
	| 'function'
	| 'variable'
	| 'type'
	| 'operator'
	| 'error'
	| 'added'
	| 'removed'
	| 'heading'
	| 'escape';

export interface SyntaxToken {
	text: string;
	kind?: SyntaxKind;
	/** Holds the JSON of a string literal of base64 JSON, indented and colored, to show instead. */
	decoded?: SyntaxToken[];
}

const KINDS: Record<ShjToken, SyntaxKind> = {
	kwd: 'keyword',
	str: 'string',
	num: 'number',
	bool: 'boolean',
	cmnt: 'comment',
	func: 'function',
	var: 'variable',
	class: 'type',
	type: 'type',
	oper: 'operator',
	err: 'error',
	insert: 'added',
	deleted: 'removed',
	section: 'heading',
	esc: 'escape'
};

/**
 * Extends speed-highlight's SQL so that any name before `(` a function (`JSON_VALUE(…)`, not only its
 * short list), `NULL` a literal rather than a number, and `@name` a variable without the comma
 * after it.
 */
const sql: ShjGrammar = [
	{ match: /\bNULL\b/gi, type: 'bool' },
	...(languages.sql as ShjGrammar).filter(
		(rule) => !('type' in rule) || rule.type !== 'var'
	),
	{ match: /@@?\w+/g, type: 'var' },
	{ match: /\b[a-z_]\w*(?=\s*\()/gi, type: 'func' }
];

const GRAMMARS: Record<string, ShjLanguageData> = { ...languages, sql };

/** Maps a fence's info string, or a code language's name, to the grammar that reads it. */
const ALIASES: Record<string, string> = {
	javascript: 'js',
	jsx: 'js',
	mjs: 'js',
	cjs: 'js',
	node: 'js',
	typescript: 'ts',
	tsx: 'ts',
	mts: 'ts',
	jsonc: 'json',
	json5: 'json',
	yml: 'yaml',
	sh: 'bash',
	shell: 'bash',
	zsh: 'bash',
	console: 'bash',
	python: 'py',
	svg: 'xml',
	xsl: 'xml',
	plist: 'xml',
	htm: 'html',
	xhtml: 'html',
	patch: 'diff',
	cfg: 'ini',
	conf: 'ini',
	properties: 'ini',
	editorconfig: 'ini',
	markdown: 'md',
	golang: 'go',
	rust: 'rs',
	h: 'c',
	cpp: 'c',
	'c++': 'c',
	cc: 'c',
	hpp: 'c',
	dockerfile: 'docker',
	makefile: 'make',
	perl: 'pl',
	nasm: 'asm',
	mysql: 'sql',
	mariadb: 'sql',
	pgsql: 'sql',
	postgres: 'sql',
	postgresql: 'sql',
	psql: 'sql',
	plpgsql: 'sql',
	tsql: 'sql',
	't-sql': 'sql',
	sqlite: 'sql',
	plsql: 'sql',
	bigquery: 'sql',
	snowflake: 'sql'
};

/** Lists the grammars the others call on, which are not languages a reader names. */
const INTERNAL = new Set(['todo', 'jsdoc', 'plain', 'leanpub-md']);

export function syntaxLanguage(name: string): string | undefined {
	const n = name.toLowerCase();
	const lang = own(ALIASES, n) ?? n;
	return Object.hasOwn(GRAMMARS, lang) && !INTERNAL.has(lang)
		? lang
		: undefined;
}

/** Decodes a string literal into tokens to show instead (highlight.ts: base64 JSON), or undefined. */
export type Decode = (literal: string) => SyntaxToken[] | undefined;

/**
 * Splits code into colored pieces; returns undefined for a language there's no grammar for. With
 * `decode`, a string literal it decodes carries what it decodes to (outside JSON).
 */
export function syntaxTokens(
	text: string,
	language: string,
	decode?: Decode
): SyntaxToken[] | undefined {
	const lang = syntaxLanguage(language);
	if (!lang) return undefined;
	const out: SyntaxToken[] = [];
	tokenizeWith(
		text,
		GRAMMARS[lang],
		(piece, k) => {
			if (!piece) return;
			const kind = k && KINDS[k];
			const last = out[out.length - 1];
			if (last && last.kind === kind) last.text += piece;
			else out.push(kind ? { text: piece, kind } : { text: piece });
		},
		{ languages: GRAMMARS }
	);
	if (decode && lang !== 'json')
		for (const token of out)
			if (token.kind === 'string') token.decoded = decode(token.text);
	return out;
}

/** Turns a colored piece into HTML: its text escaped, in an `au-syntax-<kind>` span when it has a kind. */
export const tokenHtml = (token: SyntaxToken): string =>
	token.kind
		? `<span class="au-syntax-${token.kind}">${escapeHtml(token.text)}</span>`
		: escapeHtml(token.text);

/** Past this, a span per colored piece weighs the page down: the code shows uncolored. */
export const MAX_COLORED = 200_000;

/**
 * Turns code into HTML: its text escaped, each colored piece in an `au-syntax-<kind>` span.
 * Undefined for a language without a grammar, or for code past `MAX_COLORED`.
 */
export function syntaxHtml(text: string, language: string): string | undefined {
	if (text.length > MAX_COLORED) return undefined;
	return syntaxTokens(text, language)?.map(tokenHtml).join('');
}
