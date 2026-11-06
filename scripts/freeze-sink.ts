import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Dev only: the freeze recorder (src/web/debug) posts its reports here, and they land in
 * .scratch/claude/freezes/ where they can be read without anyone copying them out of the browser.
 */
export function freezeSink(): Plugin {
	return {
		name: 'freeze-sink',
		apply: 'serve',
		configureServer(server) {
			const dir = join(server.config.root, '.scratch', 'claude', 'freezes');
			server.middlewares.use('/__freeze', (req, res) => {
				if (req.method !== 'POST') {
					res.statusCode = 405;
					return res.end();
				}
				let body = '';
				req.on('data', (c: Buffer) => {
					body += c;
					// A report is a few kilobytes; anything far bigger isn't one.
					if (body.length > 1_000_000) req.destroy();
				});
				req.on('end', () => {
					mkdirSync(dir, { recursive: true });
					const name = `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
					writeFileSync(join(dir, name), body);
					server.config.logger.warn(`freeze report saved: ${join(dir, name)}`);
					res.statusCode = 204;
					res.end();
				});
			});
		}
	};
}
