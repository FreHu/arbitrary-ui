// Crawlers may read everything, and find the pages through the sitemap.
import type { PrerenderOption } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { SITE } from '../site';

export const prerender: PrerenderOption = true;

export const GET: RequestHandler = () =>
	new Response(
		`# allow crawling everything by default
User-agent: *
Disallow:

Sitemap: ${SITE}sitemap.xml
`,
		{ headers: { 'content-type': 'text/plain' } }
	);
