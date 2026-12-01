import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parseYaml } from '@arbitrary-ui/core/infer/formats/yaml';
import {
	MarkdownDoc,
	markdownHeadings,
	parseMarkdown
} from '@arbitrary-ui/core/infer/markdown';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
	CODE_ID,
	DOC_ID,
	docText,
	exportedValue,
	exportHtml,
	PACKED_TYPE,
	nonFiniteOf,
	pageTitle,
	withNonFinite,
	type ExportedDoc,
	type JsonSafe
} from './page';

const doc = (value: unknown): ExportedDoc => ({
	title: 'orders </title><b>',
	value,
	auiOptions: { $: { title: '</script><script>alert(1)</script>' } },
	format: { locale: 'en' },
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
/** Returns the page's document as JSON text, unpacked as the page does. */
const docOf = (html: string) => docText(docScript(html));
const readBack = async (html: string): Promise<unknown> =>
	JSON.parse(await docOf(html));
const readable = { readable: true };

describe('exportHtml', () => {
	it('declares the language its words are in, not the tag that was asked for', async () => {
		const page = (extra: Partial<ExportedDoc>) =>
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
		expect(packed).not.toContain('Prague');
		expect(await readBack(packed)).toEqual(d);
		expect(packed.length).toBeLessThan(plain.length / 5);
		expect(plain).toContain('Prague');
		expect(await readBack(plain)).toEqual(d);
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
			expect(await readBack(html)).toEqual(d);
			// The document's script, the runtime's, its loader, nothing else.
			expect(html.match(/<\/script/gi)).toHaveLength(3);
		}
	});

	it('carries the renderer’s code compressed, and reads it back as it was', async () => {
		const js = 'const renderer = "</script> ü";'.repeat(500);
		for (const o of [{}, readable]) {
			const html = await exportHtml({ js, css: '' }, doc([]), o);
			expect(html).not.toContain('renderer');
			expect(html.length).toBeLessThan(js.length / 5);
			expect(await docText(docScript(html, CODE_ID))).toBe(js);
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
			`@font-face{font-family:Inter;src:url(data:font/woff2;base64,AAAA);unicode-range:${range}}`;
		const css = `${face('U+0-FF')}${face('U+400-45F')}.a{color:red}`;
		const html = (fonts?: 'app' | 'system') =>
			exportHtml({ js: '', css }, { ...doc([]), fonts });
		expect(await html('system')).not.toContain('@font-face');
		expect(await html('system')).toContain('.a{color:red}');
		expect(await html()).toContain(face('U+0-FF'));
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
		expect(parseJson(await docOf(html))).toEqual(d);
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
