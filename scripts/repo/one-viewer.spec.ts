// Holds every host to one way of putting a document on its page: Viewer.svelte (or mountViewer), which hands the
// document layer all it takes. The web app shows a document in panes of its own, so it puts the layer together itself.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { tracked } from './tracked-files';
import { repoRoot } from '../lib/run.ts';

/** Matches an import of a part of the document layer, or of what shows a value without its text. */
const PARTS =
	/@arbitrary-ui\/viewer\/(?:document\/Document(?:Bars|Body|Views)|render\/Preview|ValueViewer)\.svelte/;

it('a host that shows one file in a frame of its own does so through PreviewPage, which asks it for all it does', () => {
	const own = tracked.filter(
		(file) =>
			/^(?:apps|packages)\/.*\.(?:ts|svelte)$/.test(file)
			&& !/\.spec\.ts$|-testing\.ts$/.test(file)
			&& readFileSync(path.join(repoRoot, file), 'utf8').includes(
				'mountOwnViewer('
			)
	);
	expect(own).toEqual(['packages/viewer/src/preview-page/page.ts']);
});

it('a host shows a document through Viewer.svelte', () => {
	const own = tracked.filter(
		(file) =>
			/^apps\/(?!web\/).*\.(?:ts|svelte)$/.test(file)
			&& !/\.spec\.ts$/.test(file)
			&& PARTS.test(readFileSync(path.join(repoRoot, file), 'utf8'))
	);
	expect(own).toEqual([]);
});
