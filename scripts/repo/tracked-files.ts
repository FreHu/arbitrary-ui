// Lists the repository's files for the checks on them: what git tracks or would.
import { git } from '../lib/run.ts';

/**
 * Lists every file git tracks or would, by its path from the repository's root: a new one not yet added
 * counts, build outputs (ignored) don't.
 */
export const tracked = git(
	'ls-files',
	'--cached',
	'--others',
	'--exclude-standard'
)
	.split('\n')
	.filter(Boolean);
