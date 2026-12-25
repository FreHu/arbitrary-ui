// Reads back what the app's Export writes, the page and the zip: no byte of one holds a value a mask hides.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { exportHtml } from '@arbitrary-ui/viewer/export/page';
import {
	besideIt,
	leaks,
	maskable,
	namedAndMasked,
	namedBy,
	plainCopyIn,
	SECRET,
	textsOfFiles,
	textsOfPage,
	wholeMaskedBy
} from '@arbitrary-ui/viewer/export/masked-testing';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import {
	copied,
	exported,
	exportedWith,
	zipped
} from '@arbitrary-ui/viewer/export/download-testing';
import { EXPORT_AS } from '@arbitrary-ui/viewer/export/export-as';
import type { DocumentToExport } from '@arbitrary-ui/viewer/export/export-document';
import { Exporting } from './exporting.svelte.ts';

vi.mock(
	'@arbitrary-ui/viewer/export/download',
	() => import('@arbitrary-ui/viewer/export/download-testing')
);
const { printed, downloaded } = vi.hoisted(() => ({
	printed: vi.fn(),
	downloaded: vi.fn()
}));
vi.mock('@arbitrary-ui/viewer/render/printing.svelte.ts', () => ({
	printPage: printed
}));
vi.mock('@arbitrary-ui/viewer/render/download', () => ({
	downloadFile: downloaded
}));
const said: string[] = [];
vi.mock('@arbitrary-ui/viewer/render/toast', () => ({
	toast: (message: string) => said.push(message)
}));

const text = (data: string | Uint8Array) =>
	typeof data === 'string' ? data : new TextDecoder().decode(data);

/** Exports the first of `files` as the app does once it opened it from their folder: as a page, and zipped. */
async function exports(
	files: Record<string, string | Uint8Array>,
	/** Holds what the reader set by clicking and hasn't saved. */
	unsaved: object = {},
	/** Holds what the preview says of its masks, and the text of the folder's `aui.json`. */
	{ maskNotes, folder }: { maskNotes?: string[]; folder?: string } = {}
): Promise<string[]> {
	const [name] = Object.keys(files);
	const own = `${name.slice(0, name.lastIndexOf('.'))}.aui.json`;
	const auiText = files[own] === undefined ? '' : text(files[own]);
	const value = parseResponse(text(files[name]), name).value;
	const { auiOptions } = documentOptions({
		aui: auiText,
		names: { data: name },
		language: 'en'
	});
	const shown = { ...auiOptions, ...unsaved };
	const exporting = new Exporting(
		{ catalogs: {} } as unknown as Workspace,
		() => ({
			work: {
				name,
				text: text(files[name]),
				value,
				auiOptions: shown,
				auiText,
				css: '',
				schema: '',
				schemaFiles: {},
				...(folder && { folderAui: [{ path: 'aui.json', text: folder }] })
			},
			maskNotes,
			read: {},
			title: name,
			printedName: name,
			auiName: own,
			settings: {
				auiOptions: shown,
				css: '',
				theme: '',
				language: 'en',
				format: {}
			},
			format: 'markdown',
			folder: () =>
				Promise.resolve({
					files: Object.keys(files),
					read: (path) => {
						const data = files[path];
						return Promise.resolve(
							typeof data === 'string' ? new TextEncoder().encode(data) : data
						);
					}
				})
		}),
		() => {}
	);
	exporting.run('page');
	exporting.run('files');
	await vi.waitFor(() =>
		expect([exported.length, zipped.length]).toEqual([1, 1])
	);
	const page = await exportHtml(
		{ js: '', css: '' },
		exported[0],
		exportedWith[0]
	);
	return [...(await textsOfPage(page)), ...(await textsOfFiles(zipped[0]))];
}

beforeEach(() => {
	for (const list of [exported, exportedWith, zipped, copied, said])
		list.length = 0;
	printed.mockClear();
	downloaded.mockClear();
});

const formats = Object.entries(await maskable());

