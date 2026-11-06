import type { Config } from '@sveltejs/kit/vite';

// What the page may load, so "nothing leaves the browser" is the browser's rule, not a
// promise. Images only from here and the data itself: opening a file fetches nothing
// (the viewer shows an image link as a link). Audio named in the data plays from
// anywhere, on a click; scripts only from here; fetches (the way to send a document
// anywhere) only here, data URIs and local blobs.
export const CSP_DIRECTIVES: NonNullable<Config['csp']>['directives'] = {
	'default-src': ['self'],
	'script-src': ['self'],
	// Svelte's style: directives, Monaco, and the CSS tab all write inline styles.
	'style-src': ['self', 'unsafe-inline'],
	'img-src': ['self', 'data:', 'blob:'],
	'media-src': ['self', 'data:', 'blob:', 'https:'],
	'font-src': ['self', 'data:'],
	'connect-src': ['self', 'data:', 'blob:'],
	'worker-src': ['self', 'blob:'],
	'object-src': ['none'],
	'base-uri': ['self'],
	'form-action': ['none']
};
