import { describe, expect, it } from 'vitest';
import { webviewCsp } from './csp';

const OWN = 'https://file+.vscode-resource.vscode-cdn.net';

const directives = new Map(
	webviewCsp(OWN, 'n0nce')
		.split('; ')
		.map((d) => {
			const [name, ...sources] = d.split(' ');
			return [name, sources] as const;
		})
);

/** Tells whether a source reaches past the extension's own files and the page's data: a site, a scheme, any. */
const remote = (s: string) => s !== OWN && /^(https?:|wss?:|\*)/.test(s);

describe("the preview's security policy", () => {
	it('falls back to nothing, and runs only its own scripts', () => {
		expect(directives.get('default-src')).toEqual(["'none'"]);
		expect(directives.get('script-src')).toEqual(["'nonce-n0nce'", OWN]);
	});

	it('fetches nothing', () => {
		expect(directives.has('connect-src')).toBe(false);
	});

	it('loads only images and sounds from the web, and those only over HTTPS', () => {
		const fromWeb = Object.fromEntries(
			[...directives].map(([name, sources]) => [name, sources.filter(remote)])
		);
		expect(fromWeb).toEqual({
			...Object.fromEntries([...directives.keys()].map((n) => [n, []])),
			'img-src': ['https:'],
			'media-src': ['https:']
		});
		expect(directives.get('img-src')).toEqual([
			OWN,
			'data:',
			'blob:',
			'https:'
		]);
		expect(directives.get('media-src')).toEqual(['data:', 'blob:', 'https:']);
	});
});
