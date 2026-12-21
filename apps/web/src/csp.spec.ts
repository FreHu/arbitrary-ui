import { describe, expect, it } from 'vitest';
import { CSP_DIRECTIVES } from './csp';

// Lists sources that stay on this machine: the page's own origin, the data itself, local blobs.
const LOCAL = new Set(['self', 'data:', 'blob:', 'none', 'unsafe-inline']);

describe('the CSP', () => {
	it('lets nothing load from another origin but images and sounds, which the viewer loads only when the reader asks', () => {
		const remote = Object.entries(CSP_DIRECTIVES ?? {})
			.filter(([name]) => name !== 'media-src' && name !== 'img-src')
			.flatMap(([name, sources]) =>
				(Array.isArray(sources) ? sources : [])
					.filter((s) => !LOCAL.has(String(s)))
					.map((s) => `${name} ${String(s)}`)
			);
		expect(remote).toEqual([]);
		// Fetches are how a page sends a document anywhere: never beyond this machine.
		expect(CSP_DIRECTIVES?.['connect-src']).toEqual(['self', 'data:', 'blob:']);
	});
	it('lets an image or sound from the web through once the reader turned web media on', () => {
		expect(CSP_DIRECTIVES?.['img-src']).toContain('https:');
		expect(CSP_DIRECTIVES?.['media-src']).toContain('https:');
	});
	it('frames only a PDF the reader opened, from a local blob', () => {
		expect(CSP_DIRECTIVES?.['frame-src']).toEqual(['blob:']);
	});
	it('falls back to self, and sends no form anywhere', () => {
		expect(CSP_DIRECTIVES?.['default-src']).toEqual(['self']);
		expect(CSP_DIRECTIVES?.['form-action']).toEqual(['none']);
	});
});
