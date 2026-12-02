import { escapeHtml } from './escape-html';
import { loadSyntaxSoon, twinkle } from './syntax-loader.svelte';
import { isTwinkleLanguage, type TwinkleLanguage } from './twinkle-languages';
import { own } from '../record';

export { loadSyntax } from './syntax-loader.svelte';

// Colors code by its language's grammar alone. highlight.ts adds decoding base64 JSON inside it,
// which needs the UI's words and a JSON formatter: a page that only colors code (the site's) imports
// this module and loads neither. The grammars are twinkleplop's (twinkle.ts), loaded on first use
// (syntax-loader.svelte.ts): code shows plain until they are here, then colors.

/** Colors code by what each piece is: a fenced block in markdown, a query in a string. */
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
	| 'added'
	| 'removed'
	| 'heading'
	| 'escape'
	| 'delimiter'
	| 'column0'
	| 'column1'
	| 'column2'
	| 'column3'
	| 'column4';

export interface SyntaxToken {
	text: string;
	kind?: SyntaxKind;
	/** Holds the JSON of a string literal of base64 JSON, indented and colored, to show instead. */
	decoded?: SyntaxToken[];
}

/** Maps a fence's info string, or a code language's name, to the grammar that reads it. */
const ALIASES: Record<string, TwinkleLanguage> = {
	javascript: 'js',
	jsx: 'js',
	mjs: 'js',
	cjs: 'js',
	node: 'js',
	typescript: 'ts',
	mts: 'ts',
	json5: 'json',
	yml: 'yaml',
	sh: 'bash',
	shell: 'bash',
	zsh: 'bash',
	python: 'py',
	// XML reads as HTML does: tags, attributes, comments; its declaration and CDATA stay plain.
	xml: 'html',
	svg: 'html',
	xsl: 'html',
	plist: 'html',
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
	'c++': 'cpp',
	cc: 'cpp',
	hpp: 'cpp',
	dockerfile: 'docker',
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
	snowflake: 'sql',
	shellsession: 'console',
	ps1: 'powershell',
	pwsh: 'powershell',
	env: 'dotenv',
	gql: 'graphql'
};

/** Finds the grammar a language's name reads with: undefined for one there's none for. */
export function syntaxLanguage(name: string): TwinkleLanguage | undefined {
	const n = name.toLowerCase();
	const lang = own(ALIASES, n) ?? n;
	return isTwinkleLanguage(lang) ? lang : undefined;
}

/**
 * Starts loading the grammars when `language` has one, ahead of rendering: a document read that
 * holds code in it saves the wait after the code first shows.
 */
export function prepareSyntax(language: string) {
	if (syntaxLanguage(language)) loadSyntaxSoon();
}

/** Decodes a string literal into tokens to show instead (highlight.ts: base64 JSON), or undefined. */
export type Decode = (literal: string) => SyntaxToken[] | undefined;

/**
 * Splits code into colored pieces; returns undefined for a language there's no grammar for. Until
 * the grammars have loaded, the code is one plain piece. With `decode`, a string literal it decodes
 * carries what it decodes to (outside JSON). `delimiter` is a CSV's.
 */
export function syntaxTokens(
	text: string,
	language: string,
	decode?: Decode,
	delimiter?: string
): SyntaxToken[] | undefined {
	const lang = syntaxLanguage(language);
	if (!lang) return undefined;
	const out = twinkle()?.twinkleTokens(text, lang, delimiter) ?? [{ text }];
	if (decode && lang !== 'json' && lang !== 'jsonc')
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
