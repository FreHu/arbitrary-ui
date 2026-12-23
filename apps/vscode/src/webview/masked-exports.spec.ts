// Reads back everything the preview exports, from the messages the extension sends on: no byte of it holds
// a value a mask hides.
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import {
	besideIt,
	leaks,
	maskable,
	maskedBy,
	namedBy,
	SECRET,
	wholeMaskedBy
} from '@arbitrary-ui/viewer/export/masked-testing';
import { docShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import {
	everyExport,
	shownToExport
} from '@arbitrary-ui/viewer/preview-page/export-testing';
import { exportsThrough } from './exports';
import { comparedFile, filesShown } from './files-shown';
import type { FilesMessage } from '../protocol';

type Files = Record<string, string | Uint8Array>;

const bytesOf = (data: string | Uint8Array) =>
	(typeof data === 'string'
		? new TextEncoder().encode(data)
		: data) as Uint8Array<ArrayBuffer>;
const textOf = (data: string | Uint8Array | undefined) =>
	data === undefined ? undefined : new TextDecoder().decode(bytesOf(data));

/** Stands in for the extension's reads: `files` lie in the shown file's folder. */
const reads = (files: Files) =>
	exportsThrough({
		runtime: () =>
			Promise.resolve({ js: new Uint8Array(), css: new Uint8Array() }),
		list: () => Promise.resolve(Object.keys(files)),
		read: (path) =>
			Promise.resolve(
				files[path] === undefined ? undefined : new Blob([bytesOf(files[path])])
			)
	});

/** Shows the first of `files` as the preview does and exports it in every way it has. */
async function exported(files: Files) {
	const [name] = Object.keys(files);
	const own = name.replace(/\.\w+$/, '.aui.json');
	const folder = textOf(files['aui.json']);
	const { doc, unreadable } = await docShown(
		{ name, text: bytesOf(files[name]) },
		{
			auiText: textOf(files[own]),
			schema: textOf(files[name.replace(/\.\w+$/, '.schema.json')]),
			css: textOf(files[name.replace(/\.\w+$/, '.css')]),
			...(folder && { folderAui: [{ path: 'aui.json', text: folder }] })
		},
		'en'
	);
	if (!doc) throw new Error(unreadable.error);
	const exports = reads(files);
	return everyExport(shownToExport(doc, exports), exports);
}

const formats = Object.entries(await maskable());
/** Takes a file out of the `data` folder the shared cases put it in: here it is the one shown. */
const atRoot = (files: Files): Files =>
	Object.fromEntries(
		Object.entries(files).map(([path, data]) => [
			path.replace(/^data\//, ''),
			data
		])
	);

describe('what the preview exports holds no value a mask hides', () => {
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
			it.each(formats)('%s', async (name, { data, carried, unread }) => {
				const { options } = maskedBy['its own aui file'](name);
				const saved = await exported({
					...naming(name),
					[`data/${name}`]: data,
					...(!unread && besideIt(name)),
					[`data/${name.replace(/\.\w+$/, '')}.aui.json`]: JSON.stringify(
						unread ? { email: { mask: 'email' } } : options
					)
				});
				for (const s of saved)
					expect([s.as, leaks(s.texts)]).toEqual([s.as, []]);
				for (const s of saved.filter((s) => s.as !== 'fields'))
					expect(s.notes.some((n) => n.includes(name))).toBe(!carried);
			});
		}
	);
});

/** Compares two files as the extension sends them, the rest of `files` being their aui files. */
function compared(files: Files) {
	const sent: FilesMessage['files'] = Object.entries(files).map(
		([name, data]) => ({
			name,
			text: textOf(data)!,
			...(!name.endsWith('aui.json') && { fromBytes: false, modified: 1 })
		})
	);
	const message: FilesMessage = {
		type: 'files',
		files: sent,
		theme: '',
		language: 'en',
		webMediaSites: [],
		state: { kind: 'compare', uris: [], title: 'a + b' }
	};
	return (now: Files = files) => {
		const { doc } = filesShown(message, (f) =>
			comparedFile(
				f,
				(name) => Promise.resolve(new Blob([bytesOf(now[name])])),
				'en'
			)
		);
		const exports = reads({});
		return everyExport(shownToExport(doc, exports), exports);
	};
}

describe('files compared', () => {
	const people = (email: string) => `id,email\n1,${email}\n`;

	it('go out without what a mask hides, on one page and in one JSON file', async () => {
		const saved = await compared({
			'a.csv': people(SECRET),
			'b.csv': people('bob@example.com'),
			'rules.aui.json': '{ "email": { "mask": "redact" } }'
		})();
		expect(saved.map((s) => s.name)).toEqual(
			expect.arrayContaining(['a + b.html', 'a + b.zip'])
		);
		for (const s of saved) expect([s.as, leaks(s.texts)]).toEqual([s.as, []]);
	});

	it('go into the zip as they are on disk, in their own encoding', async () => {
		const saved = await compared({
			'a.csv': 'id,city\n1,Brno\n',
			'b.csv': 'id,city\n1,Praha\n'
		})();
		const zip = saved.find((s) => s.as === 'files')!;
		expect(zip.texts).toEqual(
			expect.arrayContaining(['id,city\n1,Brno\n', 'id,city\n1,Praha\n'])
		);
	});

	it('are refused by the zip once one changed since they were compared', async () => {
		const files = {
			'a.csv': people('x'),
			'b.csv': people('y')
		};
		await expect(
			compared(files)({ ...files, 'b.csv': people(SECRET) })
		).rejects.toThrow('b.csv');
	});
});
