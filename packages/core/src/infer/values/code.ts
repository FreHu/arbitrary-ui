import { formatBytes } from './bytes-and-rates';
import { memoLong } from '../memo';
import type { Formatted, FormatOptions } from '../values';

/**
 * Code carried in a string (a theme's CSS, an email's HTML, a logged query) is minified more
 * often than not. Recognized here, then laid out one declaration, tag or clause per line:
 * readable, not a full formatter.
 */
export type CodeLang = 'css' | 'html' | 'xml' | 'sql';

/** Shorter strings read fine as they are. */
const MIN_LENGTH = 80;

/**
 * Matches a selector and its body, both bounded: unbounded, a long run without a brace makes the regex
 * retry from every position, and two million characters take minutes.
 */
const CSS_RULE = /([^{};]{1,300})\{([^{}]{0,2000})\}/g;
/**
 * Matches the end of a selector or an at-rule's prelude: a name, `*`, `]`, `)` or a keyframe's `%`.
 * A type quoted in prose (`type '{ id: string; }'`) or a union (`| { … }`) ends otherwise.
 */
const SELECTOR_END = /[\p{L}\p{N}_*\])%-]\s*$/u;

/**
 * Decides whether text before a brace can be a selector or an at-rule's prelude. A colon followed by
 * a space outside parentheses is prose's label (`AssertionError: expected {`): a pseudo-class takes
 * its name at once (`a:hover`), and a media query's `(min-width: 600px)` sits in parentheses.
 */
const isSelector = (s: string) =>
	SELECTOR_END.test(s) && !/:\s/.test(s.replace(/\([^()]*\)/g, ''));
/**
 * Matches a declaration's property where one starts: the body's start or after a `;`, comments
 * allowed before it. Prose in braces has a colon too, but mid-sentence ("…columns:").
 */
const DECLARATION = /(?:^|;)\s*(?:\/\*[^*]{0,500}\*\/\s*)*[a-z-]+\s*:/i;
/**
 * Matches a rule opening the string with three declarations: one rule can run past what is read
 * (a theme's thousands of custom properties), so its closing brace is never seen.
 */
const OPENING_RULE = /^([^{};]{1,300})\{(?:\s*[\w-]+\s*:[^;{}]{1,500};){3}/;
/** Limits how much is read to recognize code by; the checks never read further. */
const HEAD = 4000;
const SQL_START =
	/^\s*(select\b[\s\S]+\bfrom\b|with\s+\w+\s+as\s*\(|insert\s+into\b|update\s+\S+\s+set\b|delete\s+from\b|create\s+(or\s+replace\s+)?(table|view|index|function|procedure)\b|alter\s+table\b)/i;

export const detectCode = memoLong((s: string): CodeLang | undefined => {
	if (s.length < MIN_LENGTH) return undefined;
	const t = s.slice(0, HEAD).trimStart();
	if (/^<\?xml\b/i.test(t)) return 'xml';
	if (t.startsWith('<') && /<\/[a-z][\w:-]*\s*>/i.test(t)) {
		if (
			/^<!doctype html|^<(html|head|body|div|span|p|table|a|style|script)\b/i.test(
				t
			)
		)
			return 'html';
		// A namespaced root (`<soap:Envelope>`) is XML; other markup reads as HTML.
		return /^<[a-z][\w-]*:[\w-]+/i.test(t) ? 'xml' : 'html';
	}
	if (SQL_START.test(t)) return 'sql';
	if (!t.includes('{') || !t.includes(':')) return undefined;
	const opening = OPENING_RULE.exec(t);
	if (opening && isSelector(opening[1])) return 'css';
	// Two rules with declarations, or one with several: prose with a brace in it has neither.
	let rules = 0;
	let several = false;
	for (const [, selector, body] of t.matchAll(CSS_RULE)) {
		if (!isSelector(selector) || !DECLARATION.test(body)) continue;
		rules++;
		if (body.includes(';')) several = true;
		if (rules >= 2) return 'css';
	}
	return rules === 1 && several ? 'css' : undefined;
});

export function formatCode(s: string, lang: CodeLang): string {
	if (lang === 'css') return formatCss(s);
	if (lang === 'sql') return formatSql(s);
	return formatMarkup(s);
}

/** Splits outside quotes and comments, so `content: "a;b"` stays one declaration. */
function formatCss(s: string): string {
	const out: string[] = [];
	let line = '';
	let depth = 0;
	const push = () => {
		const l = line.replace(/\s+/g, ' ').trim();
		if (l) out.push('  '.repeat(depth) + l);
		line = '';
	};
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (c === '"' || c === "'") {
			const end = s.indexOf(c, i + 1);
			const stop = end < 0 ? s.length : end + 1;
			line += s.slice(i, stop);
			i = stop - 1;
		} else if (c === '/' && s[i + 1] === '*') {
			const end = s.indexOf('*/', i + 2);
			const stop = end < 0 ? s.length : end + 2;
			line += s.slice(i, stop);
			i = stop - 1;
		} else if (c === '{') {
			line = `${line.trim()} {`;
			push();
			depth++;
		} else if (c === '}') {
			push();
			depth = Math.max(0, depth - 1);
			line = '}';
			push();
		} else if (c === ';') {
			line += ';';
			push();
		} else if (c === '\n' || c === '\r' || c === '\t') {
			line += ' ';
		} else {
			line += c;
		}
	}
	push();
	return out.join('\n');
}

const VOID = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'source',
	'track',
	'wbr'
]);

