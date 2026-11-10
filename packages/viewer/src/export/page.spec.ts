import { REDACTED } from '@arbitrary-ui/core/infer/mask';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parseYaml } from '@arbitrary-ui/core/infer/yaml';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
	DOC_ID,
	exportHtml,
	nonFiniteOf,
	pageTitle,
	withNonFinite,
	type ExportedDoc,
	type JsonSafe
} from './page';

const doc = (value: unknown): ExportedDoc => ({
	title: 'orders </title><b>',
	value,
	hints: { $: { title: '</script><script>alert(1)</script>' } },
	format: { locale: 'en' },
	theme: '',
	css: '',
	language: 'en'
});

/** The page's document, read back as a browser would: up to the first `</script`. */
function readBack(html: string): unknown {
	const open = `<script type="application/json" id="${DOC_ID}">`;
	const start = html.indexOf(open) + open.length;
	return JSON.parse(html.slice(start, html.indexOf('</script', start)));
}

describe('exportHtml', () => {
	it('carries no value a mask hint covers, anywhere in the page', () => {
		const secret = 'sk_live_51Hx9ZqA7b';
		const html = exportHtml(
			{ js: '', css: '' },
			{
				...doc([
					{ name: 'Ann', key: secret },
					{ name: 'Bob', key: `${secret}2` }
				]),
				hints: { key: { mask: 'redact' } }
			}
		);
		expect(html).not.toContain('sk_live');
		expect(readBack(html)).toMatchObject({
			value: [
				{ name: 'Ann', key: REDACTED },
				{ name: 'Bob', key: REDACTED }
			]
		});
	});

	it('keeps text that would close the script element inside the document', () => {
		const d = doc([{ note: '</script><!-- </SCRIPT>' }]);
		const html = exportHtml({ js: 'const s = "</script>";', css: '' }, d);
		expect(readBack(html)).toEqual(d);
		// The document's script, the runtime's, nothing else.
		expect(html.match(/<\/script/gi)).toHaveLength(2);
	});

	it('takes its title from the heading hint, else the document’s name', () => {
		expect(pageTitle({ $: { heading: ' Q3 returns ' } }, 'orders')).toBe(
			'Q3 returns'
		);
		// A field called "title" in the data, or the title option, isn't the page's title.
		expect(
			pageTitle({ $: { title: 'name' }, title: { label: 'x' } }, 'orders')
		).toBe('orders');
		expect(pageTitle({ $: { heading: '  ' } }, 'orders')).toBe('orders');
	});

	it('carries no fonts when drawn in the reader’s own', () => {
		const face = (range: string) =>
			`@font-face{font-family:Inter;src:url(data:font/woff2;base64,AAAA);unicode-range:${range}}`;
		const css = `${face('U+0-FF')}${face('U+400-45F')}.a{color:red}`;
		const html = (fonts?: 'app' | 'system') =>
			exportHtml({ js: '', css }, { ...doc([]), fonts });
		expect(html('system')).not.toContain('@font-face');
		expect(html('system')).toContain('.a{color:red}');
		expect(html()).toContain(face('U+0-FF'));
	});

	it('escapes the title', () => {
		const html = exportHtml({ js: '', css: '' }, doc([]));
		expect(html).toContain('<title>orders &lt;/title&gt;&lt;b&gt;</title>');
	});

	it('keeps integers beyond 2^53 exact', () => {
		const d = doc({ id: 9007199254740993n });
		const html = exportHtml({ js: '', css: '' }, d);
		const open = `<script type="application/json" id="${DOC_ID}">`;
		const start = html.indexOf(open) + open.length;
		const text = html.slice(start, html.indexOf('</script', start));
		expect(parseJson(text)).toEqual(d);
	});

	it("keeps YAML's .inf and .nan, which JSON can't write", () => {
		const value = parseYaml(
			'max: .inf\nmin: -.inf\nrows:\n  - { ratio: .nan, n: 1 }\n  - { ratio: 0.5, n: 2 }'
		);
		const html = exportHtml({ js: '', css: '' }, doc(value));
		const { value: read, nonFinite } = readBack(html) as ExportedDoc;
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
