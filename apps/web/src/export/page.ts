import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
import { withUsedFonts } from './fonts';

/**
 * What an exported page shows: the document as read, and how the app was showing it. The value
 * rather than the text, so the page needs no parser for YAML, CSV or logs; integers beyond 2^53
 * stay exact (written bare, read back by parseJson). `catalogs` holds the one language shown.
 */
export interface ExportedDoc extends ViewerSettings {
	title: string;
	value: unknown;
}

/** An exported page's title, and its file's name: the `heading` hint, else the document's name. */
export const pageTitle = (hints: Hints, name: string) =>
	hints.$?.heading?.trim() || name;

/** The element the page's document sits in, as JSON. */
export const DOC_ID = 'au-doc';

/**
 * JSON that can't end the script element it sits in: `<` is escaped, so neither `</script>` nor
 * `<!--` survives in it.
 */
export const scriptJson = (value: unknown) =>
	stringify(value).replaceAll('<', '\\' + 'u003c');

/** A script's code that can sit inline: `</script` inside strings or regexes would close it. */
export const inlineScript = (js: string) =>
	js.replace(/<\/script/gi, '<\\/script');

const escapeHtml = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One self-contained page: the renderer's code and styles inline, the document beside them. */
export function exportHtml(
	runtime: { js: string; css: string },
	doc: ExportedDoc
): string {
	const json = scriptJson(doc);
	// An unset format locale is the reader's, unknown here: what it writes in another script falls
	// back to a system font, as it does in the body font, which has no such subsets at all.
	const locales = [doc.format.locale, doc.language].filter(
		(l): l is string => !!l
	);
	const css = withUsedFonts(runtime.css, json, locales);
	return `<!doctype html>
<html lang="${escapeHtml(doc.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(doc.title)}</title>
<style>${css.replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body class="bg-canvas text-ink">
<div id="app"></div>
<script type="application/json" id="${DOC_ID}">${json}</script>
<script>${inlineScript(runtime.js)}</script>
</body>
</html>
`;
}
