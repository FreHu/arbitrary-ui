// Keeps a browser spec from growing until the whole suite waits for it: one file runs on one page, so its
// tests can't run side by side.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { tracked } from './tracked-files.ts';
import { repoRoot } from '../lib/run.ts';

/** Sets how many lines a browser spec may have. */
const LONGEST = 1800;

it('no browser spec is too long: split one by subject, its helpers in a `…-testing.ts` beside it', () => {
	const long = tracked
		.filter((f) => f.endsWith('.svelte.spec.ts'))
		.map((f) => ({
			file: f,
			lines: readFileSync(path.join(repoRoot, f), 'utf8').split('\n').length
		}))
		.filter(({ lines }) => lines > LONGEST);
	expect(long).toEqual([]);
});
