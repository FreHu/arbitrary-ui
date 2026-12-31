/**
 * Runs a command that uses the machine's shared Chromium or VS Code (browser specs, VS Code UI tests,
 * a VS Code build or install) while no other run does, and frees the lock when it ends, failed or
 * stopped included.
 *
 *   node scripts/browser-lock.ts -- npx vitest run --project browser packages/viewer
 *   node scripts/browser-lock.ts --wait 15 -- npm run test:vscode
 *   node scripts/browser-lock.ts status
 *
 * Taken by a live run, it says by whom and what it runs, and exits 75 at once; with `--wait <minutes>`
 * it waits that long, saying each minute who still holds it. A lock whose holder has died is taken
 * over. The command's own exit code is passed on.
 */
import { spawn } from 'cross-spawn';
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync } from 'node:fs';
import { describe, lockDir, release, take } from './lib/browser-lock.ts';

/** Says the lock is busy, as sysexits.h's EX_TEMPFAIL: try again later. */
const BUSY = 75;

const args = process.argv.slice(2);
const dir = lockDir();

if (args[0] === 'status') {
	console.log(
		existsSync(dir) ? `Browser lock ${describe(dir)}.` : 'Browser lock free.'
	);
	process.exit(0);
}

const dash = args.indexOf('--');
const command = dash >= 0 ? args.slice(dash + 1) : [];
if (!command.length) {
	console.error(
		'Usage: node scripts/browser-lock.ts [--wait <minutes>] -- <command…>'
	);
	process.exit(2);
}
const waitAt = args.indexOf('--wait');
const waitMinutes = waitAt >= 0 && waitAt < dash ? Number(args[waitAt + 1]) : 0;
if (!Number.isFinite(waitMinutes) || waitMinutes < 0) {
	console.error('--wait takes a number of minutes');
	process.exit(2);
}

const holder = {
	pid: process.pid,
	command: command.join(' '),
	cwd: process.cwd(),
	since: new Date().toISOString()
};

const deadline = Date.now() + waitMinutes * 60_000;
let told = 0;
while (!take(dir, holder)) {
	if (Date.now() >= deadline) {
		console.error(`Browser lock ${describe(dir)}.`);
		process.exit(BUSY);
	}
	if (Date.now() - told >= 60_000) {
		console.error(`Waiting for the browser lock, ${describe(dir)}.`);
		told = Date.now();
	}
	await sleep(2000);
}

// Each argument reaches the command as given, spaces and quotes in it too (`-t "a name"`): no shell
// joins and splits them again. cross-spawn finds `npx` and `npm` on Windows as a shell would.
const [program, ...programArgs] = command;
const child = spawn(program, programArgs, { stdio: 'inherit' });
const stop = (signal: NodeJS.Signals) => {
	child.kill(signal);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', () => release(dir, process.pid));
child.on('exit', (code, signal) => {
	release(dir, process.pid);
	process.exit(code ?? (signal ? 1 : 0));
});
