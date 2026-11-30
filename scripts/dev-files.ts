import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Lists the folders a dev file may come from, relative to the repo root: scratch files and the examples. */
const ROOTS = ['.scratch', '../.scratch', 'packages/examples'];

/**
 * Dev only: serves a file from the repo's scratch folders or the examples at /__dev/file?path=…, a path
 * relative to the repo root. The app opens `?devfile=<path>` through it as Open files… would, so a
 * browser an agent drives can open a file without the file picker, which automation can't operate.
 * Nothing outside ROOTS is served, and a build never has the route.
 */
export function devFiles(): Plugin {
	return {
		name: 'dev-files',
		apply: 'serve',
		configureServer(server) {
			const repo = resolve(server.config.root, '..', '..');
			const roots = ROOTS.map((r) => resolve(repo, r));
			server.middlewares.use('/__dev/file', (req, res) => {
				const asked = new URL(req.url ?? '', 'http://dev').searchParams.get(
					'path'
				);
				const file = asked && servable(resolve(repo, asked), roots);
				if (!file) {
					res.statusCode = 404;
					return res.end(`not a file in ${ROOTS.join(', ')}: ${asked ?? ''}`);
				}
				res.setHeader('Content-Type', 'application/octet-stream');
				res.end(readFileSync(file));
			});
		}
	};
}

/** Gives the file's real path if it is a file inside one of `roots`, links followed; else undefined. */
function servable(path: string, roots: string[]): string | undefined {
	let real: string;
	try {
		real = realpathSync(path);
		if (!statSync(real).isFile()) return undefined;
	} catch {
		return undefined;
	}
	const inside = (root: string) => {
		let base: string;
		try {
			base = realpathSync(root);
		} catch {
			return false;
		}
		const rel = relative(base, real);
		return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
	};
	return roots.some(inside) ? real : undefined;
}
