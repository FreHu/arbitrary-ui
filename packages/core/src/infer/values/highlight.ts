// Colors code as syntax.ts does, and shows the JSON a string literal holds as base64 in its place,
// with a badge that swaps the literal back: what the viewer's code blocks and values use.
import { applyEdits, format } from 'jsonc-parser';
import { t } from '../../i18n/language.svelte';
import { delimiterOf } from '../formats/csv';
import { decodeBase64, parseBase64Json } from '../formats/encoded';
import { escapeHtml } from './escape-html';
import {
	MAX_COLORED,
	syntaxLanguage,
	syntaxTokens as grammarTokens,
	tokenHtml,
	type SyntaxToken
} from './syntax';

export {
	loadSyntax,
	syntaxLanguage,
	type SyntaxKind,
	type SyntaxToken
} from './syntax';

/** Matches a quoted literal of base64, at least as long as `{"a":1}` encodes to. */
const QUOTED_BASE64 = /^(['"`])([A-Za-z0-9+/_-]{12,}={0,2})\1$/;

/**
 * Decodes the JSON a string literal holds as base64 (`from_base64('eyJ…')`), indented as written:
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
	return grammarTokens(indented, 'json');
}

/**
 * Splits code into colored pieces, a string literal of base64 JSON carrying the JSON it holds, a
 * CSV's columns told apart by the delimiter its parser guesses; returns undefined for a language
 * there's no grammar for.
 */
export const syntaxTokens = (
	text: string,
	language: string
): SyntaxToken[] | undefined =>
	grammarTokens(
		text,
		language,
		decodedJson,
		syntaxLanguage(language) === 'csv' ? delimiterOf(text) : undefined
	);

const tokensHtml = (tokens: SyntaxToken[]): string =>
	tokens
		.map((token) => {
			const html = tokenHtml(token);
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

/**
 * Turns code into HTML: its text escaped, each colored piece in an `au-syntax-<kind>` span, base64
 * JSON decoded in place. Undefined for a language without a grammar, or for code past `MAX_COLORED`.
 */
export function syntaxHtml(text: string, language: string): string | undefined {
	if (text.length > MAX_COLORED) return undefined;
	const tokens = syntaxTokens(text, language);
	return tokens && tokensHtml(tokens);
}
