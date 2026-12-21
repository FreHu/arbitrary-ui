import type { Config } from '@sveltejs/kit/vite';

// Limits what the page may load, so "nothing leaves the browser" is the browser's rule, not a
// promise. Fetches (the way to send a document anywhere) only here, data URIs and local
// blobs; scripts only from here. Media the data links to may come from the web,
// as only they can: the viewer loads one only when the reader asks, or turned that on
// (WebMedia), so opening a file fetches nothing.
export const CSP_DIRECTIVES: NonNullable<Config['csp']>['directives'] = {
	'default-src': ['self'],
	'script-src': ['self'],
	// Svelte's style: directives, the code editor and the CSS tab all write inline styles.
	'style-src': ['self', 'unsafe-inline'],
	'img-src': ['self', 'data:', 'blob:', 'https:'],
	'media-src': ['self', 'data:', 'blob:', 'https:'],
	'font-src': ['self', 'data:'],
	'connect-src': ['self', 'data:', 'blob:'],
	'worker-src': ['self', 'blob:'],
	// The browser's own PDF viewer, framed from a PDF the reader opened, never from the web.
	'frame-src': ['blob:'],
	'object-src': ['none'],
	'base-uri': ['self'],
	'form-action': ['none']
};
