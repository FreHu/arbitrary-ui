/**
 * Returns the CSS a document brings (the file's own beside it, a theme) as the page may take it: while the
 * reader hasn't turned web media on (WebMedia), without what would load from the web. Walked as the
 * browser parsed it, so escapes (`u\72l(`), comments and quotes can't hide an address.
 */
export function cssForPage(css: string, webMediaOn: boolean): string {
	if (webMediaOn || !css.trim()) return css;
	const sheet = new CSSStyleSheet();
	// Drops @import: a constructed sheet has none.
	sheet.replaceSync(css);
	strip(sheet.cssRules, sheet);
	return [...sheet.cssRules].map((r) => r.cssText).join('\n');
}

type RuleOwner = { deleteRule(index: number): void };

function strip(rules: CSSRuleList, owner: RuleOwner) {
	for (let i = rules.length - 1; i >= 0; i--) {
		const rule = rules[i];
		const style = 'style' in rule ? (rule.style as CSSStyleDeclaration) : null;
		if (style) stripDeclarations(style);
		if ('cssRules' in rule)
			strip(rule.cssRules as CSSRuleList, rule as unknown as RuleOwner);
		// The rest (@property's initial value, @counter-style's symbols…): the whole rule.
		else if (!style && namesWebAddress(rule.cssText)) owner.deleteRule(i);
	}
}

function stripDeclarations(style: CSSStyleDeclaration) {
	if (!namesWebAddress(style.cssText)) return;
	for (const name of [...style])
		if (namesWebAddress(style.getPropertyValue(name)))
			style.removeProperty(name);
	if (!namesWebAddress(style.cssText)) return;
	// A shorthand with a var() in it holds its value itself, its longhands read empty.
	for (const name of [...style])
		if (!style.getPropertyValue(name)) style.removeProperty(name);
	if (namesWebAddress(style.cssText)) style.cssText = '';
}

const namesWebAddress = (css: string) => addressesIn(css).some(isWebAddress);

/** Tells whether the page would fetch `address` from another site than its own (http or https). */
function isWebAddress(address: string): boolean {
	let url: URL;
	try {
		url = new URL(address.trim(), document.baseURI);
	} catch {
		return false;
	}
	return (
		(url.protocol === 'http:' || url.protocol === 'https:')
		&& url.origin !== new URL(document.baseURI).origin
	);
}

/**
 * Lists every `url()` and string in a piece of CSS, with escapes read as CSS reads them. A string counts
 * because `image-set("…")`, `@import "…"` and a custom property's value can each be an address.
 */
export function addressesIn(css: string): string[] {
	const out: string[] = [];
	let i = 0;
	const at = (k = 0) => css[i + k] ?? '';
	/** Decodes the escape at `i` (a backslash) and moves `i` past it. */
	const escape = (): string => {
		i++;
		const hex = /^[0-9a-f]{1,6}/i.exec(css.slice(i, i + 6))?.[0];
		if (!hex) return css[i++] ?? '';
		i += hex.length;
		if (/\s/.test(at())) i++;
		const code = parseInt(hex, 16);
		return code && code <= 0x10ffff ? String.fromCodePoint(code) : '�';
	};
	const string = (quote: string): string => {
		let s = '';
		i++;
		while (i < css.length && at() !== quote && at() !== '\n') {
			if (at() === '\\') {
				if (at(1) === '\n') i += 2;
				else s += escape();
			} else s += css[i++];
		}
		i++;
		return s;
	};
	const nameChar = (c: string) => /[\w\-\u0080-￿]/.test(c);
	while (i < css.length) {
		const c = at();
		if (c === '/' && at(1) === '*') {
			const end = css.indexOf('*/', i + 2);
			i = end < 0 ? css.length : end + 2;
		} else if (c === '"' || c === "'") out.push(string(c));
		else if (nameChar(c) || (c === '\\' && at(1) !== '\n')) {
			let name = '';
			while (i < css.length && (nameChar(at()) || at() === '\\'))
				name += at() === '\\' ? escape() : css[i++];
			if (name.toLowerCase() !== 'url' || at() !== '(') continue;
			i++;
			while (/\s/.test(at())) i++;
			// url("…"): the string comes next.
			if (at() === '"' || at() === "'") continue;
			let s = '';
			while (i < css.length && at() !== ')')
				s += at() === '\\' ? escape() : css[i++];
			out.push(s.trim());
		} else i++;
	}
	return out;
}
