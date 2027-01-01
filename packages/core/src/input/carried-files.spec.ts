import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '../infer/aui';
import { parseMarkdown } from '../infer/markdown';
import { HiddenValues } from './hidden-values';
import { OverReadLimit } from './unreadable';
import { carriedFiles, filesNamedIn, relativePath } from './carried-files';

const named = (text: string, files: string[], dir = '') => [
	...filesNamedIn(text, dir, files)
];

describe('filesNamedIn', () => {
	it('finds a name with spaces on its own line, as a music block lists it', () => {
		const files = ['04. Pyramid of Health.flac', 'cover.jpg', 'shader.frag'];
		expect(
			named('```music\n04. Pyramid of Health.flac\nshader.frag\n```', files)
		).toEqual(['04. Pyramid of Health.flac', 'shader.frag']);
	});

	it('finds a link, an embed, an image, `./` and a percent-escaped name', () => {
		const files = ['a.csv', 'img/b.png', 'my song.mp3', 'c.json'];
		const text =
			'[A](a.csv "embed")\n![b](./img/b.png)\n[s](my%20song.mp3) and "c.json".';
		expect(named(text, files).sort()).toEqual(
			['a.csv', 'c.json', 'img/b.png', 'my song.mp3'].sort()
		);
	});

	it('finds a name however it is escaped where it is written', () => {
		const files = ['Report (1).json', '[draft].csv', 'café.png', 'img/b.png'];
		for (const [written, file] of [
			['[r](Report%20%281%29.json)', 'Report (1).json'],
			['[r](Report%20\\(1\\).json)', 'Report (1).json'],
			['[d](%5bdraft%5d.csv)', '[draft].csv'],
			['![](caf%c3%a9.png)', 'café.png'],
			['{ "src": "caf\\u00e9.png" }', 'café.png'],
			['{ "src": "img\\/b.png" }', 'img/b.png']
		])
			expect(named(written, files), written).toEqual([file]);
	});

	it('takes an escaped space for a part of the name, not its start', () => {
		const files = ['a.csv', 'My a.csv'];
		expect(named('[a](My%20a.csv)', files)).toEqual(['My a.csv']);
	});

	it('skips a name inside a longer one', () => {
		const files = ['a.md', 'sub/a.md', 'x.csv'];
		expect(named('see data.md, sub/a.md and x.csv.bak', files)).toEqual([
			'sub/a.md'
		]);
	});

	it('reads names from a file in a subfolder, `..` and `/` included', () => {
		const files = ['top.csv', 'docs/pic.png', 'docs/notes.md'];
		expect(named('![](pic.png) [t](../top.csv)', files, 'docs').sort()).toEqual(
			['docs/pic.png', 'top.csv']
		);
		expect(named('[t](/top.csv)', files, 'docs')).toEqual(['top.csv']);
	});

	it('finds a name ending a sentence', () => {
		expect(named('Plays song.wav.', ['song.wav'])).toEqual(['song.wav']);
	});
});

describe('relativePath', () => {
	it('climbs out of the folder with ..', () => {
		expect(relativePath('', 'a/b.csv')).toBe('a/b.csv');
		expect(relativePath('a', 'a/b.csv')).toBe('b.csv');
		expect(relativePath('a/x', 'b.csv')).toBe('../../b.csv');
		expect(relativePath('a/x', 'a/y/b.csv')).toBe('../y/b.csv');
	});
});

