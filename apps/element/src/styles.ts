// The viewer's stylesheet is written for a page of its own: inside a shadow root `:root` matches
// nothing, and Chromium ignores the fonts it declares.

/** Names the element inside the shadow root the viewer draws in; it carries `data-theme` and `data-fonts`. */
export const PAGE_CLASS = 'au-page';

/** Rewrites CSS written for a page so it works inside the shadow root: its `:root` is the viewer's element. */
export const scoped = (css: string) =>
	css.replace(/:root(?![\w-])/g, `.${PAGE_CLASS}`);

/**
 * Picks out the rules that only count in the document: `@font-face` and `@property`, which Chromium ignores
 * in a shadow root.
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
