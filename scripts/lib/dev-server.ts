/** Starts the app's dev server for a script that needs one, and stops it with the script. */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { DEV_APP_URL } from './app.ts';

const root = join(import.meta.dirname, '..', '..');

const answers = async () => {
	try {
		return (await fetch(DEV_APP_URL)).ok;
	} catch {
		return false;
	}
};

/** Sets how long a server may take to answer: a first start compiles its dependencies. */
const START_MS = 120_000;

/**
 * Runs `run` with the app at DEV_APP_URL: on the dev server that answers there, else on one of its
 * own, which ends with it. The server is Vite alone: what `npm run dev` builds first has to be built.
 */
export async function withDevServer<T>(run: () => Promise<T>): Promise<T> {
	if (await answers()) return run();
	const server = spawn(
		process.execPath,
		[join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'dev'],
		{ cwd: join(root, 'apps', 'web'), stdio: 'ignore' }
	);
	let ended = false;
	server.on('exit', () => (ended = true));
	try {
		const until = Date.now() + START_MS;
		while (!(await answers())) {
			if (ended) throw new Error('The dev server ended before it answered.');
			if (Date.now() > until)
				throw new Error(
					`No dev server at ${DEV_APP_URL} after ${START_MS} ms.`
				);
			await new Promise((r) => setTimeout(r, 500));
		}
		return await run();
	} finally {
		server.kill();
	}
}
