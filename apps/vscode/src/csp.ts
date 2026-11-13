// The preview's security policy. It loads nothing from the web: no fetch, and no image or sound
// from a site (the webview tells the viewer so, blocksWebMedia). csp.spec.ts holds it to that.

/** The policy for a webview whose own files come from `cspSource`, its script carrying `nonce`. */
export function webviewCsp(cspSource: string, nonce: string): string {
	return [
		"default-src 'none'",
		`script-src 'nonce-${nonce}'`,
		// Inline styles: Svelte's style attributes and the file's own CSS.
		`style-src ${cspSource} 'unsafe-inline'`,
		`font-src ${cspSource} data:`,
		// Blobs: sounds and images beside the data, and downloads.
		`img-src ${cspSource} data: blob:`,
		'media-src data: blob:',
		// The viewer checks values against the schema in a worker it starts from a blob.
		'worker-src blob:'
	].join('; ');
}
