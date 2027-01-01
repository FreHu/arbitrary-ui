import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { EMBED_MAX_BYTES } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parseYaml } from '@arbitrary-ui/core/infer/formats/yaml';
import {
	MarkdownDoc,
	markdownHeadings,
	parseMarkdown
} from '@arbitrary-ui/core/infer/markdown';
import { describe, expect, expectTypeOf, it, onTestFinished, vi } from 'vitest';
import { plainCopyIn } from './masked-testing';
import { exportHtml } from './page-testing';
import {
	CODE_ID,
	COLUMNS_TYPE,
	CSS_ID,
	DOC_ID,
	carriedFile,
	docText,
	exportedValue,
	FILE_PATH,
	FILE_TYPE,
	PACKED_TYPE,
	nonFiniteOf,
	pageTitle,
	withNonFinite,
	type JsonSafe,
	type ExportedDoc,
	type PageSource
} from './page';

const CLOCK = { today: '2026-12-22', now: '2026-12-22T14:00:00.000+01:00' };

const doc = (value: unknown): PageSource => ({
	read: {},
	title: 'orders </title><b>',
	value,
	auiOptions: { $: { title: '</script><script>alert(1)</script>' } },
	format: { locale: 'en', clock: CLOCK },
	theme: '',
	css: '',
	language: 'en'
});

/** Reads one of the page's scripts as a browser would: up to the first `</script`. */
function docScript(html: string, id = DOC_ID) {
	const m = new RegExp(`<script type="([^"]+)" id="${id}">`).exec(html)!;
	const start = m.index + m[0].length;
	const text = html.slice(start, html.indexOf('</script', start));
	return {
		textContent: text,
		getAttribute: (name: string) => (name === 'type' ? m[1] : null)
	};
}
/** Leaves out the plain copy, which nothing can unpack: it is in the page as it is. */
const packedPart = (html: string) => html.replace(plainCopyIn(html), '');
/** Returns the page's document as JSON text, unpacked as the page does. */
const docOf = (html: string) => docText(docScript(html));
const readBack = async (html: string): Promise<unknown> =>
	JSON.parse(await docOf(html));
const readable = { readable: true };
/** Gives what of `d` the page holds as it is: what reading told of the file is only worded in it. */
const inPage = (d: PageSource) => ({ ...d, read: undefined });

