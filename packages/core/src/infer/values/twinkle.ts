// Colors code with twinkleplop's grammars where it has one for the language, and CSV by column with
// a grammar of our own: syntax.ts asks here first and falls back to speed-highlight.
import {
	create_language,
	fallback,
	goto,
	match,
	on,
	type GrammarState
} from '@twinkleplop/core';
import { compile, define_grammar } from '@twinkleplop/core/compile';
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
import type { TwinkleLanguage } from './twinkle-languages';

/** Holds what a tokenizer returns: [type, start, end] triplets, and the type names they index. */
interface Tokenized {
	tokens: Uint32Array;
	token_types: string[];
}
type Tokenizer = (input: string) => Tokenized;
type Factory = () => Tokenizer;

/** Lists twinkleplop's languages by the names syntax.ts gives them; CSV's grammar is ours. */
const FACTORIES: Record<Exclude<TwinkleLanguage, 'csv' | 'tsv'>, Factory> = {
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

/** Retypes a JSON string followed by `:` as a key, as speed-highlight's grammar colors it. */
function jsonKeys(tokens: SyntaxToken[]) {
	for (let i = 0; i < tokens.length; i++) {
		if (tokens[i].kind !== 'string') continue;
		let j = i + 1;
		while (j < tokens.length && !tokens[j].kind && !tokens[j].text.trim()) j++;
		if (tokens[j]?.text.trimStart().startsWith(':'))
			tokens[i].kind = 'variable';
	}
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
	let tokenize: Tokenizer | undefined;
	if (lang === 'csv' || lang === 'tsv')
		tokenize = csvTokenizer(lang === 'tsv' ? '\t' : delimiter || ',');
	else if (Object.hasOwn(FACTORIES, lang)) {
		tokenize = made.get(lang);
		if (!tokenize) {
			const make = FACTORIES[lang as keyof typeof FACTORIES];
			tokenize = make();
			made.set(lang, tokenize);
		}
	}
	if (!tokenize) return undefined;
	const { tokens, token_types } = tokenize(text);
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
		push(text.slice(start, end), KINDS[token_types[tokens[i]]]);
		at = Math.max(at, end);
	}
	push(text.slice(at), undefined);
	if (lang === 'json' || lang === 'jsonc') jsonKeys(out);
	return out;
}
