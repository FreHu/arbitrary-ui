// Holds the scripts to one way of finding the repository's root: `repoRoot` of scripts/lib/run.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { repoRoot } from '../lib/run.ts';
import { tracked } from './tracked-files.ts';

/** Matches a path that climbs from where its file is: `..` joined to `import.meta.dirname`, or resolved against `import.meta.url`. */
const CLIMBS =
	/import\.meta\.(?:dirname|url),\s*['"`]\.\.|['"`]\.\.\/[^'"`]*['"`],\s*import\.meta\.url/;

it('no script works out the repository’s root itself: import repoRoot from scripts/lib/run.ts', () => {
	const own = tracked
		.filter((f) => /^scripts\/.*\.(ts|mjs|js)$/.test(f))
		.filter((f) => f !== 'scripts/lib/run.ts')
		.filter((f) => CLIMBS.test(readFileSync(path.join(repoRoot, f), 'utf8')));
	expect(own).toEqual([]);
});
