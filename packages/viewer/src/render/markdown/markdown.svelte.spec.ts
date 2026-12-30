import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { headingIn } from '../links';
import Preview from '../Preview.svelte';
import { fromMore, show, showMarkdown, showWithFiles } from '../table-testing';
import '../layout.css';

const description =
	'Use **bold**, `code` and [the guide](https://example.com/guide).';
const api = {
	openapi: '3.1.0',
	info: {
		title: 'Orders API',
		version: '1.0',
		description
	}
};

describe('markdown', () => {
	it('renders an OpenAPI document’s descriptions; links open outside the page', async () => {
		await render(Preview, { value: api });
		await expect.element(page.getByText('bold', { exact: true })).toBeVisible();
		expect(document.querySelector('.au-markdown strong')?.textContent).toBe(
			'bold'
		);
		expect(document.querySelector('.au-markdown code')?.textContent).toBe(
			'code'
		);
		const link = document.querySelector('.au-markdown a')!;
		expect(link.getAttribute('href')).toBe('https://example.com/guide');
		expect(link.getAttribute('target')).toBe('_blank');
	});

	it('leaves the same text alone in a document that isn’t OpenAPI', async () => {
		await render(Preview, { value: { info: { title: 'Notes', description } } });
		await expect.element(page.getByText(/\*\*bold\*\*/)).toBeVisible();
		expect(document.querySelector('.au-markdown')).toBeNull();
	});

	it('shows a fenced block of JSON or CSV as its data', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'# Order\n\n```json\n{"customer": "Ann Novak", "status": "shipped"}\n```\n\n```csv\nid,total\n946,1274.50\n926,89.90\n```\n'
			)
		});
		// The JSON as fields, the CSV as a table's rows.
		await expect
			.element(page.getByText('Ann Novak', { exact: true }))
			.toBeVisible();
		await expect.element(page.getByRole('table')).toBeVisible();
		expect(page.getByRole('row').elements().length).toBeGreaterThanOrEqual(3);
		expect(document.querySelector('pre')).toBeNull();
	});

	it('shows a block of base64 alone as the CSV it decodes to, and says so', async () => {
		const b64 = btoa('id,customer\n946,Ann Novak\n926,Dan Smith\n');
		await render(Preview, {
			value: parseMarkdown(`# Export\n\n\`\`\`text\n${b64}\n\`\`\`\n`)
		});
		await expect
			.element(page.getByText('Ann Novak', { exact: true }))
			.toBeVisible();
		await expect
			.element(page.getByText(t('value.markdownDataDecoded', { lang: 'csv' })))
			.toBeVisible();
		expect(document.querySelector('pre')).toBeNull();
		// In the table's toolbar, once, not on a line of its own above it.
		const notes = () =>
			[...document.querySelectorAll('.au-markdown-data *')].filter(
				(e) =>
					e.children.length === 0
					&& e.textContent?.trim() === 'CSV, decoded from base64'
			);
		expect(notes()).toHaveLength(1);
		expect(notes()[0].closest('.au-table-toolbar')).toBeTruthy();
		// Shown as code, the code's toolbar has it.
		await fromMore(t('menu.showAsCode'));
		await expect.poll(() => document.querySelector('pre')).toBeTruthy();
		await expect.poll(() => notes().length).toBe(1);
		expect(notes()[0].closest('.au-code-view')).toBeTruthy();
	});

	it('colors a fenced code block by its language', async () => {
		await render(Preview, {
			value: parseMarkdown('# Query\n\n```sql\nselect count(*) from t\n```\n')
		});
		await expect
			.element(page.getByText('select', { exact: true }))
			.toHaveClass('au-syntax-keyword');
		expect(document.querySelector('.au-syntax-function')?.textContent).toBe(
			'count'
		);
	});

	it('shows base64 JSON in code decoded, says so, and shows it as written on a click', async () => {
		const literal = btoa('{"ClientId": 275}');
		await render(Preview, {
			value: parseMarkdown(
				`\`\`\`sql\nset @g = from_base64('${literal}');\n\`\`\`\n`
			)
		});
		const badge = page.getByRole('button', {
			name: t('value.encodedBase64Json')
		});
		await expect.element(badge).toHaveAttribute('data-tooltip');
		const decoded = page.getByText('"ClientId"');
		const asWritten = page.getByText(`'${literal}'`);
		await expect.element(decoded).toBeVisible();
		await expect.element(asWritten).not.toBeVisible();
		await badge.click();
		await expect.element(badge).toHaveAttribute('aria-pressed', 'true');
		await expect.element(asWritten).toBeVisible();
		await expect.element(decoded).not.toBeVisible();
	});

	it.each<[string, AuiOptions, string[]]>([
		['as written', {}, ['a.md', 'b.md', 'c.md']],
		[
			'sorted, with a column worked out',
			{
				'$.blocks[0].rows': {
					sort: [{ by: columnKey('n'), dir: 'desc' }],
					compute: { twice: 'n * 2' }
				}
			},
			['c.md', 'b.md', 'a.md']
		],
		[
			'filtered',
			{ '$.blocks[0].rows[].n': { filter: { min: 2 } } },
			['b.md', 'c.md']
		]
	])(
		'cells of a table that read the same link where each was written to, %s',
		async (_, auiOptions, links) => {
			await render(Preview, {
				value: parseMarkdown(
					'| doc | n |\n| --- | - |\n| [Open](a.md) | 1 |\n| [Open](b.md) | 2 |\n| [Open](c.md) | 3 |\n'
				),
				auiOptions
			});
			await expect
				.poll(() =>
					[...document.querySelectorAll('tbody .au-td[data-key="doc"] a')].map(
						(a) => a.getAttribute('href')
					)
				)
				.toEqual(links);
		}
	);

	it('draws an SVG beside the file, as an image and in a list of data, from a host that says no media type', async () => {
		const svg =
			'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>';
		await showWithFiles(
			parseMarkdown(
				'![Logo](logo.svg)\n\n```json\n[{"id": 1, "image": "logo.svg"}, {"id": 2, "image": "logo.svg"}]\n```\n'
			),
			{ 'logo.svg': new Blob([svg]) }
		);
		await expect
			.poll(() =>
				[...document.querySelectorAll<HTMLImageElement>('.au-root img')].map(
					(img) => img.complete && img.naturalWidth
				)
			)
			.toEqual([40, 40, 40]);
	});

	it('names base64 JSON a tool cut short in a table cell, without its base64', async () => {
		const b64 = btoa(
			JSON.stringify([
				{
					at: '2026-10-20T11:33:42Z',
					by: 'operator',
					fact: 'x'.repeat(200)
				}
			])
		);
		const cell = `${b64.slice(0, 76)}⏎${b64.slice(76, 150)}…`;
		await render(Preview, {
			value: parseMarkdown(`| B |\n|---|\n| ${cell} |\n`)
		});
		await expect
			.element(page.getByText(t('value.cutBase64JsonBadge')))
			.toBeVisible();
		expect(document.body.textContent).not.toContain(b64.slice(0, 40));
	});

	it('shows JSON cut short closed up, marked, and the value the cut fell in marked too', async () => {
		const full = JSON.stringify([
			{
				at: '2026-10-20T15:54:21Z',
				by: 'customer',
				quote: '2 db jade stone'
			},
			{
				at: '2026-10-21T08:00:00Z',
				by: 'operator',
				quote: 'none'
			}
		]);
		const sample = full.slice(0, full.indexOf('2 db ja') + '2 db ja'.length);
		await render(Preview, { value: { id: 946, sample } });
		// The field's icon says the JSON was cut short; no badge says it again.
		expect(
			document
				.querySelector('.au-kind[data-kind="cut"]')
				?.getAttribute('data-tooltip')
		).toSatisfy(
			(tip?: string) => !!tip?.startsWith(t('value.fieldKind', { kind: 'cut' }))
		);
		expect(document.querySelector('.badge.encoding')).toBeNull();
		await expect
			.element(page.getByText('2 db ja', { exact: true }))
			.toBeVisible();
		await expect
			.element(page.getByRole('img', { name: /cut here/ }))
			.toBeVisible();
		expect(document.querySelectorAll('.au-cut-value')).toHaveLength(1);
	});

	it('names JSON written as text by its field’s icon, without a badge', async () => {
		await render(Preview, {
			value: {
				id: 1,
				payload: JSON.stringify([
					{
						at: '2026-10-20T15:54:21Z',
						by: 'customer',
						quote: 'two'
					},
					{
						at: '2026-10-21T08:00:00Z',
						by: 'operator',
						quote: 'none'
					}
				])
			}
		});
		await expect.element(page.getByText('two', { exact: true })).toBeVisible();
		expect(
			document
				.querySelector('.au-kind[data-kind="json"]')
				?.getAttribute('data-tooltip')
		).toBe(t('value.fieldKind', { kind: 'json' }));
		expect(document.querySelector('.badge.encoding')).toBeNull();
	});

	it('colors a query held in a string once it is opened', async () => {
		const query =
			'select Id, json_value(Data, "$.x") from preparedreplygroups where Id = 781 and Data is not null';
		await render(Preview, { value: { query } });
		await page.getByRole('button', { expanded: false }).first().click();
		await expect
			.element(page.getByText('json_value', { exact: true }))
			.toHaveClass('au-syntax-function');
	});

	it('opens a relative link through the page, and scrolls a #heading in place', async () => {
		const opened: string[] = [];
		await render(Preview, {
			value: parseMarkdown(
				'# Notes\n\n[europe.json](europe.json) and [Albania](#albania)\n\n## Albania\n\nText'
			),
			openLink: (href) => {
				opened.push(href);
				return { opened: true as const };
			}
		});
		await page.getByRole('link', { name: 'europe.json' }).click();
		expect(opened).toEqual(['europe.json']);
		await page.getByRole('link', { name: 'Albania' }).click();
		expect(document.activeElement?.tagName).toBe('H2');
	});

	it('reads GFM; a footnote cited above a table and defined below it links there and back', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'- [x] Count\n- [ ] ~~Recount~~\n\nHeavy cartons go low.[^w] Ask support@example.com.\n\n| Zone |\n|---|\n| A |\n\nAgain.[^w]\n\n[^w]: Over 30 kg.\n'
			)
		});
		await expect.element(page.getByText('Recount')).toBeVisible();
		const boxes = document.querySelectorAll<HTMLInputElement>(
			'.au-markdown input[type=checkbox]'
		);
		expect([...boxes].map((b) => [b.checked, b.disabled])).toEqual([
			[true, true],
			[false, true]
		]);
		expect(document.querySelector('.au-markdown del')?.textContent).toBe(
			'Recount'
		);
		await expect
			.element(page.getByRole('link', { name: 'support@example.com' }))
			.toHaveAttribute('href', 'mailto:support@example.com');
		// Cited on both sides of the table: one note, numbered 1 both times, listed once at the end.
		const refs = document.querySelectorAll('[data-footnote-ref]');
		expect([...refs].map((r) => r.textContent)).toEqual(['1', '1']);
		expect(document.querySelectorAll('section[data-footnotes]')).toHaveLength(
			1
		);
		expect(
			document.querySelector('.au-markdown-doc > .body')?.lastElementChild
		).toBe(document.querySelector('section[data-footnotes]')?.closest('.text'));
		const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
		expect(new Set(ids).size).toBe(ids.length);
		const [first] = document.querySelectorAll<HTMLElement>(
			'[data-footnote-ref]'
		);
		first.click();
		const note = document.getElementById(first.getAttribute('href')!.slice(1))!;
		expect(document.activeElement).toBe(note);
		expect(note.textContent).toContain('Over 30 kg.');
		note.querySelector<HTMLElement>('[data-footnote-backref]')!.click();
		expect(document.activeElement).toBe(first);
	});

	it('reads OpenAPI in a string as its own document: its descriptions, not the table’s', async () => {
		await show([
			{
				id: 1,
				description: 'A **row** of our own',
				spec: JSON.stringify(api)
			},
			{
				id: 2,
				description: 'Another',
				spec: JSON.stringify(api)
			}
		]);
		expect(document.querySelector('.au-markdown')).toBeNull();
		await page.getByRole('button', { name: /3.1.0/ }).first().click();
		expect(document.querySelector('.au-markdown strong')?.textContent).toBe(
			'bold'
		);
		expect(document.body.textContent).toContain('A **row** of our own');
	});

	it('reads OpenAPI in a string as its own document in a field list too', async () => {
		// A database export of one row: the query, and the row holding the spec as text.
		await render(Preview, {
			value: { 'select * from specs': [{ id: 1, spec: JSON.stringify(api) }] }
		});
		await page.getByText('3.1.0').click();
		await page.getByText('Orders API').click();
		await expect.element(page.getByText('bold', { exact: true })).toBeVisible();
		expect(document.querySelector('.au-markdown strong')?.textContent).toBe(
			'bold'
		);
	});

	it('keeps what runs and unsafe links out of the page', async () => {
		const hit = window as { hit?: number };
		delete hit.hit;
		await render(Preview, {
			value: {
				markdown_body:
					'<img src="data:," onerror="window.hit=1" alt="x"> and [click](javascript:window.hit=1) <script>window.hit=1</script><a href="javascript:window.hit=1">raw</a>'
			}
		});
		await expect.element(page.getByText('click')).toBeVisible();
		const img = document.querySelector('.au-markdown img')!;
		expect(img.getAttributeNames().sort()).toEqual(['alt', 'class', 'src']);
		expect(img.className).toBe('au-image-in-line');
		expect(document.querySelector('.au-markdown script')).toBeNull();
		for (const a of document.querySelectorAll('.au-markdown a'))
			expect(a.getAttribute('href') ?? '').not.toMatch(/javascript/);
		expect(hit.hit).toBeUndefined();
	});

	it('shows the HTML a README may hold, and nothing that restyles the page or takes its ids', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'<details>\n<summary>Opening hours</summary>\n\n- Mon–Fri\n\n</details>\n\nPress <kbd>Ctrl</kbd>+<kbd>P</kbd>. H<sub>2</sub>O.\n\n<p align="center" class="au-root fixed" style="position:fixed" id="app">Centered</p>\n\n<input type="text" value="typed"> <input type="checkbox" checked>\n'
			)
		});
		await expect.element(page.getByText('Opening hours')).toBeVisible();
		expect(
			document.querySelector('.au-markdown details summary')
		).not.toBeNull();
		expect(document.querySelector('.au-markdown details li')?.textContent).toBe(
			'Mon–Fri'
		);
		expect(document.querySelectorAll('.au-markdown kbd')).toHaveLength(2);
		const p = page.getByText('Centered').element();
		// Its own `align` stays; `dir` is the viewer's, the paragraph running as its text does.
		expect(p.getAttributeNames()).toEqual(['align', 'dir']);
		expect(p.getAttribute('dir')).toBe('auto');
		expect(document.querySelector('.au-markdown input[type=text]')).toBeNull();
		const box = document.querySelector<HTMLInputElement>(
			'.au-markdown input[type=checkbox]'
		)!;
		expect([box.checked, box.disabled]).toEqual([true, true]);
	});

	it('shows text in brackets that names no element, a heading of it reached by GitHub’s anchor and by its own', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'# Use\n\nClone <repository-url> and set <script>x</script><int onclick="y">.\n\n## List<int>\n\n<table><tr><td>Map<id></td></tr></table>\n'
			)
		});
		await expect
			.poll(() => document.querySelector('.au-markdown p')?.textContent)
			.toBe('Clone <repository-url> and set <int onclick="y">.');
		expect(document.querySelector('.au-markdown td')?.textContent).toBe(
			'Map<id>'
		);
		const root = document.querySelector('.au-root')!;
		for (const anchor of ['list', 'listint'])
			expect(headingIn(root, anchor)?.textContent).toBe('List<int>');
	});

	it('shows an image inside the data, in markdown or HTML, an image’s sources too', async () => {
		const dot = 'data:image/svg+xml;base64,PHN2Zy8+';
		await render(Preview, {
			value: parseMarkdown(
				`![Dot](${dot}#gh-dark-mode-only)\n\n<picture><source media="(prefers-color-scheme: dark)" srcset="${dot}"><img src="${dot}" alt="Pic"></picture>\n`
			)
		});
		await expect
			.element(page.getByRole('img', { name: 'Dot' }))
			.toHaveAttribute('src', `${dot}#gh-dark-mode-only`);
		expect(
			document.querySelector('.au-markdown source')?.getAttribute('srcset')
		).toBe(dot);
	});

	it('shows an image of the text’s own HTML from the web as its link, unless the reader loads them', async () => {
		await render(Preview, {
			value: {
				markdown_body:
					'<picture><source srcset="https://example.com/dark.png" media="(prefers-color-scheme: dark)"><img src="https://example.com/logo.png" alt="Logo" width="40"></picture>'
			}
		});
		await expect
			.element(page.getByRole('link', { name: 'Logo' }))
			.toHaveAttribute('href', 'https://example.com/logo.png');
		expect(
			document.querySelector('.au-markdown img, .au-markdown source')
		).toBeNull();
	});
});

