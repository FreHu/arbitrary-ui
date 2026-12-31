/** Finds the repository for a script, and runs git and other commands in it. */
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';

/** Holds the root of the `product/` repository. */
export const repoRoot = join(import.meta.dirname, '..', '..');

/**
 * Runs a shell command, in `repoRoot` unless `cwd` names another folder, and exits with its status
 * where it fails. One command line with `shell: true`, so Windows `.cmd` shims (`npm`, `npx`,
 * `code`, `orca`) run.
 */
export function runOrExit(commandLine: string, cwd = repoRoot) {
	const done = spawnSync(commandLine, { cwd, stdio: 'inherit', shell: true });
	if (done.status !== 0) process.exit(done.status ?? 1);
}

/** Runs git in `repoRoot` and returns what it prints, trimmed; throws, with git's words, where it fails. */
export function git(...args: string[]) {
	return execFileSync('git', args, {
		cwd: repoRoot,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe']
	}).trim();
}
