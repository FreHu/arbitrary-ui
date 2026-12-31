// Holds every change of a document to the one place that asks whether Edit is on: ValueEdits, in
// value-edits.svelte.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tracked } from './tracked-files';
import { repoRoot } from '../lib/run.ts';

/** Lists each way to write the document, with the files that may name it: who hands it to ValueEdits, and its type. */
const WAYS: [name: string, way: RegExp, files: string[]][] = [
	[
		'a host’s writeText',
		/\bwriteText\b/,
		[
			'packages/viewer/src/Viewer.svelte',
			'packages/viewer/src/preview-page/page.ts',
			'packages/viewer/src/types.ts'
		]
	],
	[
		'the web app’s od.write',
		/\bod\.write\(/,
		['apps/web/src/routes/app/+page.svelte']
	]
];
const isSource = (file: string) =>
	/^(?:packages|apps\/web)\/.*\.(?:ts|svelte)$/.test(file)
	&& !/\.spec\.ts$|-testing(?:\.svelte)?\.ts$/.test(file);

describe('the document is written through ValueEdits', () => {
	it.each(WAYS)('and nothing else names %s', (_, way, files) => {
		const named = tracked.filter(
			(file) =>
				isSource(file)
				&& way.test(
					readFileSync(path.join(repoRoot, file), 'utf8').replaceAll(
						'clipboard.writeText',
						''
					)
				)
		);
		expect(named.sort()).toEqual(files);
	});
});
