/** Starts the app's dev server for a script that needs one, and stops it with the script. */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { DEV_APP_URL } from './app.ts';
import { repoRoot } from './run.ts';

/** Fetches `url` to see whether a server is there: its response, or undefined where none comes within a few seconds. */
export async function answers(url: string) {
	try {
		return await fetch(url, { signal: AbortSignal.timeout(3000) });
	} catch {
		return undefined;
	}
}

const appAnswers = async () => (await answers(DEV_APP_URL))?.ok;

/** Sets how long a server may take to answer: a first start compiles its dependencies. */
const START_MS = 120_000;

/**
 * Runs `run` with the app at DEV_APP_URL: on the dev server that answers there, else on one of its
 * own, which ends with it. The server is Vite alone: what `npm run dev` builds first has to be built.
 */
export async function withDevServer<T>(run: () => Promise<T>): Promise<T> {
	if (await appAnswers()) return run();
	const server = spawn(
		process.execPath,
		[join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js'), 'dev'],
		{ cwd: join(repoRoot, 'apps', 'web'), stdio: 'ignore' }
	);
	let ended = false;
	server.on('exit', () => (ended = true));
	try {
		const until = Date.now() + START_MS;
		while (!(await appAnswers())) {
			if (ended) throw new Error('The dev server ended before it answered.');
			if (Date.now() > until)
				throw new Error(
					`No dev server at ${DEV_APP_URL} after ${START_MS} ms.`
				);
			await sleep(500);
		}
		return await run();
	} finally {
		server.kill();
	}
}
