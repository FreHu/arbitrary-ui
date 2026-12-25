// Reads finished pages back, as the command line writes them: no byte of one holds a value a mask hides.
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import {
	exportParts,
	type ExportedDoc,
	type ExportedPage
} from '@arbitrary-ui/viewer/export/page';
import {
	besideIt,
	leaks,
	maskable,
	maskedBy,
	namedBy,
	plainCopyIn,
	SECRET,
	textsOfPage,
	wholeMaskedBy
} from '@arbitrary-ui/viewer/export/masked-testing';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { folderOf } from './folder-files';

const folder = new TempFolder();

/** Exports the first of `files` as `export` does. */
async function exported(
	files: Record<string, string | Uint8Array>,
	o: Partial<ExportOptions> = {}
): Promise<
	ExportedPage & { html: string; warnings: string[]; doc: ExportedDoc }
> {
	const input = folder.write(files);
	const { doc, hidden, warnings } = await exportWithEmbeds(
		input,
		options<ExportOptions>(o)
	);
	const page = await exportParts({ js: '', css: '' }, doc, {
		hidden,
		folder: await folderOf(folder.dir)
	});
	return { ...page, html: page.parts.join(''), warnings, doc };
}

const formats = Object.entries(await maskable());

describe('an exported page holds no value a mask hides', () => {
	describe.each(Object.entries(namedBy))(
		'in a file named by %s',
		(_, naming) => {
			describe.each(Object.entries(maskedBy))(
				'masked by %s',
				(_by, masking) => {
					it.each(formats)('%s', async (name, { data, carried, unread }) => {
						const { file, options: aui } = masking(name);
						const documents = naming(name);
						const [document] = Object.keys(documents);
						const at =
							file === 'report.aui.json'
								? document.replace(/\.\w+$/, '.aui.json')
								: file;
						const { html, notes, warnings } = await exported({
							...documents,
							[`data/${name}`]: data,
							...(unread
								? { [at]: '{ "email": { "mask": "email" } }' }
								: { ...besideIt(name), [at]: JSON.stringify(aui) })
						});
						expect(leaks(await textsOfPage(html))).toEqual([]);
						expect(leaks([...notes, ...warnings])).toEqual([]);
						// The command line reads an embed into its place: the page needs no file then.
						const inPlace = documents[document].startsWith('[Them]');
						const went = html.includes(`data-path="data/${name}"`);
						if (inPlace) expect(went).toBe(false);
						else {
							expect(went).toBe(carried);
							expect(notes.some((n) => n.includes(name))).toBe(!carried);
						}
					});
				}
			);
		}
	);

	it('in the plain copy, which shows the mask', async () => {
		const { html } = await exported({
			'people.csv': (await maskable())['people.csv'].data,
			'people.aui.json': '{ "email": { "mask": "redact" } }'
		});
		expect(plainCopyIn(html)).toMatch(/<td>Ann<\/td><td>•+<\/td>/);
		expect(leaks([plainCopyIn(html)])).toEqual([]);
	});

	it.each(formats.filter(([, { unread }]) => !unread))(
		'in %s itself',
		async (name, { data }) => {
			const { html } = await exported({
				[`data/${name}`]: data,
				...besideIt(name),
				'data/aui.json': JSON.stringify(
					maskedBy['its folder’s aui.json'](name).options
				)
			});
			expect(leaks(await textsOfPage(html))).toEqual([]);
		}
	);

	/** Gives what lies beside a file masked whole at `file`: of one nothing can read, the mask alone. */
	const besideWhole = (
		name: string,
		file: string,
		aui: object,
		unread: boolean | undefined
	): Record<string, string> => ({
		...(!unread && besideIt(name)),
		[file]: JSON.stringify(unread ? { $: { mask: 'redact' } } : aui)
	});
	/** Exports the first of `documents` beside the file `name` of each format, masked whole. */
	const wholes = async (
		documents: (name: string) => Record<string, string>,
		masking: (typeof wholeMaskedBy)[string]
	) => {
		for (const [name, { data, unread }] of formats) {
			const { file, options: aui } = masking(name);
			const files = { ...documents(name), [`data/${name}`]: data };
			const own = Object.keys(files)[0].replace(/\.\w+$/, '.aui.json');
			const { html, notes, warnings } = await exported({
				...files,
				...besideWhole(
					name,
					file === 'report.aui.json' ? own : file,
					aui,
					unread
				)
			});
			expect([name, leaks(await textsOfPage(html))]).toEqual([name, []]);
			expect([name, leaks([...notes, ...warnings])]).toEqual([name, []]);
		}
	};
	const { 'the document’s aui file, on every block': everyBlock, ...wholeBy } =
		wholeMaskedBy;

	describe.each(Object.entries(wholeBy))('masked whole by %s', (_, masking) => {
		it.each(Object.entries(namedBy))('named by %s', (_by, naming) =>
			wholes(naming, masking)
		);
	});

	it.each(['an embed', 'an embed in a file it embeds'])(
		'masked whole by a mask on every block of the document that names it by %s',
		(by) => wholes(namedBy[by], everyBlock)
	);

	it.each([
		'its own aui file',
		'its folder’s aui.json',
		'an entry of its folder’s aui.json'
	])('in the document itself, masked whole by %s', async (by) => {
		const read = formats.filter(([name]) => name !== 'broken.json');
		for (const [name, { data, unread }] of read) {
			const { file, options: aui } = wholeMaskedBy[by](name);
			const { html, doc } = await exported({
				[`data/${name}`]: data,
				...besideWhole(name, file, aui, unread)
			});
			expect([name, leaks(await textsOfPage(html))]).toEqual([name, []]);
			expect([name, doc.value]).toEqual([name, REDACTED]);
		}
	});

	it('in a file beside it that its options mask at the place it is embedded', async () => {
		const { html } = await exported({
			'report.md': 'See [them](people.csv).\n\n[Them](people.csv "embed")\n',
			'report.aui.json': '{ "$.blocks.people[].email": { "mask": "redact" } }',
			'people.csv': `name,email\nAnn,${SECRET}\n`
		});
		expect(leaks(await textsOfPage(html))).toEqual([]);
		expect(html).toContain('data-path="people.csv"');
	});

	it('in what --options masks', async () => {
		const { html } = await exported(
			{
				'report.md': 'See [them](people.csv).\n',
				'people.csv': `name,email\nAnn,${SECRET}\n`
			},
			{ auiText: '{ "email": { "mask": "ends" } }' }
		);
		expect(leaks(await textsOfPage(html))).toEqual([]);
	});
});

