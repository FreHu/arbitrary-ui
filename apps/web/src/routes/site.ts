// Holds what the site's pages share: where they live, and which of them a search should find.
import { SITE } from '@arbitrary-ui/core/site';

export { SITE };

/** Names the image that scripts/og-image.ts writes from the landing page. */
export const PREVIEW_IMAGE = `${SITE}og.png`;

const pages = import.meta.glob<{ ssr?: boolean; prerender?: boolean }>(
	'./**/+page.ts',
	{ eager: true }
);

/**
 * Lists the pages written out as HTML at build time, by address (`/`, `/business`): a page to find
 * from a search. The app is written out as an empty shell and isn't one.
 */
export const publicPages = Object.entries(pages)
	.filter(([, m]) => m.ssr && m.prerender)
	.map(([path]) => path.slice(1).replace(/\/?\+page\.ts$/, '') || '/')
	.sort();
