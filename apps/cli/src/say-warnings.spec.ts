// Every command that reads a data file says on stderr what is wrong with it, in the page's words.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import '@arbitrary-ui/shipped/install-core';
import { addFieldsFile } from './add-fields-file';
import { diffFiles } from './diff-files';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions, ReadOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { dataSchemaFile } from './infer-schema';
import { optionsOf } from './options-file';
import { searchFile, selectFile, type SearchOptions } from './query-file';
import { reportFiles } from './report-files';
import { linkedLine } from './say-warnings';
import { setValue } from './set-value';

const folder = new TempFolder();
const o = options<ReadOptions>;
const several = { sidecars: true, language: 'en' } as const;

let said: string[] = [];
beforeEach(() => {
	said = [];
	vi.spyOn(console, 'error').mockImplementation((line: string) => {
		said.push(line);
	});
});
afterEach(() => vi.restoreAllMocks());

/** Holds a CSV with a row longer than its header. */
const LONG = 'a,b\n1,2\n3,4\n5,6,7\n8,9\n';
const long = (name: string) =>
	`warning: ${name}: A row has more fields than the header. Extra fields show in new columns, and earlier values may be misaligned: line 4 (3 fields)`;

/** Runs each command that reads one data file, as cli.ts calls it. */
const ONE: [string, (path: string) => Promise<unknown>][] = [
	[
		'export, report, expr',
		(path) => exportWithEmbeds(path, options<ExportOptions>())
	],
	['select', (path) => selectFile(path, '$[0]', o())],
	[
		'search',
		(path) =>
			searchFile(path, { text: '8' }, options<SearchOptions>({ max: 9 }))
	],
	['add-fields', (path) => addFieldsFile(path, o())],
	['options', (path) => optionsOf(path, o())],
	['infer-schema', (path) => dataSchemaFile(path)],
	['set', (path) => setValue(path, '$[0].a', '9')]
];

/** Runs each command that reads several. */
const SEVERAL: [string, (paths: string[]) => Promise<unknown>][] = [
	['diff', (paths) => diffFiles(paths, { ...several, format: 'markdown' })],
	[
		'report of several files',
		(paths) => reportFiles(paths, several, { locale: 'en-US', timeZone: 'UTC' })
	]
];

describe('a command says what is wrong with the file it reads', () => {
	it.each(ONE)('%s', async (_, run) => {
		await run(folder.write({ 'long.csv': LONG }));
		expect(said).toEqual([long('long.csv')]);
	});

	it.each(ONE)('%s: nothing where nothing is wrong', async (_, run) => {
		await run(
			folder.write({ 'fine.csv': '\uFEFFa,b\r\n1,2\r\n3,4\r\n5,6\r\n8\r\n' })
		);
		expect(said).toEqual([]);
	});

	it.each(SEVERAL)('%s, of each file', async (_, run) => {
		await run(folder.writeAll({ 'long.csv': LONG, 'b.csv': LONG }));
		expect(said).toEqual([long('long.csv'), long('b.csv')]);
	});

	it('of a file a markdown one embeds, as export and search read it', async () => {
		const path = folder.write({
			'notes.md': '[Long](data/long.csv "embed")\n',
			'data/long.csv': LONG
		});
		const read = await exportWithEmbeds(path, options<ExportOptions>());
		expect(said).toEqual([long('data/long.csv')]);
		expect(read.fileWarnings).toEqual([
			long('data/long.csv').replace('warning: ', '')
		]);
		said = [];
		await searchFile(path, { text: '8' }, options<SearchOptions>({ max: 9 }));
		expect(said).toEqual([long('data/long.csv')]);
	});

	it.each<[string, Record<string, string | Uint8Array>, RegExp]>([
		[
			'a key written twice',
			{ 'a.json': '[{ "id": 1, "id": 2 }]' },
			/^warning: a\.json: \$\[0\]\.id: Written 2 times in this object/
		],
		[
			'a quote never closed',
			{ 'q.csv': 'a,b\n1,2\n3,4\n5,6\n7,"8\n9,10\n' },
			/^warning: q\.csv: An unclosed quote in a cell.*line 5$/
		],
		[
			'a guessed encoding',
			{
				'e.csv': Uint8Array.from(
					[...'id,city\n1,Plze?\n2,?esk? Bud?jovice\n3,Brno\n'].map(
						(c, i, all) =>
							c !== '?'
								? c.charCodeAt(0)
								: [0xf2, 0xc8, 0xe9, 0xec][
										all.slice(0, i).filter((x) => x === '?').length
									]
					)
				)
			},
			/^warning: e\.csv isn't UTF-8\. Guessed to be [\w-]+\.$/
		]
	])('%s', async (_, files, line) => {
		await selectFile(folder.write(files), '$', o());
		expect(said).toEqual([expect.stringMatching(line)]);
	});

	it('of a token that its signature isn’t checked, its claims selected', async () => {
		const path = folder.write({ 'access.jwt': madeUpToken({ sub: 'ann' }) });
		const found = await selectFile(path, '$.payload.sub', o());
		expect(JSON.stringify(found)).toContain('"ann"');
		expect(said).toEqual([
			"warning: access.jwt: This is what the token says, not proof that it is genuine: its signature isn't checked."
		]);
	});

	it('of two tokens compared, whose claims are what differs', async () => {
		const [works, fails] = ['orders', 'stock'].map((aud) =>
			madeUpToken({ sub: 'ann', aud })
		);
		const paths = folder.writeAll({ 'works.jwt': works, 'fails.jwt': fails });
		const { text } = await diffFiles(paths, { ...several, format: 'markdown' });
		expect(text).toContain('payload.aud');
		expect(text).not.toContain(works.split('.')[1]);
		expect(said).toEqual(
			['works', 'fails'].map((n) =>
				expect.stringMatching(
					new RegExp(`^warning: ${n}\\.jwt: .*its signature isn't checked\\.$`)
				)
			)
		);
	});

	it('leaves a first line read as data alone where an option states it', async () => {
		const files = {
			'sites.csv': '1,google.com\n2,youtube.com\n3,wikipedia.org\n'
		};
		await selectFile(folder.write(files), '$', o());
		expect(said.join()).toContain('Read without a header');
		said = [];
		await selectFile(
			folder.write({
				...files,
				'sites.aui.json': '{ "$": { "header": false } }'
			}),
			'$',
			o()
		);
		expect(said).toEqual([]);
	});
});

describe('the line on linked files in a page', () => {
	it('names one, a few, or the first of many', () => {
		const files = ['a.md', 'b.md', 'c.md', 'd.md', 'e.md', 'f.md', 'g.md'];
		expect(linkedLine(['a.md'])).toBe('Also in the page, a linked file: a.md.');
		expect(linkedLine(files.slice(0, 2))).toBe(
			'Also in the page, 2 linked files: a.md and b.md.'
		);
		expect(linkedLine(files)).toBe(
			'Also in the page, 7 linked files: a.md, b.md, c.md, d.md, e.md, and 2 more.'
		);
	});
});
