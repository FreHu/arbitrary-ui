// Decides, before framing a PDF, whether the page can draw it: a frame that fails says nothing to
// the page, so the view decides from what it can read.

/** Holds what the page can tell about where it runs. */
export interface FrameEnvironment {
	/** Holds `self.origin`: `"null"` in a frame sandboxed without `allow-same-origin`, and for a page opened from disk. */
	origin: string;
	/** Holds `location.protocol`: `file:` for an exported page opened from disk. */
	protocol: string;
	/** Holds `navigator.pdfViewerEnabled`: false where the browser has no inline viewer, or downloads PDFs. */
	pdfViewerEnabled: boolean | undefined;
}

/**
 * Tells whether a PDF in a `blob:` frame would draw here. Not in a sandboxed frame (GitHub's
 * Artifacts tab), where Chrome blocks its viewer, and not where the browser has none, where each
 * frame would start a download. A page opened from disk also has origin `"null"`, and its frame
 * draws.
 */
export function framesPdf(env: FrameEnvironment): boolean {
	if (env.pdfViewerEnabled === false) return false;
	return env.origin !== 'null' || env.protocol === 'file:';
}

/** Reads the page's environment, for framesPdf. */
export const frameEnvironment = (): FrameEnvironment => ({
	origin: self.origin,
	protocol: location.protocol,
	pdfViewerEnabled: (navigator as { pdfViewerEnabled?: boolean })
		.pdfViewerEnabled
});

/** Tells whether a security policy violation refused a `blob:` frame: a page that embeds the view without `frame-src blob:`. */
export const refusesBlobFrame = (e: SecurityPolicyViolationEvent) =>
	/^(frame-src|child-src|default-src)$/.test(e.effectiveDirective)
	&& e.blockedURI.startsWith('blob');
