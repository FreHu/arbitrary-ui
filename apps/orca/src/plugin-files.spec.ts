import { describe, expect, it } from 'vitest';
import source from '../plugin-source.json';
import { pluginFiles } from './plugin-files';

/** Orca refuses a plugin with more editors than this, or an editor with more suffixes. */
const MAX_EDITORS = 16;
const MAX_EXTENSIONS = 32;

describe('pluginFiles', () => {
	const files = pluginFiles(source);
	const manifest = JSON.parse(files['orca-plugin.json']);
	const editors: { entry: string; extensions: string[] }[] =
		manifest.contributes.customEditors;

	it('stays within the editors Orca takes', () => {
		expect(editors.length).toBeLessThanOrEqual(MAX_EDITORS);
		for (const e of editors)
			expect(e.extensions.length).toBeLessThanOrEqual(MAX_EXTENSIONS);
	});

	it('gives every editor a page that names a suffix it opens', () => {
		for (const e of editors) {
			const type = /data-file-type="([^"]+)"/.exec(files[e.entry])?.[1];
			expect(e.extensions).toContain(`.${type}`);
		}
	});

	it('opens each suffix in one editor only', () => {
		const all = editors.flatMap((e) => e.extensions);
		expect(new Set(all).size).toBe(all.length);
	});
});
