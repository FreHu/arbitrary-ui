import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { describe, expect, it, vi } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import type { DocShown } from '../preview-page/doc-shown';
import { useSaver } from '../render/download';
import { markdownCheck } from '../render/markdown/markdown-check.svelte';
import { exportDocument, type FileExport } from './export-document';
import { filesIn, plainCopyIn } from './masked-testing';
import {
	everyExport,
	shownToExport,
	TAKES_ALL
} from '../preview-page/export-testing';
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

describe('an exported file’s title', () => {
	const titles = async (auiOptions: AuiOptions) => {
		const saved = await exported({
			text: '[{"title":"Plan of ann@example.com","name":"ann@example.com"}]',
			auiOptions
		});
		return {
			names: saved.map((s) => s.name),
			texts: saved.flatMap((s) => s.texts)
		};
	};

	it('is the file’s name, and a title or name field shows only its mask', async () => {
		const { names, texts } = await titles({
			title: { mask: 'redact' },
			name: { mask: 'redact' }
		});
		expect(names.filter((n) => n.startsWith('people'))).toHaveLength(3);
		expect(texts.join()).not.toContain('ann@');
	});

	it('is the heading as it was written, whatever a mask hides', async () => {
		const { names } = await titles({
			$: { heading: 'Mail of ann@example.com' },
			email: { mask: 'redact' },
			name: { mask: 'redact' }
		});
		expect(names.filter((n) => n.startsWith('Mail of ann@'))).toHaveLength(2);
	});
});

describe('an exported token', () => {
	it('carries the names its schema gives, as the app shows them', () => {
		const d = shownToExport(
			{
				name: 't.jwt',
				text: madeUpToken(),
				css: '',
				auiOptions: {},
				files: { auiText: '' }
			},
			NO_CODE
		);
		expect(Object.keys(d.settings.schemaOptions ?? {})).not.toEqual([]);
	});
});

/** Zips a CSV whose bytes are `read` in windows-1250, as `doc` shows it, and gives the file in the zip and the notes. */
async function zippedFrom1250(
	read: string,
	doc: Partial<NonNullable<DocShown['doc']>>
) {
	const saved = await exported({
		text: read,
		textFile: {
			bytes: new Uint8Array(
				[...read].map((c) => (c === 'ň' ? 0xf2 : c.charCodeAt(0)))
			),
			decoded: { text: read, encoding: 'windows-1250', by: 'chosen' }
		},
		...doc
	});
	const { data, notes } = saved.find((s) => s.as === 'files')!;
	const [file] = await filesIn(new Uint8Array(await data.arrayBuffer()));
	return { file, notes: notes.join() };
}

