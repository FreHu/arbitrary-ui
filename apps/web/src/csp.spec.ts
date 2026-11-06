import { describe, expect, it } from 'vitest';
import { CSP_DIRECTIVES } from './csp';

// Sources that stay on this machine: the page's own origin, the data itself, local blobs.
const LOCAL = new Set(['self', 'data:', 'blob:', 'none', 'unsafe-inline']);

describe('the CSP', () => {
	it('lets nothing load from another origin, except audio played on a click', () => {
		const remote = Object.entries(CSP_DIRECTIVES ?? {})
			.filter(([name]) => name !== 'media-src')
			.flatMap(([name, sources]) =>
				(Array.isArray(sources) ? sources : [])
					.filter((s) => !LOCAL.has(String(s)))
					.map((s) => `${name} ${String(s)}`)
			);
		expect(remote).toEqual([]);
	});
	it('falls back to self, and sends no form anywhere', () => {
		expect(CSP_DIRECTIVES?.['default-src']).toEqual(['self']);
		expect(CSP_DIRECTIVES?.['form-action']).toEqual(['none']);
	});
});