describe('a block of data in a markdown page reads as its file would on its own', () => {
	it('its $refs resolve within it, and .NET $values unwrap into a list', async () => {
		const block = (value: unknown) =>
			`\`\`\`json\n${JSON.stringify(value)}\n\`\`\`\n`;
		await showMarkdown(
			`${block({
				defs: { money: { type: 'number', minimum: 0 } },
				fields: [
					{ name: 'total', schema: { $ref: '#/defs/money' } },
					{ name: 'note', schema: { $ref: '#/defs/missing' } }
				]
			})}\nThen a .NET export:\n\n${block({
				$id: '1',
				$values: [
					{ $id: '2', name: 'Ann' },
					{ $id: '3', name: 'Bo' }
				]
			})}`
		);
		const ref = document.querySelector<HTMLButtonElement>('button.au-ref')!;
		expect(ref.textContent?.trim()).toBe('money');
		ref.click();
		await expect
			.poll(() => document.querySelector('td[colspan]')?.textContent)
			.toMatch(/Minimum\s*0/);
		const tables = document.querySelectorAll('.au-markdown-data table');
		expect(tables[1]?.textContent).toMatch(/Ann[\s\S]*Bo/);
		expect(document.body.textContent).not.toContain('$values');
	});
});

describe("a markdown page's width", () => {
	const md = [
		'# Wide',
		'Words. '.repeat(40),
		'| File | Holds |',
		'| --- | --- |',
		`| ${'packages/viewer/src/render/layout.css'} | ${'A long cell of words. '.repeat(8)} |`
	].join('\n');

	it('keeps text and tables to a column in the middle, or runs across the page when picked', async () => {
		await page.viewport(1400, 800);
		await showMarkdown(md);
		const body = () => document.querySelector('.au-markdown-doc .body')!;
		const doc = () => document.querySelector('.au-markdown-doc')!;
		await expect
			.poll(() => document.querySelector('.au-markdown-doc table'))
			.toBeTruthy();
		const column = body().getBoundingClientRect();
		// Narrower than the page, and as far from its left edge as from its right.
		expect(column.width).toBeLessThan(
			doc().getBoundingClientRect().width * 0.8
		);
		const left = column.left - doc().getBoundingClientRect().left;
		const right = doc().getBoundingClientRect().right - column.right;
		expect(Math.abs(left - right)).toBeLessThan(40);
		// The table keeps to it, wrapping its cells.
		expect(
			document.querySelector('.au-markdown-doc table')!.getBoundingClientRect()
				.right
		).toBeLessThanOrEqual(column.right + 1);

		document.documentElement.dataset.pageWidth = 'full';
		try {
			await expect
				.poll(() => body().getBoundingClientRect().width)
				.toBeGreaterThan(column.width * 1.2);
		} finally {
			delete document.documentElement.dataset.pageWidth;
		}
	});
});