describe('exportHtml', () => {
	it('holds no list of what the aui file sets, which its reader could only be told is wrong', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			{ ...doc([{ id: 1 }]), ownKeys: { gone: ['label'] } },
			{ readable: true }
		);
		expect(html).not.toContain('ownKeys');
	});

	it('declares the language its words are in, not the tag that was asked for', async () => {
		const page = (extra: Partial<PageSource>) =>
			exportHtml({ js: '', css: '' }, { ...doc(1), ...extra });
		// Chinese formats, English words: the page says English until a catalog exists.
		expect(await page({ language: 'zh-CN' })).toContain('<html lang="en">');
		expect(
			await page({
				language: 'zh-CN',
				catalogs: { 'zh-CN': { 'common.copy': '复制' } }
			})
		).toContain('<html lang="zh-CN">');
	});

	it('fixes the day its formulas read to the day of the export, in its time zone', async () => {
		vi.useFakeTimers({ now: new Date('2026-12-22T23:30:00Z') });
		onTestFinished(() => void vi.useRealTimers());
		const html = await exportHtml(
			{ js: '', css: '' },
			{ ...doc([]), format: { timeZone: 'Europe/Prague' } },
			readable
		);
		expect(await readBack(html)).toMatchObject({
			format: {
				clock: { today: '2026-12-23', now: '2026-12-23T00:30:00.000+01:00' }
			}
		});
	});

	it('carries the document compressed, and reads it back as it was', async () => {
		const rows = Array.from({ length: 2000 }, (_, i) => ({
			id: i,
			city: i % 3 ? 'Prague' : 'Brno',
			note: '</script> ü 😀'
		}));
		const d = doc(rows);
		const packed = await exportHtml({ js: '', css: '' }, d);
		const plain = await exportHtml({ js: '', css: '' }, d, readable);
		expect(packed).toContain(`type="${PACKED_TYPE}"`);
		expect(packedPart(packed)).not.toContain('Prague');
		expect(await readBack(packed)).toEqual(inPage(d));
		expect(packedPart(packed).length).toBeLessThan(plain.length / 5);
		expect(plain).toContain('Prague');
		expect(await readBack(plain)).toEqual(inPage(d));
	});

	it('packs a table by column, and a document that is smaller without it as it is', async () => {
		const rows = Array.from({ length: 500 }, (_, i) => ({
			id: 9007199254740993n + BigInt(i),
			at: new Date(1.7e12 + i * 86_400_123).toISOString(),
			note: i % 7 ? null : '</script>'
		}));
		const table = await exportHtml({ js: '', css: '' }, doc(rows));
		expect(docScript(table).getAttribute('type')).toBe(COLUMNS_TYPE);
		expect(parseJson(await docOf(table))).toEqual(inPage(doc(rows)));
		// Nested too deeply to pack by column.
		const deep = JSON.parse('['.repeat(700) + ']'.repeat(700)) as unknown;
		const nested = await exportHtml({ js: '', css: '' }, doc(deep));
		expect(docScript(nested).getAttribute('type')).toBe(PACKED_TYPE);
		expect(await readBack(nested)).toEqual(inPage(doc(deep)));
	});

	it('carries no value a mask option covers, anywhere in the page', async () => {
		const secret = 'sk_live_51Hx9ZqA7b';
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				...doc([
					{ name: 'Ann', key: secret },
					{ name: 'Bob', key: `${secret}2` }
				]),
				auiOptions: { key: { mask: 'redact' } }
			}
		);
		expect(await docOf(html)).not.toContain('sk_live');
		expect(await readBack(html)).toMatchObject({
			value: [
				{ name: 'Ann', key: REDACTED },
				{ name: 'Bob', key: REDACTED }
			]
		});
	});

	it('keeps text that would close the script element inside the document', async () => {
		const d = doc([{ note: '</script><!-- </SCRIPT>' }]);
		for (const o of [{}, readable]) {
			const html = await exportHtml(
				{ js: 'const s = "</script>";', css: '' },
				d,
				o
			);
			expect(await readBack(html)).toEqual(inPage(d));
			// What says the file is damaged, the document, the renderer's styles and code, the loader and
			// the file's end, nothing else.
			expect(html.match(/<\/script/gi)).toHaveLength(6);
		}
	});

	it('runs the renderer’s code as an inline script, which a policy of inline scripts only allows', async () => {
		// GitHub's pull request artifacts allow `script-src 'unsafe-inline'`: a `blob:` script, eval and
		// new Function are refused, and the page stays blank.
		const html = await exportHtml({ js: '', css: '' }, doc([]));
		expect(html).not.toMatch(/blob:|createObjectURL|\beval\(|new Function/);
		expect(html).toContain('.textContent=js');
	});

	it('carries the renderer’s code and styles compressed, and reads them back as they were', async () => {
		const js = 'const renderer = "</script> ü";'.repeat(500);
		const css = '.renderer{content:"</style> ü"}'.repeat(500);
		for (const o of [{}, readable]) {
			const html = await exportHtml({ js, css }, doc([]), o);
			expect(html).not.toContain('renderer');
			expect(packedPart(html).length).toBeLessThan(js.length / 5);
			expect(await docText(docScript(html, CODE_ID))).toBe(js);
			expect(await docText(docScript(html, CSS_ID))).toBe(css);
		}
	});

	it('takes its title from the heading option, else the document’s name', () => {
		expect(pageTitle({ $: { heading: ' Q3 returns ' } }, 'orders')).toBe(
			'Q3 returns'
		);
		// A field called "title" in the data, or the title option, isn't the page's title.
		expect(
			pageTitle({ $: { title: 'name' }, title: { label: 'x' } }, 'orders')
		).toBe('orders');
		expect(pageTitle({ $: { heading: '  ' } }, 'orders')).toBe('orders');
	});

	it('carries no fonts when drawn in the reader’s own', async () => {
		const face = (range: string) =>
			`@font-face{font-family:Inter Variable;src:url(data:font/woff2;base64,AAAA);unicode-range:${range}}`;
		const css = `${face('U+0-FF')}${face('U+400-45F')}.a{color:red}`;
		const html = (fonts?: 'app' | 'system') =>
			exportHtml({ js: '', css }, { ...doc([]), fonts });
		const rules = async (h: string) => docText(docScript(h, CSS_ID));
		expect(await html('system')).not.toContain('@font-face');
		expect(await rules(await html('system'))).toBe('.a{color:red}');
		expect(await html()).toContain(face('U+0-FF'));
		expect(await html()).not.toContain(face('U+400-45F'));
		expect(await rules(await html())).toBe('.a{color:red}');
	});

	it('escapes a quote in the language tag, which sits in an attribute', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				...doc(1),
				language: 'x"y',
				catalogs: { 'x"y': { 'common.copy': 'copy' } }
			}
		);
		expect(html).toContain('<html lang="x&quot;y">');
	});

	it('names no page to the sites of web media it loads: audio and video have no referrer setting of their own', async () => {
		const html = await exportHtml({ js: '', css: '' }, doc([]));
		expect(html).toContain('<meta name="referrer" content="no-referrer">');
	});

	it('escapes the title', async () => {
		const html = await exportHtml({ js: '', css: '' }, doc([]));
		expect(html).toContain('<title>orders &lt;/title&gt;&lt;b&gt;</title>');
	});

	it('keeps integers beyond 2^53 exact', async () => {
		const d = doc({ id: 9007199254740993n });
		const html = await exportHtml({ js: '', css: '' }, d);
		expect(parseJson(await docOf(html))).toEqual(inPage(d));
	});

	it("keeps YAML's .inf and .nan, which JSON can't write", async () => {
		const value = parseYaml(
			'max: .inf\nmin: -.inf\nrows:\n  - { ratio: .nan, n: 1 }\n  - { ratio: 0.5, n: 2 }'
		);
		const html = await exportHtml({ js: '', css: '' }, doc(value));
		const { value: read, nonFinite } = (await readBack(html)) as ExportedDoc;
		expect(withNonFinite(read, nonFinite)).toEqual({
			max: Infinity,
			min: -Infinity,
			rows: [
				{ ratio: NaN, n: 1 },
				{ ratio: 0.5, n: 2 }
			]
		});
		expect(withNonFinite(JSON.parse('null'), nonFiniteOf(NaN))).toBeNaN();
	});

	it('reads a markdown file back as markdown, its headings with it', async () => {
		const md = parseMarkdown(
			'# Notes\n\n## One\n\n| a |\n|---|\n| 1 |\n\n## Two\n'
		);
		const html = await exportHtml({ js: '', css: '' }, doc(md));
		const read = exportedValue((await readBack(html)) as ExportedDoc);
		expect(read).toBeInstanceOf(MarkdownDoc);
		expect(markdownHeadings(read as MarkdownDoc)).toEqual(markdownHeadings(md));
		expect(exportedValue(doc({ blocks: [] }))).toEqual({ blocks: [] });
	});

	it('carries only settings that survive JSON', () => {
		expectTypeOf<JsonSafe<Omit<ExportedDoc, 'value'>>>().toEqualTypeOf<true>();
		expectTypeOf<
			JsonSafe<{ a: string; b?: Map<string, string> }>
		>().toEqualTypeOf<false>();
		expectTypeOf<JsonSafe<{ a: { b: Date[] } }>>().toEqualTypeOf<false>();
		expectTypeOf<JsonSafe<{ a: 'x' | (() => void) }>>().toEqualTypeOf<false>();
		// `npm run check` holds the types; this, one document as it comes back.
		const d = doc(null);
		expect(JSON.parse(JSON.stringify(d))).toEqual(d);
	});
});

