// The viewer's stylesheet is written for a page of its own: inside a shadow root `:root` matches
// nothing, and Chromium ignores the fonts it declares.

/** Names the element inside the shadow root the viewer draws in; it carries `data-color-scheme` and `data-fonts`. */
export const PAGE_CLASS = 'au-page';

/** Rewrites CSS written for a page so it works inside the shadow root: its `:root` is the viewer's element. */
export const scoped = (css: string) =>
	css.replace(/:root(?![\w-])/g, `.${PAGE_CLASS}`);

/**
 * Picks out the rules that only count in the document: `@font-face` and `@property`, which Chromium ignores
 * in a shadow root. A font of a family in `pageHas` is left out: the page's own faces serve, and the
 * browser fetches the files once.
 */
export function documentRules(
	rules: CSSRuleList,
	pageHas: ReadonlySet<string> = new Set()
): string[] {
	const out: string[] = [];
	for (const rule of rules) {
		if (rule instanceof CSSFontFaceRule) {
			if (!pageHas.has(familyName(rule.style.getPropertyValue('font-family'))))
				out.push(rule.cssText);
		} else if (rule instanceof CSSPropertyRule) out.push(rule.cssText);
		else if (rule instanceof CSSGroupingRule)
			out.push(...documentRules(rule.cssRules, pageHas));
	}
	return out;
}

/** Gives a font family's name as written, without its quotes: `"Inter Variable"` is `Inter Variable`. */
export const familyName = (family: string) =>
	family.trim().replace(/^(["'])(.*)\1$/, '$2');

/** Lists the font families the page declares itself (its stylesheets' `@font-face`), by name. */
export const pageFamilies = (fonts: Iterable<FontFace>): Set<string> =>
	new Set([...fonts].map((f) => familyName(f.family)));

/** Holds one stylesheet for every viewer on the page; rules only the document honours go there once. */
let cached: { cssText: string; sheet: CSSStyleSheet } | undefined;
export function sheetOf(cssText: string): CSSStyleSheet {
	if (cached?.cssText === cssText) return cached.sheet;
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(scoped(cssText));
	const page = new CSSStyleSheet();
	page.replaceSync(
		documentRules(sheet.cssRules, pageFamilies(document.fonts)).join('\n')
	);
	if (!document.adoptedStyleSheets.includes(page))
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, page];
	cached = { cssText, sheet };
	return sheet;
}
