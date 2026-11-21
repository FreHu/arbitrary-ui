// Lets one run at a time use the machine's shared Chromium and VS Code (browser specs, VS Code UI
// tests): a directory taken atomically, with a note in it saying who holds it, so a run that finds
// it taken can say by whom, and a lock whose holder has died is taken over instead of waited on.
import { execFileSync } from 'node:child_process';
import {
	mkdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { join, resolve } from 'node:path';

/** Describes who holds the lock, written into it as `holder.json`. */
export interface Holder {
	pid: number;
	/** Holds the command it runs, as typed. */
	command: string;
	cwd: string;
	/** Holds when it took the lock, as an ISO date. */
	since: string;
}

/** Sets how long a lock with no note may stand before it counts as dead: one left by an older script. */
const UNNOTED_DEAD_MS = 20 * 60_000;

/**
 * Finds the lock's directory: in the git directory every worktree of this checkout shares, so two
 * worktrees wait for each other too, and nothing of it is ever committed.
 */
export function lockDir(cwd = process.cwd()): string {
	const common = execFileSync('git', ['rev-parse', '--git-common-dir'], {
		cwd,
		encoding: 'utf8'
	}).trim();
	return join(resolve(cwd, common), 'arbitrary-ui-browser-lock');
}

/** Tells whether a process is still running. */
export function alive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		// EPERM: it runs, as another user's.
		return (e as NodeJS.ErrnoException).code === 'EPERM';
	}
}

/** Reads who holds the lock; undefined when it is free, or held with no readable note. */
export function holderOf(dir: string): Holder | undefined {
	try {
		return JSON.parse(readFileSync(join(dir, 'holder.json'), 'utf8')) as Holder;
	} catch {
		return undefined;
	}
}

/** Tells whether the lock is taken, and when taken by a process that is gone, frees it. */
function freeIfDead(dir: string, now: number): boolean {
	let since: number;
	try {
		since = statSync(dir).mtimeMs;
	} catch {
		return true;
	}
	const holder = holderOf(dir);
	const dead = holder ? !alive(holder.pid) : now - since > UNNOTED_DEAD_MS;
	if (dead) rmSync(dir, { recursive: true, force: true });
	return dead;
}

/**
 * Takes the lock for `holder`: true when taken, false when another live process holds it. A lock
 * whose holder has died is taken over.
 */
export function take(dir: string, holder: Holder, now = Date.now()): boolean {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			mkdirSync(dir);
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
			if (!freeIfDead(dir, now)) return false;
			continue;
		}
		writeFileSync(join(dir, 'holder.json'), JSON.stringify(holder, null, 2));
		return true;
	}
	return false;
}

/** Frees the lock, only when `pid` holds it: a run never frees another's. */
export function release(dir: string, pid: number): void {
	if (holderOf(dir)?.pid === pid) rmSync(dir, { recursive: true, force: true });
}

/** Describes who holds the lock, for a person or an agent reading the output. */
export function describe(dir: string, now = Date.now()): string {
	const holder = holderOf(dir);
	if (!holder) return `held, by a run that left no note (${dir})`;
	const minutes = Math.round((now - Date.parse(holder.since)) / 60_000);
	return `held by process ${holder.pid} for ${minutes} min: ${holder.command} (in ${holder.cwd})`;
}
