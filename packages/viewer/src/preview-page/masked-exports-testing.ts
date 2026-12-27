// Holds the mask cases every host with Export on its preview's toolbar runs over its own reads: a file shown
// under a mask, and one named by a document shown. Each format has its case in the command line's spec.
import { isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import { describe, expect, it } from 'vitest';
import {
	leaks,
	maskable,
	maskedBy,
	namedAndMasked,
	namedBy,
	plainCopyIn
} from '../export/masked-testing';
import type { SavedExport } from './export-testing';

/** Holds files by their path; the first is the one shown, in the folder the rest lie at or below. */
export type Files = Record<string, string | Uint8Array>;

/** Takes a file out of the `data` folder the shared cases put it in: here it is the one shown. */
const atRoot = (files: Files): Files =>
	Object.fromEntries(
		Object.entries(files).map(([path, data]) => [
			path.replace(/^data\//, ''),
			data
		])
	);

/**
 * Describes that nothing `exported` saves holds a value a mask hides. It shows the first file as its host does and
 * exports it in every way its menu has.
 */
export async function describeMaskedExports(
	exported: (files: Files) => Promise<SavedExport[]>
) {
	const maskables = await maskable();
	describe('what the preview exports holds no value a mask hides', () => {
		it('in the plain copy of a page, which shows the mask', async () => {
			const [page] = await exported({
				'people.csv': maskables['people.csv'].data,
				'people.aui.json': '{ "email": { "mask": "redact" } }'
			});
			const plain = plainCopyIn(await page.data.text());
			expect(plain).toMatch(/<td>Ann<\/td><td>•+<\/td>/);
			expect(leaks([plain])).toEqual([]);
		});

		it.each([
			['people.csv', 'its own aui file'],
			['people.json', 'its folder’s aui.json'],
			['people.xlsx', 'its own aui file']
		])('of the file shown, %s, masked by %s', async (name, by) => {
			const { file, options } = maskedBy[by](name);
			const saved = await exported(
				atRoot({
					[name]: maskables[name].data,
					[file]: JSON.stringify(options)
				})
			);
			expect(saved.map((s) => s.as)).toContain('page');
			for (const s of saved) expect([s.as, leaks(s.texts)]).toEqual([s.as, []]);
			// A file of bytes can't be written back masked, so it isn't offered.
			if (isBinaryFile(name)) expect(saved.map((s) => s.as)).toEqual(['page']);
		});

		it.each(['people.csv', 'people.xlsx'])(
			'of a file it links, %s, which goes along masked or stays behind',
			async (name) => {
				const file = maskables[name];
				const saved = await exported(
					namedAndMasked(namedBy['a link'], name, file)
				);
				for (const s of saved)
					expect([s.as, leaks(s.texts)]).toEqual([s.as, []]);
				for (const s of saved.filter((s) => s.as !== 'fields'))
					expect(s.notes.some((n) => n.includes(name))).toBe(!file.carried);
			}
		);
	});
}
