import { describe, expect, it } from 'vitest';
import type { DocShown } from '../preview-page/doc-shown';
import { filesIn } from './masked-testing';
import { everyExport, shownToExport } from '../preview-page/export-testing';
import type { ToolbarExports } from '../preview-page/toolbar';

const NO_CODE: ToolbarExports = {
	runtime: () => Promise.resolve({ js: '', css: '' })
};

/** Exports people.json, its one email under a mask, in every way. */
const exported = (doc: Partial<NonNullable<DocShown['doc']>>) =>
	everyExport(
		shownToExport(
			{
				name: 'people.json',
				text: '[{"email":"ann@example.com"}]',
				css: '',
				auiOptions: {},
				files: { auiText: '' },
				...doc
			},
			NO_CODE
		),
		NO_CODE
	);

describe('a file that isn’t in UTF-8', () => {
	/** Zips cities.csv, read from windows-1250, its text `now`, and gives the file in the zip and the notes. */
	const zipped = async (now: string) => {
		const text = 'id,city\n1,Plzeň\n';
		const saved = await exported({
			name: 'cities.csv',
			text: now,
			textFile: {
				bytes: new Uint8Array(
					[...text].map((c) => (c === 'ň' ? 0xf2 : c.charCodeAt(0)))
				),
				decoded: { text, encoding: 'windows-1250', by: 'chosen' }
			}
		});
		const { data, notes } = saved.find((s) => s.as === 'files')!;
		const [file] = await filesIn(new Uint8Array(await data.arrayBuffer()));
		return { file, notes: notes.join() };
	};

	it('stays in its encoding in the zip, edits too', async () => {
		const { file, notes } = await zipped('id,city\n1,Plzeň\n2,Brno\n');
		expect(new TextDecoder('windows-1250').decode(file)).toBe(
			'id,city\n1,Plzeň\n2,Brno\n'
		);
		expect(notes).toBe('');
	});

	it('goes as UTF-8 where that lacks a character typed since, and the export says so', async () => {
		const { file, notes } = await zipped('id,city\n1,東京\n');
		expect(new TextDecoder().decode(file)).toContain('東京');
		expect(notes).toContain('windows-1250');
	});
});

describe('a file beside the document that can’t be read', () => {
	/** Exports a page that embeds people.csv, whose folder lists `unread` and can't read it. */
	const without = (unread: string) => {
		const files: Record<string, string> = {
			'people.csv': 'name,email\nAnn,ann@example.com\n',
			'people.aui.json': '{ "email": { "mask": "redact" } }'
		};
		const exports: ToolbarExports = {
			...NO_CODE,
			folder: () =>
				Promise.resolve({
					files: Object.keys(files),
					read: (path) =>
						Promise.resolve(
							path === unread || files[path] === undefined
								? undefined
								: new TextEncoder().encode(files[path])
						)
				})
		};
		return everyExport(
			shownToExport(
				{
					name: 'report.md',
					text: '[Them](people.csv "embed")\n',
					css: '',
					auiOptions: {},
					files: { auiText: '' }
				},
				exports
			),
			exports
		);
	};

	it.each(['people.csv', 'people.aui.json'])(
		'%s: the file stays behind, and the export says so',
		async (unread) => {
			const saved = await without(unread);
			expect(saved.map((s) => s.as)).toEqual(['page', 'files']);
			for (const { texts, notes } of saved) {
				expect(texts.some((t) => t.includes('ann@example.com'))).toBe(false);
				expect(notes.join()).toContain('people.csv');
			}
		}
	);
});
