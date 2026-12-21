import { describe, expect, it } from 'vitest';
import sourceText from '../plugin-source.json?raw';
import { pluginFiles } from './plugin-files';

// Read as the build reads it (vite.config.ts): a JSON import types each editor's pages as a union
// with the others' suffixes undefined, which the manifest's type rightly refuses.
const source = JSON.parse(sourceText);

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

	it('names in its description each text format it opens', () => {
		const words: Record<string, string> = {
			json: 'JSON',
			yaml: 'YAML',
			toml: 'TOML',
			csv: 'CSV',
			xml: 'XML',
			log: 'logs',
			md: 'markdown'
		};
		const opened = editors
			.flatMap((e) => e.extensions)
			.map((x) => x.slice(1))
			.filter((x) => x in words);
		for (const x of opened) expect(manifest.description).toContain(words[x]);
	});

	it('opens each suffix in one editor only', () => {
		const all = editors.flatMap((e) => e.extensions);
		expect(new Set(all).size).toBe(all.length);
	});
});
