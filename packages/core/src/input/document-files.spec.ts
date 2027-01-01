// Which files a document shows and which it links to: what an export carries.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuiOptions } from '../infer/aui';
import { parseMarkdown } from '../infer/markdown';
import { install, uninstall } from '../plugins';
import { documentFiles, documentLinks, FolderFiles } from './document-files';

const LISTED = [
	'a.csv',
	'b.json',
	'c.ts',
	'my plan.md',
	'img/p.png',
	'img/q.png',
	'docs/d.csv',
	'100%.png',
	'LICENSE'
];
const filesOf = (value: unknown, dir = '', auiOptions: AuiOptions = {}) =>
	documentFiles(value, dir, new FolderFiles(LISTED), { auiOptions });
const inText = (text: string, dir = '') => filesOf(parseMarkdown(text), dir);
const paths = (found: { path: string }[]) => found.map((f) => f.path);

describe('the files a markdown document shows or links to', () => {
	it.each([
		['a link', '[A](a.csv)', 'a.csv', false],
		['a link to a heading', '[P](./my%20plan.md#costs)', 'my plan.md', false],
		['a link by its reference', '[A][x]\n\n[x]: a.csv', 'a.csv', false],
		['a note’s link', 'See [[my plan|it]].', 'my plan.md', false],
		['an image', '![P](img/p.png)', 'img/p.png', true],
		['a note’s image', '![[img/p.png|300]]', 'img/p.png', true],
		['an embed', '[A](a.csv "embed")', 'a.csv', true],
		['an image in HTML', '<img src="img/p.png">', 'img/p.png', true],
		[
			'a video’s poster',
			'<video poster="img/p.png"></video>',
			'img/p.png',
			true
		],
		['a link in HTML', "<a href='a.csv'>A</a>", 'a.csv', false],
		['a link in a table', '| x |\n| - |\n| [A](a.csv) |', 'a.csv', false],
		['a path in a table', '| x |\n| - |\n| img/p.png |', 'img/p.png', true],
		[
			'a link in a heading of a table',
			'| [A](a.csv) |\n| - |\n| 1 |',
			'a.csv',
			false
		],
		[
			'a path in its front matter',
			'---\ncover: img/p.png\n---\n',
			'img/p.png',
			true
		],
		[
			'a path in its data',
			'```json\n{ "image": "img/p.png" }\n```',
			'img/p.png',
			true
		]
	])('%s: %s', (_, text, path, shown) => {
		expect(inText(text)).toEqual([
			{ path, shown, written: expect.any(String) as string }
		]);
	});

	it('takes every image of a srcset', () => {
		expect(
			paths(
				inText(
					'<picture><source srcset="img/p.png 1x, img/q.png 2x"></picture>'
				)
			)
		).toEqual(['img/p.png', 'img/q.png']);
	});

	it.each([
		['a sentence', 'I left a.csv out of this report.'],
		['code in a line', 'Run `open a.csv`, or `a.csv`.'],
		['a block of code', '```sh\ncat a.csv\n```'],
		['a link in code', '```md\n[A](a.csv)\n```\n\n`[A](a.csv)`'],
		['a comment', '<!-- <img src="img/p.png"> [A](a.csv) -->'],
		['a reference nothing uses', '[x]: a.csv'],
		['code in a table', '| x |\n| - |\n| `a.csv` |'],
		['a link on the web', '[A](https://x.example/a.csv)'],
		['a path out of the folder', '[A](../a.csv)']
	])('finds none in %s', (_, text) => {
		expect(inText(text)).toEqual([]);
	});

	it('finds a file without an extension by a link, not by a word in data', () => {
		expect(paths(inText('[L](LICENSE) and [L](./LICENSE#mit)'))).toEqual([
			'LICENSE'
		]);
		expect(inText('| x |\n| - |\n| LICENSE |')).toEqual([]);
		expect(filesOf({ file: 'LICENSE' })).toEqual([]);
	});

	it('reads paths from its own folder, or from the root', () => {
		expect(paths(inText('[D](d.csv) [A](../a.csv)', 'docs'))).toEqual([
			'docs/d.csv',
			'a.csv'
		]);
		expect(paths(inText('[A](/a.csv)', 'docs'))).toEqual(['a.csv']);
	});

	it('keeps the path as written, and one both shown and linked as shown', () => {
		expect(inText('[P](./img/p.png)\n\n![P](img/p.png)')).toEqual([
			{ path: 'img/p.png', written: 'img/p.png', shown: true }
		]);
		expect(inText('[P](./my%20plan.md#costs)')[0].written).toBe(
			'./my%20plan.md#costs'
		);
	});

	describe('with a plugin that draws a block from files', () => {
		beforeAll(() =>
			install({
				name: 'songs',
				fenceFiles: { songs: (code) => code.trim().split('\n') }
			})
		);
		afterAll(() => uninstall('songs'));
		it('takes those it names', () => {
			expect(inText('```songs\n100%.png\n```\n\n```sh\na.csv\n```')).toEqual([
				{ path: '100%.png', written: '100%.png', shown: true }
			]);
		});
	});
});

