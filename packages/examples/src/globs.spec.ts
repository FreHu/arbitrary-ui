// Holds index.ts's globs to sidecar.ts's names: Vite needs the patterns as literals, so the name rules
// are written there again, and checked here against the files the folders hold.
import { describe, expect, it } from 'vitest';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	FOLDER_AUI,
	isAuiFile,
	isDataFile,
	isFolderAui,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { examples, loadExample } from './index';

/** Holds every file in a category folder and the folder of categories, by path. */
const all = import.meta.glob<string>(['./*', './*/*', '!./*.ts', '!./*/*.ts'], {
	query: '?raw',
	import: 'default',
	eager: true
});
const inCategories = Object.keys(all).filter((p) => p.split('/').length === 3);

describe("the examples' globs", () => {
	it('list every data file in a category, and no aui file', () => {
		const listed = new Set(
			examples()
				.filter((e) => e.file && e.load)
				.map((e) => `./${e.category}/${e.file}`)
		);
		for (const path of inCategories) {
			const name = baseName(path);
			if (name.endsWith('.schema.json') || name.endsWith('.css')) continue;
			expect(listed.has(path), path).toBe(isDataFile(name));
			if (isAuiFile(name)) expect(listed.has(path), path).toBe(false);
		}
	});

	it("give each example the aui file sidecar.ts names beside it, and the folders' aui.json above it", async () => {
		for (const e of examples().filter(
			(x) => `./${x.category}/${x.file}` in all
		)) {
			const own = `./${e.category}/${sidecarNames(e.file!).aui}`;
			expect(!!e.aui, e.id).toBe(own in all);
			const paths = e.folderAuiPaths ?? [];
			expect(
				paths.every((p) => isFolderAui(baseName(p))),
				e.id
			).toBe(true);
			expect(paths, e.id).toEqual(
				[`${e.category}/${FOLDER_AUI}`, FOLDER_AUI].filter(
					(p) => `./${p}` in all
				)
			);
		}
		const orders = await loadExample(
			examples().find((e) => e.id === 'orders')!
		);
		expect(orders.auiText).toContain('Počet položek');
	});

	it('every aui file reads with nothing wrong, a folder’s keyed by field name', () => {
		const files = import.meta.glob<string>(
			['./**/*.aui.json', './**/aui.json'],
			{ query: '?raw', import: 'default', eager: true }
		);
		expect(Object.keys(files).length).toBeGreaterThan(0);
		for (const [path, text] of Object.entries(files)) {
			const folder = isFolderAui(baseName(path)) && path.split('/').length <= 3;
			expect(readAui(text, folder ? 'name' : 'pattern').errors, path).toEqual(
				[]
			);
		}
	});
});
