// After `vite build`: the page's Content-Security-Policy as an HTTP header too, in build/_headers
// for Cloudflare. Taken from the meta tag SvelteKit wrote, so the two can't drift apart. As a
// header it can also forbid other sites from framing the page, which a meta tag can't.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('build/index.html', 'utf8');
const csp = /<meta http-equiv="content-security-policy" content="([^"]+)"/.exec(
	html
)?.[1];
if (!csp) throw new Error('build/index.html has no Content-Security-Policy');

writeFileSync(
	'build/_headers',
	[
		'/*',
		`  Content-Security-Policy: ${csp}; frame-ancestors 'none'`,
		'  Referrer-Policy: no-referrer',
		'  X-Content-Type-Options: nosniff',
		''
	].join('\n')
);
console.log('wrote build/_headers');
