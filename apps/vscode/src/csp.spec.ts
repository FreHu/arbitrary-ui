import { describe, expect, it } from 'vitest';
import { webviewCsp } from './csp';

const directives = new Map(
	webviewCsp('https://file+.vscode-resource.vscode-cdn.net', 'n0nce')
		.split('; ')
		.map((d) => {
			const [name, ...sources] = d.split(' ');
			return [name, sources] as const;
		})
);

describe("the preview's security policy", () => {
	it('falls back to nothing, and runs only its own script', () => {
		expect(directives.get('default-src')).toEqual(["'none'"]);
		expect(directives.get('script-src')).toEqual(["'nonce-n0nce'"]);
	});

	it('fetches nothing, and loads no image or sound from the web: the webview tells the viewer so', () => {
		expect(directives.has('connect-src')).toBe(false);
		for (const name of ['img-src', 'media-src', 'font-src'])
			expect(
				directives.get(name)?.filter((s) => /^(https?:|\*)/.test(s)),
				name
			).toEqual(
				name === 'media-src'
					? []
					: ['https://file+.vscode-resource.vscode-cdn.net']
			);
		expect(directives.get('media-src')).toEqual(['data:', 'blob:']);
	});
});
