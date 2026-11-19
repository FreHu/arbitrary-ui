// Writes, after `vite build`, the pages' Content-Security-Policy as an HTTP header too, in build/_headers
// for Cloudflare. Taken from the meta tags SvelteKit wrote, so the two can't drift apart. As a
// header it can also forbid other sites from framing the page, which a meta tag can't.
// One header covers every page, so it allows each page's hashed inline script: a page's own
// policy, from its meta tag, still allows only its own.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const pages = readdirSync('build').filter((f) => f.endsWith('.html'));
const policies = pages.map((page) => {
	const csp =
		/<meta http-equiv="content-security-policy" content="([^"]+)"/.exec(
			readFileSync(`build/${page}`, 'utf8')
		)?.[1];
	if (!csp) throw new Error(`build/${page} has no Content-Security-Policy`);
	return { page, directives: csp.split(/;\s*/).filter(Boolean) };
});

const hashes = new Set<string>();
const withoutHashes = policies.map(({ page, directives }) => ({
	page,
	rest: directives
		.map((d) => {
			if (!d.startsWith('script-src ')) return d;
			const sources = d.split(' ').slice(1);
			for (const s of sources) if (s.startsWith("'sha256-")) hashes.add(s);
			return sources.filter((s) => !s.startsWith("'sha256-")).join(' ');
		})
		.join('; ')
}));
const [first] = withoutHashes;
if (!first) throw new Error('build has no pages');
for (const p of withoutHashes)
	if (p.rest !== first.rest)
		throw new Error(
			`build/${p.page} and build/${first.page} differ in more than their script hashes`
		);

const csp = policies[0].directives
	.map((d) =>
		d.startsWith('script-src ')
			? [
					'script-src',
					...d
						.split(' ')
						.slice(1)
						.filter((s) => !s.startsWith("'sha256-")),
					...[...hashes].sort()
				].join(' ')
			: d
	)
	.join('; ');

writeFileSync(
	'build/_headers',
	[
		'/*',
		`  Content-Security-Policy: ${csp}; frame-ancestors 'none'`,
		'  Referrer-Policy: no-referrer',
		'  X-Content-Type-Options: nosniff',
		// The app is an empty shell until its script runs: search results lead to the landing page.
		'/app',
		'  X-Robots-Tag: noindex',
		''
	].join('\n')
);
console.log(`wrote build/_headers for ${pages.join(', ')}`);