describe('the app’s exports hold no value a mask hides', () => {
	describe.each(Object.entries(namedBy))(
		'in a file named by %s',
		(_, naming) => {
			it.each(formats)('%s', async (name, file) => {
				const { carried } = file;
				const texts = await exports(namedAndMasked(naming, name, file));
				expect(leaks(texts)).toEqual([]);
				expect(zipped[0].some((f) => f.name === `data/${name}`)).toBe(carried);
				await vi.waitFor(() =>
					expect(said.some((s) => s.includes(name))).toBe(!carried)
				);
			});
		}
	);

	it('nor the plain copy of a page, which shows the mask', async () => {
		const [page] = await exports({
			'people.csv': (await maskable())['people.csv'].data,
			'people.aui.json': '{ "email": { "mask": "redact" } }'
		});
		expect(plainCopyIn(page)).toMatch(/<td>Ann<\/td><td>•+<\/td>/);
		expect(leaks([plainCopyIn(page)])).toEqual([]);
	});

	it.each(Object.entries(namedBy))(
		'nor a file its own aui file masks whole, named by %s',
		async (_, naming) => {
			for (const [name, { data, unread }] of formats) {
				for (const list of [exported, exportedWith, zipped]) list.length = 0;
				const { file, options: aui } = wholeMaskedBy['its own aui file'](name);
				const options = unread ? { $: { mask: 'redact' } } : aui;
				const texts = await exports({
					...naming(name),
					[`data/${name}`]: data,
					...(!unread && besideIt(name)),
					[file]: JSON.stringify(options)
				});
				expect([name, leaks(texts)]).toEqual([name, []]);
			}
		}
	);

	it('nor the document itself, masked whole', async () => {
		for (const [name, { data, unread }] of formats) {
			if (unread || typeof data !== 'string') continue;
			for (const list of [exported, exportedWith, zipped]) list.length = 0;
			const own = name.replace(/\.\w+$/, '.aui.json');
			const { options } = wholeMaskedBy['its own aui file'](name);
			const texts = await exports({
				[name]: data,
				[own]: JSON.stringify(options)
			});
			expect([name, leaks(texts)]).toEqual([name, []]);
			expect(texts.join('\n')).toContain('••••••••');
		}
	});

	it('and say which masks hide nothing: the document’s, and a folder’s own, and its entry for a file that isn’t there', async () => {
		const entry = (match: string) => ({
			$: { match },
			email: { mask: 'redact' }
		});
		await exports(
			{ 'people.json': '[{ "email": "x" }]' },
			{},
			{
				maskNotes: ['The mask on “emial” hides nothing.'],
				folder: JSON.stringify({
					emali: { mask: 'redact' },
					$: { files: [entry('pepole.json'), entry('*.json')] }
				})
			}
		);
		// The page and the zip each say it.
		await vi.waitFor(() => expect(said).toHaveLength(2));
		for (const s of said) {
			expect(s).toContain('emial');
			expect(s).toMatch(/“emali”.*one file checked/);
			expect(s).toContain('pepole.json');
			expect(s).not.toContain('*.json');
		}
	});

	it('nor one a mask set by clicking and not saved hides', async () => {
		const page = {
			'report.md': 'See [them](people.csv).\n\n[Them](people.csv "embed")\n',
			'people.csv': `name,email\nAnn,${SECRET}\n`
		};
		const texts = await exports(page, {
			'$.blocks.people[].email': { mask: 'redact' }
		});
		expect(leaks(texts)).toEqual([]);
		expect(zipped[0].map((f) => f.name)).toContain('people.csv');
	});
});

/** Makes an export of `people.json`, its emails to be masked by the aui file `change` gives. */
function overPeople(change: Partial<DocumentToExport>, work = {}) {
	const value = [{ email: SECRET }];
	const doc: DocumentToExport = {
		work: {
			name: 'people.json',
			text: JSON.stringify(value),
			value,
			auiOptions: {},
			auiText: '',
			css: '',
			schema: '',
			schemaFiles: {},
			...work
		},
		title: 'people',
		read: {},
		printedName: 'people.json',
		auiName: 'people.aui.json',
		settings: { auiOptions: {}, language: 'en', format: {} } as never,
		format: 'json',
		...change
	};
	return new Exporting(
		{ catalogs: {} } as unknown as Workspace,
		() => doc,
		() => {}
	);
}

/** Lists what was saved or printed, by any way. */
const saved = () => [
	...exported,
	...zipped,
	...copied,
	...printed.mock.calls,
	...downloaded.mock.calls
];

describe('a text that doesn’t read stops every export', () => {
	/** Lacks its last bracket, with an email typed since the last read, which no mask found. */
	const BROKEN = `[{"id": 1},\n{"email": "${SECRET}"}`;
	const compared = (name: string, text: string) => ({
		files: [{ name, text }],
		text: '',
		auiText: '',
		unread: [{ name, error: 'Unexpected end of JSON input' }]
	});

	it.each<[string, Partial<DocumentToExport>, string]>([
		['the document', { error: 'Unexpected end of JSON input' }, 'people.json'],
		['a compared file', { comparison: compared('b.json', BROKEN) }, 'b.json']
	])(
		'%s: nothing is saved, and the message says the line',
		async (_, d, file) => {
			const exporting = overPeople(d, { text: BROKEN });
			for (const as of EXPORT_AS) exporting.run(as);
			await exporting.makeSchemaInTab();
			expect(said).toEqual(
				Array(EXPORT_AS.length + 1).fill(
					t('app.exportInvalid', { file, line: 2 })
				)
			);
			expect(saved()).toEqual([]);
		}
	);
});

describe('an aui file that doesn’t read stops every export', () => {
	/** Lacks its last brace. */
	const BROKEN = '{ "email": { "mask": "redact" }';
	const compared = {
		files: [{ name: 'b.aui.json', text: BROKEN }],
		text: '',
		auiText: ''
	};

	it.each<[string, Partial<DocumentToExport>, object, string]>([
		['the own aui file', {}, { auiText: BROKEN }, 'people.aui.json'],
		['one that holds no options', {}, { auiText: '[]' }, 'people.aui.json'],
		[
			'the folder’s aui.json',
			{},
			{ folderAui: [{ path: 'data/aui.json', text: BROKEN }] },
			'data/aui.json'
		],
		['a compared file’s', { comparison: compared }, {}, 'b.aui.json']
	])(
		'%s: nothing is saved, and the message names it',
		async (_, d, w, file) => {
			const exporting = overPeople(d, w);
			for (const as of EXPORT_AS) exporting.run(as);
			await exporting.makeSchemaInTab();
			expect(said).toEqual(
				Array(EXPORT_AS.length + 1).fill(t('app.exportAuiInvalid', { file }))
			);
			expect(saved()).toEqual([]);
		}
	);

	it('not one that reads and holds an option the app doesn’t know', async () => {
		const exporting = overPeople(
			{},
			{ auiText: '{ "email": { "nonsense": true } }' }
		);
		exporting.run('page');
		await vi.waitFor(() => expect(exported).toHaveLength(1));
	});
});
