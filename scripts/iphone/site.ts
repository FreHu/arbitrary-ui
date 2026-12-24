/** Serves what the iPhone opens: the exported pages and the built web app, each on its own port. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPES: Record<string, string> = {
	'.css': 'text/css',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.json': 'application/json',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.wasm': 'application/wasm',
	'.webmanifest': 'application/manifest+json',
	'.woff2': 'font/woff2'
};

const FIRST = '/first.js';

/**
 * Runs before a page's own scripts, the one thing a served page has that the file doesn't. A file of its
 * own, as the app's policy runs no inline script.
 *
 * Keeps the page's errors: WebDriver reads no console. Dismisses the app's notice that this copy has
 * no license key, so it isn't in the pictures.
 */
const FIRST_SCRIPT = `localStorage.setItem('arbitrary-ui:license-notice', 'no-key');
globalThis.pageErrors = [];
addEventListener('error', (e) => pageErrors.push(e.message || 'did not load: ' + (e.target.src || e.target.href)), true);
addEventListener('unhandledrejection', (e) => pageErrors.push(String(e.reason)));
const { error } = console;
console.error = (...args) => { pageErrors.push(args.map(String).join(' ')); error(...args); };
`;

const KEPT = '/what-is-kept.html';

/**
 * Says what the app's storage holds of what the finger tests paste: at the app's own address, where it can
 * be read. What the screen shows after a reload doesn't tell.
 */
const KEPT_PAGE = `<!doctype html>
<html lang="en">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>What is kept</title>
<body style="margin:16px;font:17px/1.5 system-ui">
<p id="text"></p>
<p id="token"></p>
<script>
const all = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
const say = (id, name, held) => (document.getElementById(id).textContent = name + (held ? ' is kept' : ' is not kept'));
say('text', 'The text', all.includes('Ostrava'));
say('token', 'The token', all.includes('ann-example') || all.includes(btoa(JSON.stringify({ sub: 'ann-example' })).replaceAll('=', '')));
</script>
</body>
</html>
`;

/** Serves `dir` at `port` on this machine only, `/name` answering with name.html. Gives its address. */
export async function serve(dir: string, port: number) {
	const server = createServer((req, res) => {
		let path: string;
		try {
			path = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
		} catch {
			// A `%` that starts no escape (`/%`).
			res.statusCode = 400;
			return void res.end();
		}
		void answer(dir, path).then(
			({ type, body }) => {
				res.setHeader('Content-Type', type);
				res.end(body);
			},
			() => {
				res.statusCode = 404;
				res.end();
			}
		);
	});
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject);
		server.listen(port, '127.0.0.1', resolve);
	});
	// By name: Safari gives the clipboard only to a secure page, which http://localhost counts as.
	return { url: `http://localhost:${port}`, stop: () => void server.close() };
}

async function answer(dir: string, path: string) {
	if (path === KEPT) return { type: TYPES['.html'], body: KEPT_PAGE };
	if (path === FIRST) return { type: TYPES['.js'], body: FIRST_SCRIPT };
	const named = path === '/' ? '/index.html' : path;
	const file = extname(named) ? named : `${named}.html`;
	// The leading slash makes `..` stop at the root before it is joined.
	const body = await readFile(join(dir, normalize(file)));
	const type = TYPES[extname(file)] ?? 'application/octet-stream';
	if (extname(file) !== '.html') return { type, body };
	const html = body
		.toString()
		.replace(
			/<head[^>]*>/,
			(head) => `${head}<script src="${FIRST}"></script>`
		);
	return { type, body: html };
}
