// Colors code as syntax.ts does, and shows the JSON a string literal holds as base64 in its place,
// with a badge that swaps the literal back: what the viewer's code blocks and values use.
import { applyEdits, format } from 'jsonc-parser';
import { t } from '../../i18n/language.svelte';
import { delimiterOf } from '../formats/csv';
import { decodeBase64, parseBase64Json } from '../formats/encoded';
import { escapeHtml } from './escape-html';
import {
	syntaxHtml as grammarHtml,
	syntaxTokens as grammarTokens,
	syntaxLanguage,
	type SyntaxRender
} from './syntax';

export {
	loadSyntax,
	syntaxLanguage,
	type SyntaxKind,
	type SyntaxRender,
	type SyntaxToken
} from './syntax';

/** Guesses a CSV's delimiter as its parser does; none for another language. */
const delimiterFor = (text: string, language: string) =>
	syntaxLanguage(language) === 'csv' ? delimiterOf(text) : undefined;

/** Splits code into colored pieces as syntax.ts does, a CSV's columns told apart by its delimiter. */
export const syntaxTokens = (text: string, language: string) =>
	grammarTokens(text, language, delimiterFor(text, language));

/** Matches a quoted literal of base64, at least as long as `{"a":1}` encodes to. */
const QUOTED_BASE64 = /^(['"`])([A-Za-z0-9+/_-]{12,}={0,2})\1$/;

/**
 * Shows the JSON a string literal holds as base64 (`from_base64('eyJ…')`) in its place, indented as
 * written: re-serialized, a number past 2^53 would change. Marked as ours; the badge's click swaps in
 * the literal as written. Plain text stays encoded, as values' does: most IDs decode too.
 */
function decodedJson(literal: string) {
	const m = QUOTED_BASE64.exec(literal);
	if (!m || parseBase64Json(m[2]) === undefined) return undefined;
	const text = decodeBase64(m[2])!;
	const indented = applyEdits(
		text,
		format(text, undefined, { tabSize: 2, insertSpaces: true })
	);
	const json = grammarHtml(indented, 'json') ?? escapeHtml(indented);
	return (asWritten: string) =>
		`<span class="au-decoded">`
		+ `<button type="button" class="au-decoded-toggle badge info" aria-pressed="false" data-title="${escapeHtml(t('value.decodedInCode'))}">${escapeHtml(t('value.encodedBase64Json'))}</button>`
		+ `<span class="au-decoded-text">${json}</span>`
		+ `<span class="au-decoded-original" hidden>${asWritten}</span>`
		+ `</span>`;
}

/**
 * Turns code into HTML as syntax.ts does, base64 JSON decoded in place and a CSV's columns told apart
 * by the delimiter its parser guesses. Undefined for a language without a grammar, or for code past
 * its size limit.
 */
export function syntaxHtml(
	text: string,
	language: string,
	render: SyntaxRender = {}
): string | undefined {
	const lang = syntaxLanguage(language);
	return grammarHtml(text, language, {
		...render,
		delimiter: delimiterFor(text, language),
		...(lang !== 'json' && lang !== 'jsonc' && { swap: decodedJson })
	});
}
