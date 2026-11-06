import { parseJson } from '@arbitrary-ui/core/infer/json';
import { describe, expect, it } from 'vitest';
import { DOC_ID, exportHtml, pageTitle, type ExportedDoc } from './page';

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
});
