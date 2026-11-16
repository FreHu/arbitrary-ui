import {
	tokenizeWith,
	type ShjGrammar,
	type ShjLanguageData,
	type ShjToken
} from '@speed-highlight/core/tokenize';
import * as languages from '@speed-highlight/core/languages';
import { applyEdits, format } from 'jsonc-parser';
import { t } from '../i18n/language.svelte';
import { decodeBase64, parseBase64Json } from './encoded';

/**
 * Code coloured by what each piece is: a fenced block in markdown, a query in a string. The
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
	/** A string literal holding base64 JSON: the JSON, indented and coloured, to show instead. */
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
 * speed-highlight's SQL, with any name before `(` a function (`JSON_VALUE(…)`, not only its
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

/** A fence's info string, or a code language's name, to the grammar that reads it. */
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

/** Grammars the others call on, not languages a reader names. */
const INTERNAL = new Set(['todo', 'jsdoc', 'plain', 'leanpub-md']);

export function syntaxLanguage(name: string): string | undefined {
	const n = name.toLowerCase();
	const lang = ALIASES[n] ?? n;
	return lang in GRAMMARS && !INTERNAL.has(lang) ? lang : undefined;
}

/** The code in coloured pieces; undefined for a language there's no grammar for. */
export function syntaxTokens(
	text: string,
	language: string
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
	if (lang !== 'json')
		for (const token of out)
			if (token.kind === 'string') token.decoded = decodedJson(token.text);
	return out;
}

/** A quoted literal of base64, at least as long as `{"a":1}` encodes to. */
const QUOTED_BASE64 = /^(['"`])([A-Za-z0-9+/_-]{12,}={0,2})\1$/;

/**
 * The JSON a string literal holds as base64 (`from_base64('eyJ…')`), indented as written:
 * re-serialized, a number past 2^53 would change. Plain text stays encoded, as values' does:
 * most IDs decode too.
 */
function decodedJson(literal: string): SyntaxToken[] | undefined {
	const m = QUOTED_BASE64.exec(literal);
	if (!m || parseBase64Json(m[2]) === undefined) return undefined;
	const text = decodeBase64(m[2])!;
	const indented = applyEdits(
		text,
		format(text, undefined, { tabSize: 2, insertSpaces: true })
	);
	return syntaxTokens(indented, 'json');
}

/** Text for HTML content and for a double-quoted attribute. */
export const escapeHtml = (s: string) =>
	s
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');

const tokensHtml = (tokens: SyntaxToken[]): string =>
	tokens
		.map((token) => {
			const html = token.kind
				? `<span class="au-syntax-${token.kind}">${escapeHtml(token.text)}</span>`
				: escapeHtml(token.text);
			if (!token.decoded) return html;
			// The decoded JSON, marked as ours; the badge's click swaps in the literal as written.
			return (
				`<span class="au-decoded">`
				+ `<button type="button" class="au-decoded-toggle badge info" aria-pressed="false" data-title="${escapeHtml(t('value.decodedInCode'))}">${escapeHtml(t('value.encodedBase64Json'))}</button>`
				+ `<span class="au-decoded-text">${tokensHtml(token.decoded)}</span>`
				+ `<span class="au-decoded-original" hidden>${html}</span>`
				+ `</span>`
			);
		})
		.join('');

/** Past this, a span per coloured piece weighs the page down: the code shows uncoloured. */
const MAX_COLOURED = 200_000;

/**
 * The code as HTML: its text escaped, each coloured piece in an `au-syntax-<kind>` span.
 * Undefined for a language without a grammar, or for code past `MAX_COLOURED`.
 */
export function syntaxHtml(text: string, language: string): string | undefined {
	if (text.length > MAX_COLOURED) return undefined;
	const tokens = syntaxTokens(text, language);
	return tokens && tokensHtml(tokens);
}