/** Puts one tag per line with nested tags indented, and text between tags on its own line. */
function formatMarkup(s: string): string {
	const out: string[] = [];
	let depth = 0;
	for (const part of s.split(/(<[^>]*>)/)) {
		const p = part.replace(/\s+/g, ' ').trim();
		if (!p) continue;
		const closing = /^<\//.test(p);
		const tag = /^<([a-z][\w:-]*)/i.exec(p)?.[1]?.toLowerCase();
		const opens =
			!!tag
			&& !closing
			&& !p.endsWith('/>')
			&& !VOID.has(tag)
			&& !/^<[!?]/.test(p);
		if (closing) depth = Math.max(0, depth - 1);
		out.push('  '.repeat(depth) + p);
		if (opens) depth++;
	}
	return out.join('\n');
}

const SQL_CLAUSE =
	/\b(select|from|where|group by|order by|having|limit|offset|union( all)?|values|set|returning|(left |right |full |inner |cross |outer )*join|on conflict)\b/gi;

/** Starts a new line before each clause, outside quoted strings. */
function formatSql(s: string): string {
	const parts = s.split(/('(?:[^']|'')*'|"(?:[^"]|"")*")/);
	return parts
		.map((p, i) =>
			i % 2 ? p : p.replace(/\s+/g, ' ').replace(SQL_CLAUSE, (m) => `\n${m}`)
		)
		.join('')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean)
		.join('\n');
}

export const CODE_NAMES: Record<CodeLang, string> = {
	css: 'CSS',
	html: 'HTML',
	xml: 'XML',
	sql: 'SQL'
};

const isCodeLang = (s: string): s is CodeLang => Object.hasOwn(CODE_NAMES, s);

/**
 * Shows code in a language its file or options name (`ts`, `css`) as a block labeled by it ("TS · 2 KB"),
 * colored where the language is one it knows, as written otherwise. Never guessed past.
 */
export function codeAs(
	s: string,
	language: string,
	o: FormatOptions
): Formatted {
	const named = language.toLowerCase();
	const lang = isCodeLang(named) ? named : undefined;
	return {
		kind: 'code',
		text: s,
		code: {
			lang,
			language: named,
			caption: `${lang ? CODE_NAMES[lang] : language.toUpperCase()} · ${formatBytes(s.length, o.locale)}`
		}
	};
}

/** Shows code in a string, in a language it knows, as a block with "CSS · 6 KB" to label it. */
export function codeIn(s: string, o: FormatOptions): Formatted | undefined {
	const lang = detectCode(s);
	if (!lang) return undefined;
	return {
		kind: 'code',
		text: s,
		code: {
			lang,
			// Characters, not bytes: code is nearly all ASCII, and counting is free.
			caption: `${CODE_NAMES[lang]} · ${formatBytes(s.length, o.locale)}`
		}
	};
}
