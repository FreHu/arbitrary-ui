// Lists the repository's files for the checks on them: what git tracks or would.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

/** Holds the repository's root. */
export const root = path.resolve(import.meta.dirname, '../..');

/**
 * Lists every file git tracks or would, by its path from the repository's root: a new one not yet added
 * counts, build outputs (ignored) don't.
 */
export const tracked = execFileSync(
	'git',
	['ls-files', '--cached', '--others', '--exclude-standard'],
	{ cwd: root, encoding: 'utf8' }
)
	.split('\n')
	.filter(Boolean);
