// Holds a file a markdown file embeds to what opening it alone gives, by the function every host asks
// (documentOptions): how it reads, and what its fields show as. A second way to work that out fails here.
import { describe, expect, it } from 'vitest';
import {
	cellReading,
	EACH,
	layered,
	resolveOptions,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { loadEmbed, overEmbed } from './markdown-embed';

type Files = Record<string, string>;
const under: Path = ['blocks', 1, 'value'];
const host = (files: Files) => (path: string) =>
	Promise.resolve(path in files ? new Blob([files[path]]) : undefined);
const json = (value: unknown) => JSON.stringify(value);

/** Reads the file at `path` as opening it alone does; gives its value and the options at a path in it. */
function alone(files: Files, path: string, language = 'en') {
	const slash = path.lastIndexOf('/') + 1;
	const [dir, data] = [path.slice(0, slash), path.slice(slash)];
	const layers = {
		names: { data },
		language,
		aui: files[path.replace(/\.\w+$/, '.aui.json')],
		folders:
			`${dir}aui.json` in files
				? [{ path: 'aui.json', text: files[`${dir}aui.json`] }]
				: []
	};
	const reading = cellReading(documentOptions(layers).auiOptions);
	const parsed = parseResponse(files[path], data, reading);
	const { auiOptions, schemaOptions } = documentOptions({
		...layers,
		schema: files[path.replace(/\.\w+$/, '.schema.json')],
		comments: parsed.comments
	});
	return {
		value: parsed.value,
		at: (p: Path) =>
			p.length
				? at(schemaOptions, auiOptions, p)
				: layered(schemaOptions?.$, auiOptions.$)
	};
}

/** Reads it embedded, under a document whose own options and folder's `aui.json` are these. */
async function embedded(
	files: Files,
	path: string,
	document: { auiOptions: AuiOptions; ownOptions?: AuiOptions } = {
		auiOptions: {}
	},
	language = 'en'
) {
	const read = await loadEmbed(host(files), { path }, under, { language });
	if (read.kind !== 'data') throw new Error(read.kind);
	const options = overEmbed(read.options, document);
	return {
		value: read.value,
		at: (p: Path) => at(read.beside.schemaOptions, options, [...under, ...p])
	};
}

const at = (low: AuiOptions | undefined, high: AuiOptions, p: Path) =>
	layered(resolveOptions(low, p), resolveOptions(high, p));

/** Reads its first line as a header, unless told that it has none. */
const CSV = 'load;1.0;a|b;n/a\nparse;1.10;c;7\nbuild;1.2;d;9\n';
/** Says that the file has no header and how its columns read, by the entry for it. */
const ENTRY = {
	$: { match: 'timings.csv', header: false },
	'column 2': { format: 'version' },
	'column 3': { separator: '|' },
	'column 4': { sourceUnit: 'ms', label: 'Took' }
};

describe('a file embedded in a document', () => {
	it.each<[string, string, Files]>([
		[
			'has what its folder’s entry for it says',
			'timings.csv',
			{ 'timings.csv': CSV, 'aui.json': json({ $: { files: [ENTRY] } }) }
		],
		[
			'has what an aui.json in a folder below says',
			'data/timings.csv',
			{
				'data/timings.csv': CSV,
				'data/aui.json': json({ $: { files: [ENTRY] } }),
				'aui.json': json({ 'column 4': { label: 'Not for it' } })
			}
		],
		[
			'has its own aui file’s over its folder’s, option by option',
			'timings.csv',
			{
				'timings.csv': CSV,
				'aui.json': json({
					$: { files: [ENTRY] },
					'column 1': { label: { en: 'Step', sk: 'Krok' }, format: 'chip' }
				}),
				'timings.aui.json': json({
					'column 1': { label: 'Stage' },
					'$[].column 4': { decimals: 1 }
				})
			}
		],
		[
			'has what it states itself under both, and its schema’s words over that',
			'timings.csv',
			{
				'timings.csv': 'step,ms\nload,1.50\nparse,2.25\n',
				'timings.schema.json': json({
					items: { properties: { ms: { title: 'Time' } } }
				}),
				'aui.json': json({ '$[].ms': { sourceUnit: 'ms' } })
			}
		]
	])('%s', async (_, path, files) => {
		const [own, inside] = [alone(files, path), await embedded(files, path)];
		expect(inside.value).toEqual(own.value);
		const [row] = own.value as object[];
		// The files beside it count for something, or nothing is held here.
		const bare = alone({ [path]: files[path] }, path);
		const column = Object.keys(row).at(-1)!;
		expect(own.at([0, column])).not.toEqual(bare.at([0, column]));
		for (const c of Object.keys(row))
			for (const item of [0, EACH])
				expect(inside.at([item, c]), c).toEqual(own.at([item, c]));
		expect(inside.at([])).toEqual(own.at([]));
	});
});

describe('who wins over an embedded file’s options', () => {
	const FOLDER = { ms: { label: 'Folder', sourceUnit: 'ms' } };
	const files = (own: object, folder: object = FOLDER, more: Files = {}) => ({
		'd/t.csv': 'ms,2024\n1,5\n2,6\n',
		't.csv': 'ms,2024\n1,5\n2,6\n',
		'aui.json': json(folder),
		't.aui.json': json(own),
		'd/t.aui.json': json(own),
		...more
	});
	/** Gives the options of the document in the root folder: its folder's, with its own laid over, and its own alone. */
	const document = (
		own: object = {},
		folder: object = FOLDER,
		language = 'en'
	) =>
		documentOptions({
			names: { data: 'report.md' },
			language,
			aui: json(own),
			folders: [{ path: 'aui.json', text: json(folder) }]
		});
	const both = ['t.csv', 'd/t.csv'];

	it.each<[string, object, object, string?]>([
		['a name', FOLDER, { ms: { label: 'Own' } }],
		[
			'an entry that fits the document too',
			{ $: { files: [{ $: { match: '*' }, ...FOLDER }] } },
			{ ms: { label: 'Own' } }
		],
		[
			'a label per language',
			{ ms: { label: { en: 'Folder', sk: 'Priečinok' } } },
			{ ms: { label: { en: 'Own', sk: 'Vlastný' } } },
			'sk'
		],
		[
			'values that merge',
			{ ms: { values: { 1: 'Folder', 2: 'Both' } } },
			{ ms: { values: { 1: 'Own' } } }
		]
	])(
		'its own aui file over the folder the document is in: %s',
		async (_, folder, own, language = 'en') => {
			for (const path of both) {
				const all = files(own, folder);
				const doc = document(
					{ ms: { values: { 9: 'Report' } } },
					folder,
					language
				);
				const read = await embedded(all, path, doc, language);
				expect(read.at([0, 'ms']), path).toMatchObject(
					alone(all, path, language).at([0, 'ms'])!
				);
			}
		}
	);

	it('its own folder’s over the document’s folder', async () => {
		const more = { 'd/aui.json': json({ ms: { label: 'Below' } }) };
		const all = files({}, FOLDER, more);
		const read = await embedded(all, 'd/t.csv', document());
		expect(read.at([0, 'ms'])?.label).toBe('Below');
	});

	it.each([
		['by name', { ms: { label: 'Report' } }],
		['by name, as its folder says it too', { ms: { label: 'Folder' } }],
		['by its place', { '$.blocks[1].value[].ms': { label: 'Report' } }],
		[
			'by its place, every block',
			{ '$.blocks[*].value[].ms': { label: 'Report' } }
		]
	])('the document’s own aui file over all, %s', async (_, own) => {
		const [{ label }] = Object.values(own);
		for (const path of both) {
			const doc = document(own);
			const over = await embedded(files({ ms: { label: 'Own' } }), path, doc);
			expect(over.at([0, 'ms'])?.label).toBe(label);
			// The options it doesn't set stay.
			const read = await embedded(files({ ms: { decimals: 1 } }), path, doc);
			expect(read.at([0, 'ms'])).toMatchObject({ label, decimals: 1 });
		}
	});

	it('the document’s own on a column with a number for a name', async () => {
		const all = files({ 2024: { label: 'Own' } });
		const doc = document({ 2024: { label: 'Report' } });
		const read = await embedded(all, 't.csv', doc);
		expect(read.at([0, '2024'])?.label).toBe('Report');
	});

	it('a mask of the file stays under the document’s options', async () => {
		const read = await embedded(
			files({ ms: { mask: 'redact' } }),
			't.csv',
			document({ ms: { label: 'Report' } })
		);
		expect(read.at([0, 'ms'])).toMatchObject({
			label: 'Report',
			mask: 'redact'
		});
	});
});