describe('carriedFiles', () => {
	const enc = new TextEncoder();
	const folder: Record<string, Uint8Array> = {
		'report.md': enc.encode(
			'[T](timings.csv "embed")\n[N](sub/notes.md "embed")'
		),
		'timings.csv': enc.encode('a,b\n1,2'),
		'timings.aui.json': enc.encode('{}'),
		'timings.schema.json': enc.encode('{}'),
		'timings.css': enc.encode('.au-th {}'),
		'sub/notes.md': enc.encode('![](pic.png)'),
		'sub/pic.png': new Uint8Array([137, 80, 78, 71, 0, 0]),
		'unrelated.csv': enc.encode('x')
	};
	const read = (p: string) => Promise.resolve(folder[p]);
	const doc = () => ({
		value: undefined,
		auiOptions: {},
		hidden: new HiddenValues()
	});

	it('carries what the document names, the aui file, schema and CSS beside each, and what they name', async () => {
		const { files: carried, ...said } = await carriedFiles(
			['[T](timings.csv "embed")\n[N](sub/notes.md "embed")'],
			Object.keys(folder),
			read,
			doc()
		);
		expect(said).toEqual({ left: [], unused: [] });
		expect([...carried.keys()].sort()).toEqual(
			[
				'sub/notes.md',
				'sub/pic.png',
				'timings.aui.json',
				'timings.schema.json',
				'timings.css',
				'timings.csv'
			].sort()
		);
		expect(carried.get('sub/pic.png')?.text).toBe(false);
		expect(carried.get('timings.csv')?.text).toBe(true);
	});

	describe('by what the document shows or links to', () => {
		const carriedOf = (
			files: Record<string, string>,
			value: unknown,
			more: Partial<Parameters<typeof carriedFiles>[3]> = {}
		) =>
			carriedFiles(
				[],
				Object.keys(files),
				(p) =>
					Promise.resolve(
						files[p] === undefined ? undefined : enc.encode(files[p])
					),
				{ ...doc(), value, ...more }
			);
		const carry = async (...of: Parameters<typeof carriedOf>) =>
			[...(await carriedOf(...of)).files.keys()].sort();
		const secret = { 'salaries.json': '[1]' };

		it('leaves a file a sentence names', async () => {
			expect(
				await carry(
					secret,
					parseMarkdown('I left salaries.json out of this report.')
				)
			).toEqual([]);
			expect(
				await carry(secret, { note: 'I left salaries.json out.' })
			).toEqual([]);
		});

		it('carries nothing for code, a log or a plain text that goes', async () => {
			const names = 'import x from "./salaries.json"; "salaries.json"';
			const files = {
				...secret,
				'a.ts': names,
				'a.log': '{"file":"salaries.json"}\n',
				'a.txt': 'salaries.json'
			};
			expect(
				await carry(files, parseMarkdown('[C](a.ts) [L](a.log) [T](a.txt)'))
			).toEqual(['a.log', 'a.ts', 'a.txt']);
		});

		describe('a linked file', () => {
			const files = {
				'one.md':
					'![P](p.png) [2](sub/two.md), not salaries.json\n\n[D](d.csv "embed")',
				'one.aui.json': '{}',
				'p.png': 'x',
				'd.csv': 'see\nsub/two.md\n',
				'd.css': '',
				'sub/two.md': '![Q](q.png) [3](three.md)',
				'sub/q.png': 'x',
				'sub/three.md': '# Three',
				...secret
			};
			const own = ['d.css', 'd.csv', 'one.aui.json', 'one.md', 'p.png'];

			it('brings what it shows, not what it links to', async () => {
				const got = await carriedOf(files, parseMarkdown('[1](one.md)'));
				expect([...got.files.keys()].sort()).toEqual(own);
				expect(got.linked).toEqual(['one.md']);
			});

			it('brings those it links to that the caller names, and no other goes then', async () => {
				const value = parseMarkdown('[1](one.md) [S](salaries.json)');
				expect(
					await carry(files, value, {
						linked: new Set(['one.md', 'sub/two.md'])
					})
				).toEqual([...own, 'sub/q.png', 'sub/two.md']);
				expect(await carry(files, value, { linked: new Set() })).toEqual([]);
			});

			it('of a file the page shows in its place goes as the document’s own', async () => {
				const value = parseMarkdown('[1](one.md "embed")');
				expect(await carry(files, value)).toEqual([
					...own,
					'sub/q.png',
					'sub/two.md'
				]);
			});

			it('goes once by two ways, with the links of the one it is shown by', async () => {
				for (const text of [
					'[1](one.md)\n\n[1](one.md "embed")',
					'[1](one.md "embed")\n\n[1](one.md)'
				]) {
					const got = await carriedOf(files, parseMarkdown(text));
					expect([...got.files.keys()], text).toContain('sub/two.md');
					expect(got.linked, text).toEqual(['sub/two.md']);
				}
			});

			it('that can’t be read a step too far doesn’t stop the export', async () => {
				const { files: carried } = await carriedFiles(
					[],
					Object.keys(files),
					(p) =>
						p === 'sub/two.md'
							? Promise.reject(new Error('locked'))
							: Promise.resolve(
									enc.encode((files as Record<string, string>)[p])
								),
					{ ...doc(), value: parseMarkdown('[1](one.md)') }
				);
				expect(carried.has('one.md')).toBe(true);
			});
		});

		it('follows a $ref in data to any depth: it is a part of it', async () => {
			const files = {
				'a.json': '{"$ref":"b.json#/x","see":"c.json"}',
				'b.json': '{"x":{"$ref":"d/e.json"}}',
				'd/e.json': '{"see":"../c.json"}',
				'c.json': '{}'
			};
			expect(await carry(files, parseMarkdown('[A](a.json)'))).toEqual([
				'a.json',
				'b.json',
				'd/e.json'
			]);
		});

		it('is masked by a file that only links to it, a link not followed', async () => {
			const files = {
				'one.md': '[P](people.csv)',
				'one.aui.json': '{ "email": { "mask": "redact" } }',
				'people.csv': 'name,email\nAnn,ann@example.com\n'
			};
			for (const text of [
				'[1](one.md) [P](people.csv)',
				'[P](people.csv) [1](one.md)',
				'[1](one.md)\n\n[P](people.csv "embed")'
			]) {
				const got = await carriedOf(files, parseMarkdown(text));
				const people = new TextDecoder().decode(
					got.files.get('people.csv')?.bytes
				);
				expect(people, text).toContain('Ann');
				expect(people, text).not.toContain('ann@');
			}
			expect(
				await carry(files, parseMarkdown('[1](one.md)'), {
					linked: new Set(['one.md'])
				})
			).toEqual(['one.aui.json', 'one.md']);
		});

		describe('a value its masks hide', () => {
			const people = 'name,email\nAnn,ann@example.com\n';
			const masks = { email: { mask: 'redact' as const } };

			it('is known of a file a step too far, which stays behind', async () => {
				const files = {
					'one.md': '[2](two.md)',
					'two.md': '[P](people.csv)',
					'people.csv': people
				};
				const hidden = new HiddenValues();
				const got = await carriedOf(files, parseMarkdown('[1](one.md)'), {
					auiOptions: masks,
					hidden
				});
				expect([...got.files.keys()]).toEqual(['one.md']);
				expect(got.left).toEqual([]);
				expect(
					JSON.stringify(
						hidden.inOptions({ $: { notes: { 'ann@example.com': 'Left' } } })
					)
				).not.toContain('ann@');
			});
		});

		describe('a markdown file that isn’t to be read here', () => {
			const files = {
				'slow.md': '![P](p.png) ann@example.com',
				'slow.css': '',
				'p.png': 'x'
			};
			const value = parseMarkdown('[S](slow.md)');
			const readable = (_: string, path: string) =>
				Promise.resolve(path !== 'slow.md');

			it('goes with what lies beside it, not looked through', async () => {
				const got = await carriedOf(files, value, { readable });
				expect([...got.files.keys()].sort()).toEqual(['slow.css', 'slow.md']);
				expect(got.left).toEqual([]);
			});

			it.each<[string, Record<string, string>, AuiOptions]>([
				['its own', { 'slow.aui.json': '{"a":{"mask":"redact"}}' }, {}],
				['its folder’s', { 'aui.json': '{"a":{"mask":"redact"}}' }, {}],
				['the document’s', {}, { a: { mask: 'redact' } }]
			])('stays out where a mask is %s', async (_, more, auiOptions) => {
				const got = await carriedOf({ ...files, ...more }, value, {
					readable,
					auiOptions
				});
				expect([...got.files.keys()]).toEqual([]);
				expect(got.left).toEqual([{ path: 'slow.md', why: 'unreadable' }]);
			});

			it('isn’t read for its folder’s aui.json either', async () => {
				const got = await carriedOf(
					{ ...files, 'aui.json': '{"$":{"view":"table"}}' },
					value,
					{ readable }
				);
				expect(got.data?.get('slow.md')).toMatchObject({ value: undefined });
				expect([...got.files.keys()]).toContain('aui.json');
			});
		});

		it('takes a linked file without an extension, which the folder’s list lacks', async () => {
			const asked: string[] = [];
			const files: Record<string, string> = {
				LICENSE: 'MIT',
				'.env': 'KEY=1',
				'.git/config': 'x',
				'node_modules/x/LICENSE': 'x'
			};
			const got = await carriedFiles(
				[],
				[],
				(p) => {
					asked.push(p);
					return Promise.resolve(
						files[p] === undefined ? undefined : enc.encode(files[p])
					);
				},
				{
					...doc(),
					value: parseMarkdown(
						'[L](LICENSE) [d](docs/) [e](.env) [g](.git/config) [m](node_modules/x/LICENSE) [w](https://x.example/LICENSE)'
					)
				}
			);
			expect([...got.files.keys()]).toEqual(['LICENSE']);
			expect(got.linked).toEqual(['LICENSE']);
			expect(asked.filter((p) => !p.includes('aui'))).toEqual([
				'LICENSE',
				'docs'
			]);
		});

		it('takes what the document’s link option leads to from a file it embeds', async () => {
			const files = {
				'rows.csv': 'id,source\n1,a.json\n',
				'a.json': '{}'
			};
			const at = (auiOptions: AuiOptions, text: string) =>
				carry(files, parseMarkdown(text), { auiOptions });
			const own = { source: { link: 'source' } };
			expect(await at(own, '[R](rows.csv "embed")')).toEqual([
				'a.json',
				'rows.csv'
			]);
			expect(
				await at(
					{ '$.blocks.rows[].source': { link: 'source' } },
					'[R](rows.csv "embed")'
				)
			).toEqual(['a.json', 'rows.csv']);
			// Opened by itself, it shows by its own options.
			expect(await at(own, '[R](rows.csv)')).toEqual(['rows.csv']);
		});

		it('is not masked by a document that stays behind', async () => {
			const files = {
				'one.md': '[2](two.md)',
				'two.md': '[P](people.csv "embed")',
				'two.aui.json': '{ "email": { "mask": "redact" } }',
				'people.csv': 'name,email\nAnn,ann@example.com\n'
			};
			const value = parseMarkdown('[1](one.md) [P](people.csv)');
			// Read, as a mask of the document reaches it, or not read at all.
			for (const auiOptions of [
				{},
				{ name: { mask: 'redact' } }
			] as AuiOptions[]) {
				const got = await carriedOf(files, value, { auiOptions });
				expect([...got.files.keys()]).not.toContain('two.md');
				expect(
					new TextDecoder().decode(got.files.get('people.csv')?.bytes)
				).toContain('ann@');
			}
		});

		it('masks an embedded file by its block’s mask however its path is written', async () => {
			const files = { 'd/p.csv': 'name,email\nAnn,ann@example.com\n' };
			for (const path of ['d/p.csv', './d/p.csv', 'd//p.csv', 'd/./p.csv']) {
				const { files: carried } = await carriedFiles(
					[],
					Object.keys(files),
					(p) =>
						Promise.resolve(p === 'd/p.csv' ? enc.encode(files[p]) : undefined),
					{
						...doc(),
						value: parseMarkdown(`[P](${path} "embed")`),
						auiOptions: { '$.blocks.p[].email': { mask: 'redact' } }
					}
				);
				const text = new TextDecoder().decode(carried.get('d/p.csv')?.bytes);
				expect(text, path).toContain('Ann');
				expect(text, path).not.toContain('ann@');
			}
		});

		it('leaves a file the aui file or the schema of a linked one only mentions', async () => {
			const files = {
				'a.json': '[{"n":1}]',
				'a.aui.json':
					'{ "n": { "label": "Not salaries.json", "link": "\'guide.md#n\' + n" } }',
				'a.schema.json':
					'{ "description": "salaries.json", "items": { "$ref": "defs/n.json" } }',
				'defs/n.json': '{ "title": "See salaries.json" }',
				'guide.md': '# Guide',
				...secret
			};
			const own = ['a.aui.json', 'a.json', 'a.schema.json', 'defs/n.json'];
			expect(await carry(files, parseMarkdown('[A](a.json)'))).toEqual(own);
			// Its links are the page's where the page shows it.
			expect(await carry(files, parseMarkdown('[A](a.json "embed")'))).toEqual([
				...own,
				'guide.md'
			]);
		});

		it('leaves one that only a masked value names, in a file that goes too', async () => {
			const files = {
				'list.json': '[{"id":1,"doc":"salaries.json"}]',
				'list.aui.json': '{ "doc": { "mask": "redact" } }',
				...secret
			};
			expect(await carry(files, parseMarkdown('[L](list.json)'))).toEqual([
				'list.aui.json',
				'list.json'
			]);
		});
	});

	it('carries the schema a folder’s aui.json names for a file, with that aui.json', async () => {
		const carriedOf = async (more: Record<string, string> = {}) => {
			const files: Record<string, string> = {
				'may.csv': 'id\n1',
				'aui.json':
					'{ "$": { "files": [{ "$": { "match": "may.csv", "schema": "s/o.json" } }] } }',
				's/o.json': '{ "$ref": "money.json" }',
				's/money.json': '{}',
				...more
			};
			const { files: carried } = await carriedFiles(
				['[M](may.csv "embed")'],
				Object.keys(files),
				(p) =>
					Promise.resolve(
						files[p] === undefined ? undefined : enc.encode(files[p])
					),
				doc()
			);
			return [...carried.keys()].sort();
		};
		expect(await carriedOf()).toEqual([
			'aui.json',
			'may.csv',
			's/money.json',
			's/o.json'
		]);
		expect(await carriedOf({ 'may.schema.json': '{}' })).toEqual([
			'may.csv',
			'may.schema.json'
		]);
	});

	it('carries of a folder’s aui.json only what applies to the files that go', async () => {
		/** Gives the `aui.json` that goes with `d/t.csv`, which the document links to. */
		const carriedAui = async (
			aui: string,
			more: Record<string, string> = {}
		) => {
			const files: Record<string, string> = {
				'd/t.csv': 'id,ms\n1,2',
				'd/aui.json': aui,
				'd/staff.csv': 'client\nAnn',
				...more
			};
			const { files: carried } = await carriedFiles(
				['See [T](d/t.csv).'],
				Object.keys(files),
				(p) => Promise.resolve(enc.encode(files[p])),
				doc()
			);
			expect(carried.has('d/t.csv')).toBe(true);
			expect(carried.has('d/staff.csv')).toBe(false);
			const at = carried.get('d/aui.json');
			return at && new TextDecoder().decode(at.bytes);
		};
		const text = await carriedAui(`{
			// Zelda Secretname leaves in May
			"$": { "files": [
				{ "$": { "match": ["t.csv", "staff.csv"], "header": true }, "client": { "label": "Client NDA" } },
				{ "$": { "match": "st*.csv" }, "id": { "label": "Staff no." } },
				{ "$": { "match": "*.csv", "schema": "gone.json" }, "$[].id": { "label": "No." } }
			], "view": "table" },
			"client": { "values": { "1": "Acme Corp" } },
			"$.staff[].id": { "label": "Badge" },
			"ms": { "sourceUnit": "ms" }
		}`);
		expect(JSON.parse(text!)).toEqual({
			$: {
				view: 'table',
				files: [
					{ $: { match: 't.csv', header: true } },
					{ $: { match: 't.csv' }, '$[].id': { label: 'No.' } }
				]
			},
			ms: { sourceUnit: 'ms' }
		});
		expect(text).not.toMatch(/Zelda|Acme|NDA|staff|gone/i);
		// Nothing left: no file.
		const other = '{ "client": { "label": "Client" } }';
		expect(await carriedAui(other)).toBeUndefined();
		// What hides stays, with the field's name and nothing else, but not from an entry for other files alone.
		const hides =
			'{ "$": { "files": [{ "$": { "match": "staff.csv" }, "pay": { "hidden": true } }] }, "client": { "label": "NDA", "hidden": true, "mask": "redact" } }';
		expect(JSON.parse((await carriedAui(hides))!)).toEqual({
			client: { hidden: true, mask: 'redact' }
		});
		// What the names of a masked list were is not told either.
		const masked = '{ "id": { "mask": "redact" }, "ms": { "label": "Took" } }';
		expect(JSON.parse((await carriedAui(masked))!)).toEqual({
			id: { mask: 'redact' },
			ms: { label: 'Took' }
		});
	});

	it('carries what a folder’s aui.json says of a file embedded further down', async () => {
		const files: Record<string, string> = {
			'd/t.md': '[X](sub/x.csv "embed")',
			'd/sub/x.csv': 'email,ms\nann@example.com,1',
			'd/aui.json':
				'{ "email": { "mask": "redact" }, "ms": { "label": "Took" }, "client": { "label": "Client" } }'
		};
		const { files: carried } = await carriedFiles(
			['See [T](d/t.md).'],
			Object.keys(files),
			(p) => Promise.resolve(enc.encode(files[p])),
			doc()
		);
		const text = new TextDecoder().decode(carried.get('d/aui.json')?.bytes);
		expect(JSON.parse(text || '{}')).toEqual({
			email: { mask: 'redact' },
			ms: { label: 'Took' }
		});
	});

	describe('a file that is there and can’t be read', () => {
		/** Carries what `text` names, where reading each of `unread` fails as `why` says. */
		const carry = (
			text: string,
			unread: string[],
			why: () => Promise<Uint8Array | undefined> = () =>
				Promise.reject(new Error('locked')),
			holds?: string[]
		) =>
			carriedFiles(
				[text],
				Object.keys(folder),
				(p) => (unread.includes(p) ? why() : read(p)),
				{ ...doc(), holds }
			);
		const named = '[T](timings.csv "embed") [N](sub/notes.md "embed")';

		it('stops the export, naming all of them at once', async () => {
			await expect(
				carry(named, ['timings.aui.json', 'sub/pic.png', 'timings.css'])
			).rejects.toThrow(
				/^Nothing was exported: couldn't read timings\.aui\.json, timings\.css, and sub\/pic\.png\. Try again once they can be read\.$/
			);
		});

		it('names a few of many', async () => {
			await expect(
				carry(named, [
					'timings.aui.json',
					'timings.css',
					'timings.schema.json',
					'sub/pic.png',
					'timings.csv'
				])
			).rejects.toThrow('and 2 more');
		});

		it('counts one the folder lists and gives no bytes of', async () => {
			await expect(
				carry(named, ['timings.csv'], () => Promise.resolve(undefined))
			).rejects.toThrow("couldn't read timings.csv. Try again once it can");
		});

		it('says the limit a file is over', async () => {
			await expect(
				carry(named, ['timings.csv'], () =>
					Promise.reject(new OverReadLimit('too large', '32 MiB'))
				)
			).rejects.toThrow("Files over 32 MiB can't be read here.");
		});

		it('takes one that isn’t there for a dead link', async () => {
			const got = await carry('[G](gone.csv "embed")', ['gone.csv']);
			expect([...got.files.keys()]).toEqual([]);
			expect(got.left).toEqual([]);
		});

		it('reads what lies beside a file the document holds, without carrying it', async () => {
			const got = await carry('', [], undefined, ['timings.csv']);
			expect([...got.files.keys()]).toEqual([]);
			await expect(
				carry('', ['timings.css'], undefined, ['timings.csv'])
			).rejects.toThrow('timings.css');
		});
	});

	describe('with a mask', () => {
		const carry = async (files: Record<string, string>, texts: string[]) => {
			const { files: carried, ...said } = await carriedFiles(
				texts,
				Object.keys(files),
				(p) =>
					Promise.resolve(
						files[p] === undefined ? undefined : enc.encode(files[p])
					),
				doc()
			);
			return {
				...said,
				files: Object.fromEntries(
					[...carried].map(([p, f]) => [p, new TextDecoder().decode(f.bytes)])
				)
			};
		};
		const people = 'name,email\nAnn,ann@example.com\n';

		it('gives a file as it is where its masks hide nothing in it', async () => {
			const files = {
				'a.csv': '"name" , "x"\n"Ann" , 1\n',
				'a.aui.json': '{ "email" : { "mask": "email" } }'
			};
			expect((await carry(files, ['a.csv'])).files).toEqual(files);
		});

		it('leaves out one whose aui file isn’t JSON, with what only it names', async () => {
			const got = await carry(
				{ 'a.csv': people, 'a.aui.json': '{ "email": ' },
				['a.csv']
			);
			expect(got).toEqual({
				files: {},
				left: [{ path: 'a.csv', why: 'settings' }],
				unused: []
			});
		});

		it('names a mask of a file’s own aui file that hides nothing in it', async () => {
			const got = await carry(
				{ 'a.csv': people, 'a.aui.json': '{ "emial": { "mask": "email" } }' },
				['a.csv']
			);
			expect(got.unused).toEqual([
				{ name: 'emial', suggestion: 'email', file: 'a.aui.json', of: 'a.csv' }
			]);
		});

		it('masks a file by the masks of every file that names it, whichever comes first', async () => {
			const got = await carry(
				{
					'one.md': '[P](people.csv)',
					'two.md': '[P](people.csv)',
					'two.aui.json': '{ "email": { "mask": "redact" } }',
					'people.csv': people
				},
				['one.md two.md']
			);
			expect(got.files['people.csv']).not.toContain('ann@');
		});
	});
});
