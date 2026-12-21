// Lists the site's pages for search engines, written out at build time from the routes themselves.
import type { PrerenderOption } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { publicPages } from '../public-pages';
import { SITE } from '../site';

export const prerender: PrerenderOption = true;

export const GET: RequestHandler = () =>
	new Response(
		`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${publicPages
	.map((p) => `\t<url>\n\t\t<loc>${SITE}${p.slice(1)}</loc>\n\t</url>\n`)
	.join('')}</urlset>
`,
		{ headers: { 'content-type': 'application/xml' } }
	);
