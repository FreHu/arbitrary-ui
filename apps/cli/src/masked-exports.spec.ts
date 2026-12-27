// Reads finished pages back, as the command line writes them: no byte of one holds a value a mask hides.
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import {
	exportParts,
	type ExportedDoc,
	type ExportedPage
} from '@arbitrary-ui/viewer/export/page';
import {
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

const files = await maskable();

/** Lists the cases: each format, each way to name a file and each place for a mask once. */
const CASES: [name: string, naming: string, masking: string][] = [
	...Object.keys(files).map((name): [string, string, string] => [
		name,
		'a link',
		'its own aui file'
	]),
	['people.csv', 'an embed', 'its own aui file'],
	['people.csv', 'a link in a file it links', 'its own aui file'],
	['people.csv', 'an embed in a file it embeds', 'its own aui file'],
	['people.csv', 'a path in data', 'its own aui file'],
	['people.csv', 'a link', 'its folder’s aui.json'],
	['people.csv', 'a link', 'an entry of its folder’s aui.json'],
	['people.csv', 'a link', 'the document’s aui file'],
	// The document's mask goes on through the file between them.
	['people.csv', 'a link in a file it links', 'the document’s aui file'],
	['people.csv', 'an embed in a file it embeds', 'the document’s aui file']
];

describe('an exported page holds no value a mask hides', () => {
	it.each(CASES)('in %s, named by %s, masked by %s', async (name, by, at) => {
		const { data, carried, unread } = files[name];
		const { file, options: aui } = maskedBy[at](name);
		const { html, notes, warnings } = await exported({
			...namedBy[by](name),
			[`data/${name}`]: data,
			[file]: unread ? '{ "email": { "mask": "email" } }' : JSON.stringify(aui)
		});
		expect(leaks(await textsOfPage(html))).toEqual([]);
		expect(leaks([...notes, ...warnings])).toEqual([]);
		// The command line reads an embed into its place: the page needs no file then.
		const went = html.includes(`data-path="data/${name}"`);
		if (by === 'an embed') expect(went).toBe(false);
		else {
			expect(went).toBe(carried);
			expect(notes.some((n) => n.includes(name))).toBe(!carried);
		}
	});

	it('in the plain copy, which shows the mask', async () => {
		const { html } = await exported({
			'people.csv': files['people.csv'].data,
			'people.aui.json': '{ "email": { "mask": "redact" } }'
		});
		expect(plainCopyIn(html)).toMatch(/<td>Ann<\/td><td>•+<\/td>/);
		expect(leaks([plainCopyIn(html)])).toEqual([]);
	});

	it.each(['people.csv', 'encoded.json', 'people.md', 'people.xlsx'])(
		'in %s itself',
		async (name) => {
			const { html } = await exported({
				[`data/${name}`]: files[name].data,
				'data/aui.json': JSON.stringify(
					maskedBy['its folder’s aui.json'](name).options
				)
			});
			expect(leaks(await textsOfPage(html))).toEqual([]);
		}
	);

	it.each([
		...Object.keys(wholeMaskedBy).map((at) => ['people.csv', at]),
		['people.md', 'its own aui file'],
		['people.xlsx', 'its own aui file']
	])('in %s, embedded and masked whole by %s', async (name, at) => {
		const { file, options: aui } = wholeMaskedBy[at](name);
		const { html, notes, warnings } = await exported({
			...namedBy['an embed'](name),
			[`data/${name}`]: files[name].data,
			[file]: JSON.stringify(aui)
		});
		expect(leaks(await textsOfPage(html))).toEqual([]);
		expect(leaks([...notes, ...warnings])).toEqual([]);
	});

	it('in the document itself, masked whole', async () => {
		const { file, options: aui } =
			wholeMaskedBy['its own aui file']('people.csv');
		const { html, doc } = await exported({
			'data/people.csv': files['people.csv'].data,
			[file]: JSON.stringify(aui)
		});
		expect(leaks(await textsOfPage(html))).toEqual([]);
		expect(doc.value).toEqual(REDACTED);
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