describe('the files data shows or links to', () => {
	it('are the values the page draws the file of, and its $refs', () => {
		expect(
			filesOf({
				image: 'img/p.png',
				rows: [{ source: ' ./a.csv' }, { $ref: 'b.json#/Money' }],
				literal: '100%.png'
			})
		).toEqual([
			{ path: 'img/p.png', written: 'img/p.png', shown: true },
			{
				path: 'b.json',
				written: 'b.json#/Money',
				shown: false,
				part: true
			},
			{ path: '100%.png', written: '100%.png', shown: true }
		]);
	});

	it('are not names in a longer text, nor keys', () => {
		expect(
			filesOf({
				note: 'I left a.csv out',
				command: 'cat a.csv b.json',
				list: 'a.csv, b.json',
				'a.csv': 1,
				html: '<img src="img/p.png">',
				plain: '[A](a.csv)'
			})
		).toEqual([]);
	});

	it('are the links of a text shown as markdown', () => {
		const note = 'See [A](a.csv), not b.json.';
		expect(
			paths(filesOf({ note }, '', { note: { format: 'markdown' } }))
		).toEqual(['a.csv']);
		expect(paths(filesOf({ bodyMarkdown: note }))).toEqual(['a.csv']);
		expect(
			paths(filesOf({ openapi: '3.1.0', info: { description: note } }))
		).toEqual(['a.csv']);
	});

	it('are the paths in a text of JSON, which the page opens', () => {
		const json = JSON.stringify({
			items: [
				{ photo: 'img/p.png' },
				{ note: 'not a.csv', inner: '["b.json"]' }
			]
		});
		for (const payload of [json, btoa(json)])
			expect(filesOf({ payload }), payload).toEqual([
				{ path: 'img/p.png', written: 'img/p.png', shown: true }
			]);
		expect(paths(inText('| x |\n| - |\n| {"photo":"img/p.png"} |'))).toEqual([
			'img/p.png'
		]);
	});

	it('are looked for once in parts that repeat', () => {
		let value: unknown = { f: 'img/p.png' };
		for (let i = 0; i < 60; i++) value = [value, value];
		expect(paths(filesOf(value))).toEqual(['img/p.png']);
	});

	it('are not a path the page writes as text, which nobody can open there', () => {
		expect(filesOf({ source: 'a.csv', rows: [{ f: 'b.json' }] })).toEqual([]);
		// The link format links addresses on the web alone.
		expect(
			filesOf({ source: 'a.csv' }, '', { source: { format: 'link' } })
		).toEqual([]);
	});

	it('are the pictures the compute option puts together', () => {
		const auiOptions = {
			$: { compute: { pic: "'img/' + id + '.png'", text: "id + '.csv'" } },
			'$.blocks[0].rows': { compute: { pic: "'img/' + id + '.png'" } }
		};
		const rows = [
			{ id: 'p', $ref: 'b.json' },
			{ id: 'a', $ref: 'b.json' }
		];
		expect(paths(filesOf(rows, '', auiOptions)).sort()).toEqual([
			'b.json',
			'img/p.png'
		]);
		expect(
			paths(
				filesOf(
					parseMarkdown('| id | n |\n| - | - |\n| p | 1 |\n| q | 2 |\n'),
					'',
					auiOptions
				)
			)
		).toEqual(['img/p.png', 'img/q.png']);
	});

	describe('where the link option leads', () => {
		const rows = [
			{ id: 'a', source: 'a.csv', n: 1 },
			{ id: 'b', source: null, n: 2 }
		];
		const found = (auiOptions: AuiOptions, value: unknown = rows) =>
			paths(filesOf(value, '', auiOptions));

		it('from a text, a number, and a field inside an item', () => {
			expect(found({ source: { link: 'source' } })).toEqual(['a.csv']);
			expect(found({ '$[].id': { link: "id + '.csv'" } })).toEqual(['a.csv']);
			expect(found({ n: { link: "'a.csv#L' + n" } })).toEqual(['a.csv']);
		});

		it('from a field the compute option adds', () => {
			const compute = { open: "'Open'" };
			expect(found({ $: { compute }, open: { link: 'source' } })).toEqual([
				'a.csv'
			]);
			expect(
				found({
					$: { compute: { file: "id + '.csv'" } },
					id: { link: 'file' }
				})
			).toEqual(['a.csv']);
			// In a wrapper the page takes off.
			expect(
				found(
					{ $: { compute: { file: "id + '.csv'" } }, id: { link: 'file' } },
					{ edges: rows.map((node) => ({ node })) }
				)
			).toEqual(['a.csv']);
			// Without it there is no such field to click.
			expect(found({ open: { link: 'source' } })).toEqual([]);
		});

		it('from each item of a list', () => {
			expect(
				found(
					{ '$.files[]': { link: 'files' } },
					{ files: ['a.csv', 'b.json'] }
				)
			).toEqual(['a.csv', 'b.json']);
		});

		it('from a table and a data block in markdown', () => {
			expect(
				paths(
					filesOf(parseMarkdown('| f |\n| - |\n| a.csv |\n'), '', {
						f: { link: 'f' }
					})
				)
			).toEqual(['a.csv']);
		});

		it('not from a masked one', () => {
			expect(
				found({ source: { link: 'source' } }, [{ source: '•••' }])
			).toEqual([]);
		});
	});
});