describe('a file that isn’t in UTF-8', () => {
	/** Zips cities.csv, its text `now`. */
	const zipped = (now: string) =>
		zippedFrom1250('id,city\n1,Plzeň\n', { name: 'cities.csv', text: now });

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

describe('a file that is there and can’t be read', () => {
	const files: Record<string, string> = {
		'people.csv': 'name,email\nAnn,ann@example.com\n',
		'people.aui.json': '{ "email": { "mask": "redact" } }',
		'face.png': 'PNG',
		'report.css': '.au-th {}'
	};

	/** Exports report.md as `as` says, its folder unable to read `unread`, and gives what was saved. */
	const exporting = async (as: FileExport, unread: string[]) => {
		const exports: ToolbarExports = {
			...NO_CODE,
			folder: () =>
				Promise.resolve({
					files: Object.keys(files),
					read: (path) =>
						Promise.resolve(
							unread.includes(path) || files[path] === undefined
								? undefined
								: new TextEncoder().encode(files[path])
						)
				})
		};
		const saved: string[] = [];
		const unsave = useSaver((name) => {
			saved.push(name);
			return Promise.resolve('saved');
		});
		const d = shownToExport(
			{
				name: 'report.md',
				text: '[Them](people.csv "embed")\n\n![](face.png)\n',
				css: '',
				auiOptions: {},
				files: { auiText: '' }
			},
			exports
		);
		try {
			await exportDocument(as, d, exports, TAKES_ALL);
			return { saved };
		} catch (e) {
			return { saved, said: messageOf(e) };
		} finally {
			unsave();
		}
	};

	describe.each(['page', 'files'] as const)('as %s', (as) => {
		// Its own report.css too: named by no file, and part of the export.
		it.each(['people.csv', 'people.aui.json', 'face.png', 'report.css'])(
			'%s stops it, with nothing saved',
			async (unread) => {
				const got = await exporting(as, [unread]);
				expect(got.saved).toEqual([]);
				expect(got.said).toContain(unread);
			}
		);

		it('saves once they all read', async () => {
			expect((await exporting(as, [])).saved).toHaveLength(1);
		});
	});
});

describe('a linked markdown file that would freeze the page', () => {
	it.each(['page', 'files'] as const)(
		'goes without being looked through, as %s',
		async (as) => {
			const files: Record<string, string> = {
				'slow.md': '![](face.png)',
				'face.png': 'PNG'
			};
			const exports: ToolbarExports = {
				...NO_CODE,
				folder: () =>
					Promise.resolve({
						files: Object.keys(files),
						read: (path) =>
							Promise.resolve(
								files[path] === undefined
									? undefined
									: new TextEncoder().encode(files[path])
							)
					})
			};
			const readable = vi
				.spyOn(markdownCheck, 'readable')
				.mockResolvedValue(false);
			const saved: Blob[] = [];
			const unsave = useSaver((_, data) => {
				saved.push(data);
				return Promise.resolve('saved');
			});
			try {
				const d = shownToExport(
					{
						name: 'report.md',
						text: '[S](slow.md)\n',
						css: '',
						auiOptions: {},
						files: { auiText: '' }
					},
					exports
				);
				await exportDocument(as, d, exports, TAKES_ALL);
			} finally {
				unsave();
				readable.mockRestore();
			}
			const text = await new Response(saved[0]).text();
			expect(text).toContain('slow.md');
			// Its own text names the picture, where the zip stores it as it is.
			expect(text.replaceAll('![](face.png)', '')).not.toContain('face.png');
		}
	);
});

describe('the plain copy of a part the select option finds', () => {
	/** Exports two orders with `select`, and gives the page's plain copy. */
	const copy = async (select: string) => {
		const saved = await exported({
			name: 'orders.json',
			text: '[{"city":"Oslo"},{"city":"Rome"}]',
			auiOptions: { $: { select } }
		});
		const page = saved.find((s) => s.as === 'page')!;
		return plainCopyIn(await page.data.text());
	};

	it('says that only a part is there', async () => {
		expect(await copy("$[?@.city=='Oslo']")).toContain(t('plain.selected'));
	});

	it('says that nothing matches, not a value the document lacks', async () => {
		const none = await copy("$[?@.city=='Kyiv']");
		expect(none).toContain('Nothing in the document matches');
		expect(none).not.toContain('null');
	});
});

describe('a select option that filters on a masked field', () => {
	it('picks nothing for the page by the field’s real value', async () => {
		const saved = await exported({
			name: 'people.json',
			text: '[{"name":"Annabel","email":"ann@example.com"}]',
			auiOptions: {
				$: { select: "$[?@.email=='ann@example.com']" },
				email: { mask: 'redact' }
			}
		});
		const page = saved.find((s) => s.as === 'page')!;
		expect(page.texts.join()).not.toContain('Annabel');
	});
});

describe('what an exported page says of its schema', () => {
	const schema =
		'{"items":{"properties":{"n":{"type":"integer","maximum":5},"s":{"enum":["a"]}}}}';
	const copy = async (doc: Partial<NonNullable<DocShown['doc']>>) => {
		const [page] = await exported({ name: 'rows.json', schema, ...doc });
		return plainCopyIn(await page.data.text());
	};
	const breaks = (n: number) =>
		t('structure.breaks', { count: n, n: String(n) });

	it('counts the values of the text exported that break it, one that breaks two rules once', async () => {
		expect(await copy({ text: '[{"n":7.5},{"n":1,"s":"b"}]' })).toContain(
			breaks(2)
		);
		const clean = await copy({ text: '[{"n":1}]' });
		expect(clean).not.toContain(t('plain.schema'));
		expect(clean).not.toMatch(/breaks? the schema/);
	});

	it('gives the reason in place of a number where it can’t be used', async () => {
		const html = await copy({ text: '[{"n":7}]', schema: '{ nope' });
		expect(html).toContain('Not checked against the schema: ');
	});

	it('gives no number where a mask hides a value', async () => {
		const masked = { auiOptions: { s: { mask: 'redact' as const } } };
		const text = '[{"n":7,"s":"b"}]';
		const html = await copy({ text, ...masked });
		expect(html).toContain('JSON Schema');
		expect(html).not.toMatch(/breaks? the schema/);
	});
});

describe('a CSV with masks', () => {
	const zipped = (text: string) =>
		zippedFrom1250(text, {
			name: 'people.csv',
			auiOptions: { email: { mask: 'redact' } }
		});

	it('stays in its encoding in the zip', async () => {
		const { file, notes } = await zipped(
			'city;email\r\nPlzeň;ann@example.com\r\nBrno;bob@example.com\r\n'
		);
		expect(new TextDecoder('windows-1250').decode(file)).toBe(
			'city;email\r\nPlzeň;••••••••\r\nBrno;••••••••\r\n'
		);
		expect(notes).toBe('');
	});

	it('goes as JSON where its quotes are out of place, and the export says so', async () => {
		const { file, notes } = await zipped(
			'name,email\n"Ann" x,ann@example.com\nBob,bob@example.com\nCid,cid@example.com\n'
		);
		expect(JSON.parse(new TextDecoder().decode(file))).toHaveLength(3);
		expect(notes).toBe(t('app.exportZipAsJson'));
	});
});
