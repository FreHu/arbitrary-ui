import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/** Root directory of the `product/` repository. */
export const repoRoot = join(import.meta.dirname, '..', '..');

/**
 * Runs a shell command in `repoRoot`, exiting with its status if it fails.
 * Uses a single command string with `shell: true` so Windows `.cmd` shims (`npm`, `code`, `orca`) run.
 */
export function runInRepo(commandLine: string) {
	const done = spawnSync(commandLine, {
		cwd: repoRoot,
		stdio: 'inherit',
		shell: true
	});
	if (done.status !== 0) process.exit(done.status ?? 1);
}