describe('files an exported page carries', () => {
	const enc = new TextEncoder();
	const folder: Record<string, Uint8Array> = {
		'song.flac': new Uint8Array([102, 76, 97, 67, 0, 255, 1]),
		'shader.frag': enc.encode('void mainImage() {}'),
		'pic.png': new Uint8Array([137, 80, 78, 71]),
		'secret.csv': enc.encode('a\n1'),
		'other.csv': enc.encode('b\n2')
	};
	const fromFolder = {
		files: Object.keys(folder),
		read: (p: string) => Promise.resolve(folder[p])
	};
	const md = (text: string) => parseMarkdown(text);

	/** Lists the files a page carries, by the path each element holds. */
	const pathsIn = (html: string) =>
		[...html.matchAll(new RegExp(`${FILE_PATH}="([^"]+)"`, 'g'))].map(
			(m) => m[1]
		);

	/**
	 * Stands in for the page a browser reads `html` into: each carried file's element, the next one
	 * after it, and whether the page is still being read.
	 */
	function pageOf(html: string, readyState: DocumentReadyState = 'complete') {
		const scripts = [
			...html.matchAll(
				new RegExp(`<script type="([^"]+)" ${FILE_PATH}="([^"]+)">([^<]*)`, 'g')
			)
		].map(([, type, path, text]) => {
			const attributes: Record<string, string> = { type, [FILE_PATH]: path };
			return {
				textContent: text,
				nextElementSibling: null as object | null,
				getAttribute: (n: string) => attributes[n] ?? null
			};
		});
		scripts.forEach((s, i) => (s.nextElementSibling = scripts[i + 1] ?? null));
		const listeners: (() => void)[] = [];
		const page = {
			readyState,
			querySelectorAll: () => scripts,
			addEventListener: (_: string, f: () => void) => listeners.push(f)
		};
		const loaded = () => {
			page.readyState = 'complete';
			listeners.forEach((f) => f());
		};
		return { page: page as unknown as Document, scripts, loaded };
	}

	it('carries the files the shown document links to, and none it only names', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			doc(md('[Song](song.flac), [shader](shader.frag), not secret.csv.')),
			{ folder: fromFolder }
		);
		expect(pathsIn(html).sort()).toEqual(['shader.frag', 'song.flac']);
		expect(html).toContain(`type="${FILE_TYPE}" ${FILE_PATH}="song.flac"`);
		expect(html).toContain(`type="${PACKED_TYPE}" ${FILE_PATH}="shader.frag"`);
	});

	it('lists the links to a file left out, in markdown, by the link option and in an embed', async () => {
		const text = (s: string) => new TextEncoder().encode(s);
		const files: Record<string, Uint8Array> = {
			'out.csv': text('a\n1\n'),
			'd/rows.json': text('[{"f":"../out.csv"},{"f":"b.md"}]'),
			'd/rows.aui.json': text('{"f":{"link":"f"}}'),
			'd/b.md': text('[o](../out.csv)'),
			'e.json': text('[{"f":"./out.csv"}]')
		};
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				...doc(md('[r](d/rows.json) [b](d/b.md)\n\n[E](e.json "embed")\n')),
				auiOptions: { f: { link: 'f' } }
			},
			{
				folder: {
					files: Object.keys(files),
					read: (p) => Promise.resolve(files[p]),
					linked: new Set(['d/rows.json', 'd/b.md'])
				}
			}
		);
		const { unlinked } = JSON.parse(await docOf(html)) as ExportedDoc;
		expect(unlinked).toEqual({
			'': ['out.csv'],
			'd/rows.json': ['../out.csv'],
			'd/b.md': ['../out.csv']
		});
	});

	it('carries no copy of the text itself where the text links to itself', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				...doc(md('[Here](report.md#prices), [Song](song.flac)')),
				fileName: 'report.md'
			},
			{
				folder: {
					files: [...Object.keys(folder), 'report.md'],
					read: (p: string) =>
						Promise.resolve(
							p === 'report.md' ? new TextEncoder().encode('# R') : folder[p]
						)
				}
			}
		);
		expect(pathsIn(html)).toEqual(['song.flac']);
	});

	it('carries no embedded file too large to show in place, and the rest it links to', async () => {
		const big = new Uint8Array(EMBED_MAX_BYTES + 1).fill(97);
		const html = await exportHtml(
			{ js: '', css: '' },
			doc(
				md(
					'[Big](big.csv "embed")\n\n[Other](other.csv "embed")\n\n[Song](song.flac)\n'
				)
			),
			{
				folder: {
					files: [...Object.keys(folder), 'big.csv'],
					read: (p: string) =>
						Promise.resolve(p === 'big.csv' ? big : folder[p])
				}
			}
		);
		expect(pathsIn(html).sort()).toEqual(['other.csv', 'song.flac']);
	});

	it('carries none too large however its path is written', async () => {
		const big = new Uint8Array(EMBED_MAX_BYTES + 1).fill(97);
		const html = await exportHtml(
			{ js: '', css: '' },
			doc(md('[Big](d//big.csv "embed")')),
			{
				folder: {
					files: ['d/big.csv'],
					read: (p) => Promise.resolve(/big\.csv$/.test(p) ? big : undefined)
				}
			}
		);
		expect(pathsIn(html)).toEqual([]);
	});

	it('carries a file an option’s formula names, and none its words mention', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				...doc([{ name: 'a' }]),
				auiOptions: {
					$: {
						heading: 'Costs, without secret.csv',
						compute: {
							picture: "if(name == 'a', 'pic.png', '')",
							file: "'other.csv'"
						}
					},
					name: {
						label: 'Not other.csv',
						description: 'secret.csv',
						link: "'shader.frag#L' + name"
					}
				}
			},
			{ folder: fromFolder }
		);
		expect(pathsIn(html)).toEqual(['shader.frag', 'pic.png']);
	});

	it('carries no file whose name a mask covers', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				...doc([{ name: 'a', file: 'secret.csv' }]),
				auiOptions: { file: { mask: 'redact' } }
			},
			{ folder: fromFolder }
		);
		expect(pathsIn(html)).toEqual([]);
	});

	it('gives the page each file as it was read', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			doc(md('[Song](song.flac), [shader](shader.frag), not secret.csv.')),
			{ folder: fromFolder }
		);
		const read = carriedFile(pageOf(html).page);
		const bytes = async (p: string) =>
			new Uint8Array(await (await read(p))!.arrayBuffer());
		expect(await bytes('song.flac')).toEqual(folder['song.flac']);
		expect(await bytes('shader.frag')).toEqual(folder['shader.frag']);
		expect(await read('other.csv')).toBeUndefined();
	});

	it('gives the page a file by any way its path is written', async () => {
		const files = { 'i/a.png': enc.encode('a') };
		const html = await exportHtml(
			{ js: '', css: '' },
			doc(md('![A](./i/a.png)')),
			{
				folder: {
					files: Object.keys(files),
					read: (p) => Promise.resolve(p === 'i/a.png' ? files[p] : undefined)
				}
			}
		);
		const read = carriedFile(pageOf(html).page);
		for (const path of [
			'i/a.png',
			'./i/a.png',
			'i//a.png',
			'i/./a.png',
			'/i/a.png',
			'x/../i/a.png'
		])
			expect(await (await read(path))?.text(), path).toBe('a');
		expect(await read('../i/a.png')).toBeUndefined();
	});

	it('waits for a file the page is still reading', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			doc(md('[Song](song.flac), [shader](shader.frag), not secret.csv.')),
			{ folder: fromFolder }
		);
		const { page, scripts, loaded } = pageOf(html, 'loading');
		const last = scripts.at(-1)!;
		const whole = last.textContent;
		// The last element has no element after it yet: only part of its text is there.
		last.textContent = whole.slice(0, 4);
		const reading = carriedFile(page)(last.getAttribute(FILE_PATH));
		last.textContent = whole;
		loaded();
		const expected = folder[last.getAttribute(FILE_PATH)];
		expect(new Uint8Array(await (await reading)!.arrayBuffer())).toEqual(
			expected
		);
	});
});
