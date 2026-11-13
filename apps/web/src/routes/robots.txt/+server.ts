// Crawlers may read everything, and find the pages through the sitemap.
import { SITE } from '../site';

export const prerender = true;

export const GET = () =>
	new Response(
		`# allow crawling everything by default
User-agent: *
Disallow:

Sitemap: ${SITE}sitemap.xml
`,
		{ headers: { 'content-type': 'text/plain' } }
	);
