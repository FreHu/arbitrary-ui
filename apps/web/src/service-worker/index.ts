// Keeps the whole app, examples included, so an installed copy opens and works offline. Every
// build is cached under its own name; a new one takes over once all windows of the old have
// closed, so an open page never mixes files from two builds.
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `arbitrary-ui-${version}`;
/** Makes a path absolute, to compare with requests: the manifest's paths are relative to the base path. */
const absolute = (path: string) =>
	new URL(path, sw.registration.scope).pathname;
/** Names the app's page, which an offline navigation gets, but to a folder in NOT_KEPT: the landing page isn't kept. */
const PAGE = absolute('app');
/**
 * Holds the static folders the app never reads, which aren't kept: the landing page's pictures, as that page
 * isn't, and the plugin index DeepSeek Harness reads, which must come from the network.
 */
const NOT_KEPT = ['hero/', 'dsh/'];
/** Lists the app's page, the bundled code, and the static files. */
const APP = [
	PAGE,
	...[...immutable, ...assets]
		.filter((f) => !NOT_KEPT.some((dir) => f.path.startsWith(dir)))
		.map((f) => absolute(f.path))
];
const OWN = new Set(APP);

sw.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP)));
});

sw.addEventListener('activate', (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
				)
			)
	);
});

sw.addEventListener('fetch', (e) => {
	const req = e.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	// Images and audio linked from the data go to the network as they would without this.
	if (url.origin !== sw.location.origin) return;
	if (NOT_KEPT.some((dir) => url.pathname.startsWith(absolute(dir)))) return;
	if (req.mode === 'navigate') {
		// The page from the network when online, so a new build shows on the next load; the
		// cached one offline.
		e.respondWith(
			fetch(req).catch(
				async () => (await caches.match(PAGE)) ?? Response.error()
			)
		);
		return;
	}
	if (OWN.has(url.pathname))
		e.respondWith(caches.match(url.pathname).then((r) => r ?? fetch(req)));
});
