// Lists the site's pages a search should find, for the sitemap. Kept apart from site.ts: the
// glob imports every page's +page.ts, and the app's pulls in the UI's catalogs and settings.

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
