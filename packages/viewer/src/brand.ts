import { SITE } from '@arbitrary-ui/core/site';
import type { Brand } from './types';

/** Holds the line a host shows when it sets none: the product's name, linking to its site. */
export const PRODUCT_BRAND: Brand = {
	text: 'Arbitrary UI',
	link: SITE
};

/**
 * Picks the line to show under the document: the host's, the product's when unset, none for `false` or
 * blank text. A link that isn't http(s) stays text: an exported page's settings are anyone's to
 * edit, and a `javascript:` link there would run in the page.
 */
export function shownBrand(
	brand: Brand | false | undefined
): { text: string; href?: string } | undefined {
	if (brand === false) return undefined;
	const { text, link } = brand ?? PRODUCT_BRAND;
	if (!text.trim()) return undefined;
	const href = webLink(link);
	return href ? { text, href } : { text };
}

function webLink(link: string | undefined): string | undefined {
	if (!link) return undefined;
	try {
		const url = new URL(link);
		return url.protocol === 'https:' || url.protocol === 'http:'
			? url.href
			: undefined;
	} catch {
		return undefined;
	}
}
