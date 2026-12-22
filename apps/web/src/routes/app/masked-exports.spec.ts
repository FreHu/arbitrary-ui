// Reads back what the app's Export writes, the page and the zip: no byte of one holds a value a mask hides.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { exportHtml } from '@arbitrary-ui/viewer/export/page';
import {
	besideIt,
	leaks,
	maskable,
	maskedBy,
	namedBy,
	SECRET,
	textsOfFiles,
	textsOfPage,
	wholeMaskedBy
} from '@arbitrary-ui/viewer/export/masked-testing';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { exported, exportedWith, zipped } from '../../export/download-testing';
import { Exporting } from './exporting.svelte.ts';

vi.mock(
	'../../export/download.ts',
	() => import('../../export/download-testing')
);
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
			title: name,
			printedName: name,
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
	for (const list of [exported, exportedWith, zipped, said]) list.length = 0;
});

const formats = Object.entries(await maskable());

describe('the app’s exports hold no value a mask hides', () => {
	describe.each(Object.entries(namedBy))(
		'in a file named by %s',
		(_, naming) => {
			it.each(formats)('%s', async (name, { data, carried, unread }) => {
				const { options } = maskedBy['its own aui file'](name);
				const texts = await exports({
					...naming(name),
					[`data/${name}`]: data,
					...(!unread && besideIt(name)),
					[`data/${name.replace(/\.\w+$/, '')}.aui.json`]: JSON.stringify(
						unread ? { email: { mask: 'email' } } : options
					)
				});
				expect(leaks(texts)).toEqual([]);
				expect(zipped[0].some((f) => f.name === `data/${name}`)).toBe(carried);
				await vi.waitFor(() =>
					expect(said.some((s) => s.includes(name))).toBe(!carried)
				);
			});
		}
	);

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
		const entry = (match: string) => ({ match, email: { mask: 'redact' } });
		await exports(
			{ 'people.json': '[{ "email": "x" }]' },
			{},
			{
				maskNotes: ['The mask on “emial” hides nothing.'],
				folder: JSON.stringify({
					emali: { mask: 'redact' },
					files: [entry('pepole.json'), entry('*.json')]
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
