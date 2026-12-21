import { describe, expect, it } from 'vitest';
import { framesPdf, refusesBlobFrame } from './frames-here';

describe('framesPdf', () => {
	it.each([
		['the web app', 'https://arbitrary-ui.com', 'https:', true, true],
		['an exported page opened from disk', 'null', 'file:', true, true],
		[
			'a page in a sandbox, as GitHub’s Artifacts tab',
			'null',
			'https:',
			true,
			false
		],
		[
			'a browser that downloads PDFs',
			'https://arbitrary-ui.com',
			'https:',
			false,
			false
		],
		[
			'a browser that doesn’t say',
			'https://arbitrary-ui.com',
			'https:',
			undefined,
			true
		]
	])('%s', (_, origin, protocol, pdfViewerEnabled, frames) => {
		expect(framesPdf({ origin, protocol, pdfViewerEnabled })).toBe(frames);
	});
});

describe('refusesBlobFrame', () => {
	const violation = (effectiveDirective: string, blockedURI: string) =>
		({ effectiveDirective, blockedURI }) as SecurityPolicyViolationEvent;

	it('is a policy refusing a blob: frame, not anything else it refuses', () => {
		expect(refusesBlobFrame(violation('frame-src', 'blob'))).toBe(true);
		expect(refusesBlobFrame(violation('default-src', 'blob:https://a/1'))).toBe(
			true
		);
		expect(refusesBlobFrame(violation('img-src', 'blob'))).toBe(false);
		expect(
			refusesBlobFrame(violation('frame-src', 'https://ads.example'))
		).toBe(false);
	});
});
