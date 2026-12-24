// Holds the mask cases every host with Export on its preview's toolbar runs over its own reads: files of each
// format shown under a mask, and named by a document shown.
import { isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import { describe, expect, it } from 'vitest';
import {
	besideIt,
	leaks,
	maskable,
	maskedBy,
	namedAndMasked,
	namedBy,
	plainCopyIn,
	wholeMaskedBy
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
	const formats = Object.entries(await maskable());
	describe('what the preview exports holds no value a mask hides', () => {
		it.each([
			['itself', {}],
			['embedded', { 'report.md': '[Them](people.csv "embed")\n' }]
		])(
			'in the plain copy of a page, which shows the mask: %s',
			async (_, by) => {
				const [page] = await exported({
					...by,
					'people.csv': (await maskable())['people.csv'].data,
					'people.aui.json': '{ "email": { "mask": "redact" } }'
				});
				const plain = plainCopyIn(await page.data.text());
				expect(plain).toMatch(/<td>Ann<\/td><td>•+<\/td>/);
				expect(leaks([plain])).toEqual([]);
			}
		);

		describe.each([
			['its own aui file', maskedBy['its own aui file']],
			['its folder’s aui.json', maskedBy['its folder’s aui.json']],
			['its own aui file, on the whole', wholeMaskedBy['its own aui file']]
		])('of the file shown, masked by %s', (_, masking) => {
			it.each(formats.filter(([, f]) => !f.unread))(
				'%s',
				async (name, { data }) => {
					const { file, options } = masking(name);
					const saved = await exported(
						atRoot({
							[name]: data,
							...besideIt(name),
							[file]: JSON.stringify(options)
						})
					);
					expect(saved.map((s) => s.as)).toContain('page');
					for (const s of saved)
						expect([s.as, leaks(s.texts)]).toEqual([s.as, []]);
					// A file of bytes can't be written back masked, so it isn't offered.
					if (isBinaryFile(name))
						expect(saved.map((s) => s.as)).toEqual(['page']);
				}
			);
		});

		describe.each(Object.entries(namedBy))(
			'of a file it names by %s',
			(_, naming) => {
				it.each(formats)('%s', async (name, file) => {
					const { carried } = file;
					const saved = await exported(namedAndMasked(naming, name, file));
					for (const s of saved)
						expect([s.as, leaks(s.texts)]).toEqual([s.as, []]);
					for (const s of saved.filter((s) => s.as !== 'fields'))
						expect(s.notes.some((n) => n.includes(name))).toBe(!carried);
				});
			}
		);
	});
}
