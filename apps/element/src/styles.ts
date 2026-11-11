// The viewer's stylesheet is written for a page of its own: inside a shadow root `:root` matches
// nothing, and the browser ignores the fonts and registered properties it declares.

/** The element inside the shadow root the viewer draws in; it carries `data-theme` and `data-fonts`. */
export const PAGE_CLASS = 'au-page';

/** CSS written for a page, made to work inside the shadow root: its `:root` is the viewer's element. */
export const scoped = (css: string) =>
	css.replace(/:root(?![\w-])/g, `.${PAGE_CLASS}`);

/**
 * The rules that only count in the document: `@font-face` (Chromium ignores it in a shadow root)
 * and `@property` (registered properties are the document's; Tailwind's shadows, rings and
 * transforms read them).
 */
export function documentRules(rules: CSSRuleList): string[] {
	const out: string[] = [];
	for (const rule of rules) {
		if (rule instanceof CSSFontFaceRule || rule instanceof CSSPropertyRule)
			out.push(rule.cssText);
		else if (rule instanceof CSSGroupingRule)
			out.push(...documentRules(rule.cssRules));
	}
	return out;
}
