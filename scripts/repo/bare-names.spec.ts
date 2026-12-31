// A key of an aui file that is a bare name is read through core's `bareName`, and matched through `nameAt`. A lookup
// that compares the key by itself would miss a column called `value` in a markdown file, its mask included, or take
// the block that holds the data for it.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { tracked } from './tracked-files';
import { repoRoot } from '../lib/run.ts';

/** Lists the files that may: the one that has them, and the one that edits an aui file's text as written. */
const MAY = new Set([
	'packages/core/src/infer/aui.ts',
	'packages/core/src/infer/aui-rename.ts'
]);
const BY_HAND =
	/\?\?\s*\[?\s*\w+\.trim\(\)|\b(?:key|pattern|k)\.trim\(\)\s*===(?!\s*'\$')/;

it('no file tells what a bare name reaches by itself', () => {
	const found = tracked
		.filter((f) => /^(?:packages|apps)\/.*\.(?:ts|svelte)$/.test(f))
		.filter((f) => !/(?:spec|testing)\b/.test(f) && !MAY.has(f))
		.filter((f) => {
			const file = path.join(repoRoot, f);
			const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
			return /infer\/aui'|'\.\.?\/aui'/.test(text) && BY_HAND.test(text);
		});
	expect(found).toEqual([]);
});
