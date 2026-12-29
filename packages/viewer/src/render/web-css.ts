import {
	allowsEverySite,
	allowsSite,
	type WebSites
} from '@arbitrary-ui/core/infer/web-sites';

/** Says where CSS may load from: a list of sites, or an answer per address. */
export type LoadsFrom = WebSites | ((url: string) => boolean);

const mayLoadFrom = (from: LoadsFrom, url: string) =>
	typeof from === 'function' ? from(url) : allowsSite(from, url);

/**
 * Writes the selector of one preview's root, which its theme and its file's CSS nest under: the
 * shared `.au-root` would reach every viewer on the page (the web app's Files pane among them).
 */
export const rootScope = (id: string) => `.au-root[data-au-root="${id}"]`;

/**
 * Returns the CSS a document brings (the file's own beside it, a theme) as the page may take it: without
 * what would load from a site the reader hasn't allowed (WebMedia's `sites`). Walked as the browser
 * parsed it, so escapes (`u\72l(`), comments and quotes can't hide an address.
 */
export const cssForPage = (css: string, sites: WebSites): string =>
	pageCss(css, sites).css;

/** Returns cssForPage's CSS, and the addresses it took out, each once: what the page may offer to load. */
export function pageCss(
	css: string,
	sites: LoadsFrom
): { css: string; blocked: string[] } {
	if (!css.trim() || (typeof sites !== 'function' && allowsEverySite(sites)))
		return { css, blocked: [] };
	const sheet = new CSSStyleSheet();
	// Drops @import: a constructed sheet has none.
	sheet.replaceSync(css);
	const blocked = stripBlocked(sheet, sites);
	return {
		css: [...sheet.cssRules].map((r) => r.cssText).join('\n'),
		blocked
	};
}

/**
 * Nests `css` under the selector `scope`, as pageCss returns it. Only that one rule is kept: an extra `}`
 * ends it early, and the rules after would style the page around the preview.
 */
export function scopedCss(
	scope: string,
	css: string,
	sites: LoadsFrom
): { css: string; blocked: string[] } {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(`${scope} {\n${css}\n}`);
	return pageCss(sheet.cssRules[0]?.cssText ?? '', sites);
}

/** Takes out of `sheet` what loads from a site that isn't allowed, and returns those addresses, each once. */
function stripBlocked(sheet: CSSStyleSheet, sites: LoadsFrom): string[] {
	const out = new Set<string>();
	const blocked = (text: string) => {
		const found = addressesIn(text)
			.map((a) => blockedUrl(a, sites))
			.filter((u) => u !== undefined);
		for (const u of found) out.add(u);
		return found.length > 0;
	};
	strip(sheet.cssRules, sheet, blocked);
	return [...out];
}

type RuleOwner = { deleteRule(index: number): void };
type Blocked = (css: string) => boolean;

function strip(rules: CSSRuleList, owner: RuleOwner, blocked: Blocked) {
	for (let i = rules.length - 1; i >= 0; i--) {
		const rule = rules[i];
		const style = 'style' in rule ? (rule.style as CSSStyleDeclaration) : null;
		if (style) stripDeclarations(style, blocked);
		if ('cssRules' in rule)
			strip(
				rule.cssRules as CSSRuleList,
				rule as unknown as RuleOwner,
				blocked
			);
		// The rest (@property's initial value, @counter-style's symbols…): the whole rule.
		else if (!style && blocked(rule.cssText)) owner.deleteRule(i);
	}
}

function stripDeclarations(style: CSSStyleDeclaration, blocked: Blocked) {
	if (!blocked(style.cssText)) return;
	for (const name of [...style])
		if (blocked(style.getPropertyValue(name))) style.removeProperty(name);
	if (!blocked(style.cssText)) return;
	// A shorthand with a var() in it holds its value itself, its longhands read empty.
	for (const name of [...style])
		if (!style.getPropertyValue(name)) style.removeProperty(name);
	if (blocked(style.cssText)) style.cssText = '';
}

/**
 * Returns the full address when the page would fetch `address` from another site than its own (http or
 * https), one the reader hasn't allowed; else undefined.
 */
function blockedUrl(address: string, sites: LoadsFrom): string | undefined {
	let url: URL;
	try {
		url = new URL(address.trim(), document.baseURI);
	} catch {
		return undefined;
	}
	return (url.protocol === 'http:' || url.protocol === 'https:')
		&& url.origin !== new URL(document.baseURI).origin
		&& !mayLoadFrom(sites, url.href)
		? url.href
		: undefined;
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
