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

const COLLECTOR = '/collect-errors.js';

/**
 * Keeps the page's errors from its first script on: WebDriver reads no console. The one thing
 * a served page has that the file doesn't. A file of its own, as the app's policy runs no inline script.
 */
const COLLECT = `globalThis.pageErrors = [];
addEventListener('error', (e) => pageErrors.push(e.message || 'did not load: ' + (e.target.src || e.target.href)), true);
addEventListener('unhandledrejection', (e) => pageErrors.push(String(e.reason)));
const { error } = console;
console.error = (...args) => { pageErrors.push(args.map(String).join(' ')); error(...args); };
`;

/** Serves `dir` at `port` on this machine only, `/name` answering with name.html. Gives its address. */
export async function serve(dir: string, port: number) {
	const server = createServer((req, res) => {
		const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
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
	if (path === COLLECTOR) return { type: TYPES['.js'], body: COLLECT };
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
			(head) => `${head}<script src="${COLLECTOR}"></script>`
		);
	return { type, body: html };
}