describe('what a document shows or links to, there or not', () => {
	const links = (text: string) =>
		documentLinks(parseMarkdown(text)).map((l) =>
			[
				l.path,
				l.shown && 'shown',
				l.web && 'web',
				l.unsure && 'unsure',
				l.times > 1 && l.times
			]
				.filter(Boolean)
				.join(' ')
		);

	it('lists each once, in order, missing ones and folders among them', () => {
		expect(
			links(
				'![M](map.png) [A](./a.csv) [no](no%20such.md#x) [no](no%20such.md#y) [up](../up.csv) [root](/b.json) [dir](docs/) [L](LICENSE)\n\n[A](a.csv "embed")\n'
			)
		).toEqual([
			'map.png shown',
			'a.csv shown 2',
			'no such.md 2',
			'../up.csv',
			'/b.json',
			'docs',
			'LICENSE'
		]);
	});

	it('tells pages on the web apart, and leaves out the document’s own headings and mail', () => {
		expect(
			links('[w](https://x.example/a) [h](#top) [m](mailto:a@x.example)')
		).toEqual(['https://x.example/a web']);
	});

	it('takes links to several headings of one web page for one, and the pages of a site that is one page apart', () => {
		expect(
			links(
				'[a](https://x.example/a#b) [c](https://x.example/a#c) [d](https://x.example/#/d) [e](https://x.example/#/e)'
			)
		).toEqual([
			'https://x.example/a web 2',
			'https://x.example/#/d web',
			'https://x.example/#/e web'
		]);
	});

	it('marks a value that only looks like a path, unless the page draws it', () => {
		expect(links('| x |\n| - |\n| img/p.png |\n| a.csv |\n| x.com |')).toEqual([
			'img/p.png shown',
			'a.csv unsure'
		]);
	});

	it('gives an address that leads there, escapes kept', () => {
		expect(
			documentLinks(parseMarkdown('[p](my%20plan.md?x#h)')).map((l) => l.href)
		).toEqual(['my%20plan.md?x']);
	});
});
