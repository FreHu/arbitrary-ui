/**
 * Looks for what nothing uses, with knip: files, exports and dependencies. `npm run release` runs it
 * before it tags. No commit waits for it: code may land before what calls it.
 *
 *   node scripts/unused.ts   # npm run unused
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { repoRoot } from './lib/run.ts';

const knip = spawnSync(
	process.execPath,
	[
		join(repoRoot, 'node_modules/knip/bin/knip.js'),
		'--include-subpath-exports',
		'--no-progress',
		'--no-config-hints'
	],
	{ cwd: repoRoot, stdio: 'inherit' }
);
// knip exits with 1 for findings, and with 2 when it couldn't look.
if (knip.status === 1)
	console.error(
		[
			'\nNothing uses what is listed above. For each:',
			'- Delete it, with the specs that only test it. Search the docs and strings for its name first.',
			'- If its caller is on the way, land the caller before the release, or leave both for the next one.',
			"- If something uses it where knip can't see, add it to knip.config.ts, with a comment that says what."
		].join('\n')
	);
process.exitCode = knip.status ?? 1;
