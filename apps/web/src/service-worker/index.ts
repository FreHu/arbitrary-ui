// Keeps the whole app, examples included, so it opens and works offline after one visit, installed or not. Every
// build is cached under its own name; a new one takes over once all windows of the old have
// closed, so the kept files never change under an open page.
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `arbitrary-ui-${version}`;
/** Makes a path absolute, to compare with requests: the manifest's paths are relative to the base path. */
const absolute = (path: string) =>
	new URL(path, sw.registration.scope).pathname;
/** Names the app's page, the one page kept: it stands in for another, the landing page too, offline. */
const PAGE = absolute('app');
/**
 * Holds the static folders the app never reads, which aren't kept: the pictures of the landing page, as that
 * page isn't, and of the install dialog, and the plugin index DeepSeek Harness reads, which must come from
 * the network.
 */
const NOT_KEPT = ['hero/', 'phone/', 'chat/', 'dsh/'];
/** Lists the app's page, the bundled code, and the static files. */
const APP = [
	PAGE,
	...[...immutable, ...assets]
		.filter((f) => !NOT_KEPT.some((dir) => f.path.startsWith(dir)))
		.map((f) => absolute(f.path))
];
const OWN = new Set(APP);
/** Sets how long the network has to give the app's page before the kept one shows, in milliseconds. */
const LIMIT = 1000;

/**
 * Finds a file this build kept. It never looks in another build's cache, so a page and its files match:
 * a newer build has its own cache while it waits, and an older one's may be left behind.
 */
const kept = (path: string) => caches.match(path, { cacheName: CACHE });

/**
 * Answers a navigation from the network, so a new build shows on the next load. The kept app's page
 * stands in when the network fails, and at the app's own address also once it takes too long: a
 * connection that never answers fails late, or never. Another address waits, as the app's page isn't
 * what it asked for.
 */
async function navigation(req: Request, app: boolean) {
	const network = fetch(req);
	if (app) {
		const inTime = await Promise.race([
			network.catch(() => undefined),
			new Promise<undefined>((done) => setTimeout(done, LIMIT))
		]);
		const answer = inTime ?? (await kept(PAGE));
		if (answer) return answer;
	}
	return network.catch(async () => (await kept(PAGE)) ?? Response.error());
}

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
		e.respondWith(navigation(req, url.pathname === PAGE));
		return;
	}
	if (OWN.has(url.pathname))
		e.respondWith(kept(url.pathname).then((r) => r ?? fetch(req)));
});
