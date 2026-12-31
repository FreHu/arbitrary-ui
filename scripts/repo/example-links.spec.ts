// The docs, the READMEs and the site link examples by id (`?example=orders`). doc-paths.spec.ts checks
// relative links only, so an example renamed or removed would leave these pointing at nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tracked } from './tracked-files';
import { repoRoot } from '../lib/run.ts';

/** Lists every example's id: a data file's stem, or a folder example's name, under a package's examples. */
const ids = new Set(
	tracked
		.filter((f) =>
			/^packages\/[^/]+\/(src\/)?examples?\/|^packages\/examples\/src\//.test(f)
		)
		.flatMap((f) => {
			const parts = f.split('/');
			const stem = parts.at(-1)!.replace(/(\.aui)?\.[^.]+$/, '');
			return [stem, parts.at(-2)!];
		})
);

/** Lists the files that link examples: the docs, every README, the site's pages. */
const linking = tracked.filter(
	(f) =>
		/^docs\/.*\.md$|(^|\/)README\.md$/.test(f)
		|| /^apps\/web\/src\/routes\/.*\.svelte$/.test(f)
);

const linked = linking.flatMap((f) => {
	const text = readFileSync(path.join(repoRoot, f), 'utf8');
	return [...text.matchAll(/[?&]example=([a-z0-9-]+)/g)].map(
		(m) => [f, m[1]] as const
	);
});

describe('links to examples', () => {
	it('are found', () => {
		expect(linked.map(([, id]) => id)).toContain('command-line');
	});

	it.each(linked)('%s links %s, an example that exists', (_, id) => {
		expect(ids.has(id)).toBe(true);
	});
});