describe('an aui file that isn’t JSON', () => {
	/** Lacks its last brace. */
	const BROKEN = '{ "email": { "mask": "redact" }';
	const people = `name,email\nAnn,${SECRET}\n`;

	it.each(['people.aui.json', 'aui.json'])(
		'beside the data, as %s, stops the export',
		async (name) => {
			await expect(
				exported({ 'people.csv': people, [name]: BROKEN })
			).rejects.toThrow(`${name}: not JSON.`);
		}
	);

	it('beside an embedded file leaves that file out, and says so', async () => {
		const { html, warnings } = await exported({
			'report.md': '[People](data/people.csv "embed")\n',
			'data/people.csv': people,
			'data/people.aui.json': BROKEN
		});
		expect(leaks(await textsOfPage(html))).toEqual([]);
		expect(warnings.join('\n')).toMatch(/data\/people\.csv: .*isn't JSON/);
	});
});

describe('a mask that hides nothing is a warning', () => {
	const people = `[{ "name": "Ann", "email": "${SECRET}" }]`;
	const page = '```json #sales\n[{ "email": "x" }]\n```\n';
	/** Lists the warnings of what is exported with `aui` beside `data`. */
	const warned = async (
		name: string,
		data: string,
		files: Record<string, string>
	) => (await exported({ [name]: data, ...files })).warnings.join('\n');

	it.each<[string, string, string, Record<string, string>, RegExp]>([
		[
			'a misspelt name',
			'people.json',
			people,
			{ 'people.aui.json': '{ "emial": { "mask": "redact" } }' },
			/"emial" \(did you mean "email"\?\)/
		],
		[
			'a value that is no mask',
			'people.json',
			people,
			{ 'people.aui.json': '{ "email": { "mask": true } }' },
			/"email"\.mask: unsupported value true/
		],
		[
			'a block that is gone',
			'page.md',
			page,
			{ 'page.aui.json': '{ "$.blocks.orders": { "mask": "redact" } }' },
			/page\.aui\.json: .*\$\.blocks\.orders/
		],
		[
			'a name in no file a page embeds',
			'page.md',
			'[People](people.json "embed")\n',
			{
				'people.json': people,
				'page.aui.json': '{ "emial": { "mask": "redact" } }'
			},
			/page\.aui\.json: .*emial/
		],
		[
			'an entry for a file that isn’t there',
			'people.json',
			people,
			{
				'aui.json':
					'{ "$": { "files": [{ "$": { "match": "pepole.json" }, "email": { "mask": "redact" } }] } }'
			},
			/aui\.json: .*pepole\.json/
		],
		[
			'a folder’s mask on a name in none of its files',
			'people.json',
			people,
			{ 'aui.json': '{ "emial": { "mask": "redact" } }' },
			/aui\.json: .*“emial”.*one file checked/
		],
		[
			'a name an embedded file’s own aui file misspells',
			'page.md',
			'[People](people.json "embed")\n',
			{
				'people.json': people,
				'people.aui.json': '{ "emial": { "mask": "redact" } }'
			},
			/people\.aui\.json: .*“emial”.*“people\.json”/
		]
	])('%s', async (_, name, data, files, warning) => {
		expect(await warned(name, data, files)).toMatch(warning);
	});

	it('none for a mask that reaches an embedded file, or a folder’s for its other files', async () => {
		const files = {
			'people.json': people,
			'page.aui.json': '{ "email": { "mask": "redact" } }',
			'aui.json': '{ "phone": { "mask": "redact" } }',
			'phones.json': '[{ "phone": "123" }]'
		};
		expect(
			await warned('page.md', '[People](people.json "embed")\n', files)
		).toBe('');
	});
});
