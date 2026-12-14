// Defines the preview's security policy. It fetches nothing: no connect-src, and scripts only its own.
// Media may come from the web over HTTPS, which the viewer loads only when the reader
// agrees (WebMedia, kept in the arbitraryUi.loadWebMedia setting).

/** Builds the policy for a webview whose own files come from `cspSource`, its script carrying `nonce`. */
export function webviewCsp(cspSource: string, nonce: string): string {
	return [
		"default-src 'none'",
		// The nonce lets the page's one script tag run; cspSource lets it import its own chunks.
		`script-src 'nonce-${nonce}' ${cspSource}`,
		// Inline styles: Svelte's style attributes and the file's own CSS.
		`style-src ${cspSource} 'unsafe-inline'`,
		`font-src ${cspSource} data:`,
		// Blobs: media beside the data, and downloads. HTTPS: media on the web.
		`img-src ${cspSource} data: blob: https:`,
		'media-src data: blob: https:',
		// The viewer checks values against the schema in a worker it starts from a blob.
		'worker-src blob:'
	].join('; ');
}
