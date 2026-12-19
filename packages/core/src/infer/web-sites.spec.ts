import { describe, expect, it } from 'vitest';
import { allowsSite, domainEntries, readSite, siteChoices } from './web-sites';

describe('allowsSite', () => {
	const cases: [string[], string, boolean][] = [
		[[], 'https://example.com/a.png', false],
		[['*'], 'https://example.com/a.png', true],
		[['*'], 'http://example.com/a.png', true],
		[['*'], 'data:image/png;base64,AAAA', false],
		[['example.com'], 'https://example.com/a.png', true],
		[['example.com'], 'http://example.com/a.png', true],
		[['example.com'], 'https://EXAMPLE.com/a.png', true],
		[['Example.COM'], 'https://example.com/a.png', true],
		[['example.com'], 'https://cdn.example.com/a.png', false],
		[['example.com'], 'https://evilexample.com/a.png', false],
		[['example.com'], 'https://example.com.evil.test/a.png', false],
		// As in a policy: subdomains only, at any depth.
		[['*.example.com'], 'https://example.com/a.png', false],
		[['*.example.com'], 'https://cdn.example.com/a.png', true],
		[['*.example.com'], 'https://a.b.example.com/a.png', true],
		[['*.example.com'], 'https://evilexample.com/a.png', false],
		[domainEntries('example.com'), 'https://example.com/a.png', true],
		[domainEntries('example.com'), 'https://cdn.example.com/a.png', true],
		[['https://example.com'], 'http://example.com/a.png', false],
		[['http://example.com'], 'http://example.com/a.png', true],
		// A port: as written, any with `*`, else the scheme's own.
		[['example.com'], 'https://example.com:8443/a.png', false],
		[['example.com:8443'], 'https://example.com:8443/a.png', true],
		[['example.com:*'], 'https://example.com:8443/a.png', true],
		[['example.com:8443'], 'https://example.com/a.png', false],
		// A path: ending in `/`, that folder and below; else that file.
		[['example.com/img/'], 'https://example.com/img/a/b.png', true],
		[['example.com/img/'], 'https://example.com/other.png', false],
		[['example.com/img/a.png'], 'https://example.com/img/a.png', true],
		[['example.com/img/a.png'], 'https://example.com/img/a.png.evil', false],
		// A user name before `@` reads as a site it isn't.
		[['bank.example.com'], 'https://bank.example.com@evil.test/a.png', false],
		[['evil.test'], 'https://bank.example.com@evil.test/a.png', false],
		[['bücher.example'], 'https://xn--bcher-kva.example/a.png', true],
		[['xn--bcher-kva.example'], 'https://bücher.example/a.png', true],
		[['192.168.1.4:8080'], 'http://192.168.1.4:8080/a.png', true],
		[['not a site', 'example.com'], 'https://example.com/a.png', true],
		[['*.'], 'https://example.com/a.png', false],
		[['localhost'], 'http://localhost/a.png', true],
		[['example.com'], 'http://localhost/a.png', false],
		[['example.com'], 'not a url', false]
	];
	it.each(cases)('%j lets %s load: %s', (sites, url, allowed) => {
		expect(allowsSite(sites, url)).toBe(allowed);
	});
});

describe('readSite', () => {
	it('reads what a policy writes, and nothing else', () => {
		expect(readSite('*.example.com')).toEqual({
			scheme: undefined,
			host: 'example.com',
			subdomains: true,
			port: undefined,
			path: undefined
		});
		for (const bad of [
			'',
			'*.',
			'example..com',
			'user@example.com',
			'ftp://example.com',
			'exa mple.com',
			'example.com?x=1',
			'cdn.*.example.com'
		])
			expect(readSite(bad), bad).toBeUndefined();
	});
});

describe('siteChoices', () => {
	// What the Public Suffix List gives, for the hosts asked about here.
	const domains: Record<string, string> = {
		'www.bbc.co.uk': 'bbc.co.uk',
		'cdn.example.com': 'example.com',
		'example.com': 'example.com',
		'x.alice.github.io': 'alice.github.io'
	};
	const domainOf = (host: string) => domains[host];

	it('offers the site, and its domain with the subdomains when that is wider', () => {
		expect(siteChoices('https://www.bbc.co.uk/a.png', domainOf)).toEqual({
			site: 'www.bbc.co.uk',
			domain: 'bbc.co.uk'
		});
		expect(siteChoices('https://x.alice.github.io/a.png', domainOf)).toEqual({
			site: 'x.alice.github.io',
			domain: 'alice.github.io'
		});
		expect(siteChoices('https://example.com/a.png', domainOf)).toEqual({
			site: 'example.com'
		});
	});

	it('offers a site on its own port by itself, and nothing for what the list cannot name', () => {
		expect(siteChoices('https://cdn.example.com:8443/a.png', domainOf)).toEqual(
			{ site: 'cdn.example.com:8443' }
		);
		expect(siteChoices('http://10.0.0.2/a.png', () => null)).toEqual({
			site: '10.0.0.2'
		});
		expect(
			siteChoices('https://bank.example.com@evil.test/a.png', domainOf)
		).toBeUndefined();
		expect(siteChoices('data:image/png,AAAA', domainOf)).toBeUndefined();
	});

	it('names what it offers so the list lets exactly that load', () => {
		const url = 'https://cdn.example.com:8443/a.png';
		const { site } = siteChoices(url, domainOf)!;
		expect(allowsSite([site], url)).toBe(true);
	});
});
