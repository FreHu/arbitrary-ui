import {
	tokenizeWith,
	type ShjGrammar,
	type ShjLanguageData,
	type ShjToken
} from '@speed-highlight/core/tokenize';
import * as languages from '@speed-highlight/core/languages';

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
		(t, k) => {
			if (!t) return;
			const kind = k && KINDS[k];
			const last = out[out.length - 1];
			if (last && last.kind === kind) last.text += t;
			else out.push(kind ? { text: t, kind } : { text: t });
		},
		{ languages: GRAMMARS }
	);
	return out;
}

export const escapeHtml = (s: string) =>
	s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Past this, a span per coloured piece weighs the page down: the code shows uncoloured. */
const MAX_COLOURED = 200_000;

/**
 * The code as HTML: its text escaped, each coloured piece in an `au-syntax-<kind>` span.
 * Undefined for a language without a grammar, or for code past `MAX_COLOURED`.
 */
export function syntaxHtml(text: string, language: string): string | undefined {
	if (text.length > MAX_COLOURED) return undefined;
	return syntaxTokens(text, language)
		?.map((t) =>
			t.kind
				? `<span class="au-syntax-${t.kind}">${escapeHtml(t.text)}</span>`
				: escapeHtml(t.text)
		)
		.join('');
}
