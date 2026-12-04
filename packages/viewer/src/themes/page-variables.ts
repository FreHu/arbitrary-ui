/**
 * Returns a theme's colors for the page around the preview: the variables it sets on `&`, and on
 * `:root[…] &` for dark mode, set on `:root` instead, where a host's own header and sidebar read
 * the same palette. Only variables cross over: a theme's rules still reach the preview only.
 * Read through the browser's CSS parser, so a theme's syntax is taken as the preview takes it.
 */
export function pageVariables(themeCss: string): string {
	if (!themeCss.trim()) return '';
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(`.au-root {\n${themeCss}\n}`);
	const root = [...sheet.cssRules].find(
		(r): r is CSSStyleRule =>
			r instanceof CSSStyleRule && r.selectorText === '.au-root'
	);
	if (!root) return '';
	const out: string[] = [];
	const add = (selector: string, style: CSSStyleDeclaration, at: string[]) => {
		const vars = [...style]
			.filter((p) => p.startsWith('--'))
			.map((p) => `\t${p}: ${style.getPropertyValue(p).trim()};`);
		if (!vars.length) return;
		const rule = `${selector} {\n${vars.join('\n')}\n}`;
		out.push(at.reduceRight((inner, wrap) => `${wrap} {\n${inner}\n}`, rule));
	};
	const walk = (rules: CSSRuleList, at: string[]) => {
		for (const r of rules) {
			if (r instanceof CSSStyleRule) {
				const selector = pageSelector(r.selectorText);
				if (selector) add(selector, r.style, at);
			} else if (r instanceof CSSMediaRule)
				walk(r.cssRules, [...at, `@media ${r.conditionText}`]);
			else if (r instanceof CSSSupportsRule)
				walk(r.cssRules, [...at, `@supports ${r.conditionText}`]);
			// Declarations written between nested rules.
			else if ('style' in r && !('selectorText' in r))
				add(':root', (r as CSSRule & { style: CSSStyleDeclaration }).style, at);
		}
	};
	add(':root', root.style, []);
	walk(root.cssRules, []);
	return out.join('\n');
}

/** Turns `&` into `:root` and `:root[data-color-scheme='dark'] &` into `:root[data-color-scheme='dark']`; any other context, none. */
function pageSelector(selector: string): string | undefined {
	const parts = selector
		.split(',')
		.map((s) => s.trim())
		.map((s) => (s === '&' ? ':root' : /^(:root\S*)\s+&$/.exec(s)?.[1]))
		.filter((s) => s !== undefined);
	return parts.length ? parts.join(', ') : undefined;
}
