import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseAui, type Path } from '@arbitrary-ui/core/infer/aui';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import './render/layout.css';
import {
	heading,
	openPanelGroup,
	openSettings,
	panelClick,
	rightClick,
	tooltipOf
} from './render/table-testing';
import { mountOwnViewer, mountViewer } from './mount.svelte';
import { checkKeysWith } from './brand-license';
import {
	ACME,
	signedKey,
	testSigner
} from '@arbitrary-ui/core/license/key-testing';
import type { ViewerDoc } from './types';
import { viewerDoc } from './document/doc-testing';
import Viewer from './Viewer.svelte';
import { ViewStatus } from './document/view-status.svelte';

const CSV = 'sku,price\nA-1,10\nB-2,20\nC-3,30\n';
/** Holds CSV's items as a host reads them from a file's bytes (a big Parquet file's first ones). */
const SKUS = [
	{ sku: 'A-1', price: 10 },
	{ sku: 'B-2', price: 20 },
	{ sku: 'C-3', price: 30 }
];

const doc = viewerDoc;

const rows = () => document.querySelectorAll('.au-table tbody tr').length;

/** Reads a warning strip that names places (the repeated keys by default): what it says, then each place and the count of the rest. */
const warningLines = (kind: string) =>
	[...(document.querySelector(`.au-${kind}[role=status]`)?.children ?? [])].map(
		(c) => c.textContent.trim()
	);

/** Renders `text` for a host that shows places in its source; returns the text of each place it was asked to show. */
async function renderShowingSource(text: string, name?: string) {
	const ranges: (TextRange | undefined)[] = [];
	await render(Viewer, {
		doc: doc(text, { name }),
		host: { showInSource: (r: TextRange | undefined) => ranges.push(r) }
	});
	return () => ranges.map((r) => r && text.slice(r.start, r.end));
}

/**
 * Mounts the viewer as a host does, in an element of its own, and takes it off the page when
 * the test ends, passed or failed: a viewer left behind is what the next test's queries find.
 */
/** Checks the warning of `kind` says `message` and names line 5, then clicks that line. */
async function goesToLine5(
	kind: string,
	message: string,
	place = t('document.quoteLine', { line: '5' })
) {
	expect(warningLines(kind)).toEqual([message, place]);
	await userEvent.click(page.getByRole('button', { name: place }));
}

function mounted(d: ViewerDoc) {
	const target = document.createElement('div');
	document.body.append(target);
	const v = mountViewer(target, d);
	onTestFinished(async () => {
		await v.destroy();
		target.remove();
	});
	return v;
}

/** Runs `mount` on a new element with console warnings watched, cleaning both up when the test ends. */
function brandTrial<T extends { destroy(): Promise<void> | void }>(
	mount: (target: HTMLElement) => T
) {
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	onTestFinished(() => warn.mockRestore());
	const target = document.createElement('div');
	document.body.append(target);
	const viewer = mount(target);
	onTestFinished(async () => {
		await viewer.destroy();
		target.remove();
	});
	return { warn, target };
}

describe('a viewer', () => {
	it("hands a link to another file to the host's hook, and brings a heading it names into view", async () => {
		const asked: string[] = [];
		const target = document.createElement('div');
		document.body.append(target);
		const v = mountViewer(
			target,
			doc(
				`# Setup\n\n[install](other.md#install)\n\n${'Filler.\n\n'.repeat(80)}## Install\n`,
				{
					name: 'setup.md'
				}
			),
			{
				openLink: (href) => {
					asked.push(href);
					return { opened: true };
				}
			}
		);
		onTestFinished(async () => {
			await v.destroy();
			target.remove();
		});
		await page.getByRole('link', { name: 'install' }).click();
		expect(asked).toEqual(['other.md#install']);
		v.heading('install');
		await expect
			.element(page.getByRole('heading', { name: 'Install' }))
			.toBeInViewport();
	});

	it('offers to fill the window with the document, except where it is all the window shows', async () => {
		const maximize = () =>
			document.querySelectorAll('.au-doc-tools [aria-label="Maximize"]').length;
		const shown = await render(Viewer, { doc: doc(CSV), host: {} });
		await expect.poll(rows).toBe(3);
		expect(maximize()).toBe(1);
		await shown.unmount();
		await render(Viewer, { doc: doc(CSV), host: { fillsWindow: true } });
		await expect.poll(rows).toBe(3);
		expect(maximize()).toBe(0);
	});

	it("leaves the search's button to a host with its own, which opens it through the handle", async () => {
		const target = document.createElement('div');
		const before = document.createElement('button');
		before.textContent = 'Search (the host’s)';
		document.body.append(before, target);
		const v = mountViewer(target, doc(CSV), {
			fillsWindow: true,
			opensSearch: true
		});
		onTestFinished(async () => {
			await v.destroy();
			target.remove();
			before.remove();
		});
		await expect.poll(rows).toBe(3);
		// No corner, so no gutter: the host's padding on the right, as on the left.
		const root = target.querySelector<HTMLElement>('.au-root')!;
		expect(root.querySelector('.corner-tools')).toBeNull();
		expect(page.getByRole('button', { name: t('find.open') }).all()).toEqual(
			[]
		);
		expect(getComputedStyle(root).paddingRight).toBe(
			getComputedStyle(root).paddingLeft
		);

		const box = page.getByRole('searchbox', {
			name: t('find.placeholder')
		});
		before.focus();
		v.search();
		await expect.element(box).toHaveFocus();
		// Open at the preview's top, inside its padding (none round a lone table), its right edge where the content's is.
		const panel = target
			.querySelector('[role=search]')!
			.getBoundingClientRect();
		const content = root.getBoundingClientRect();
		const right =
			content.right - parseFloat(getComputedStyle(root).paddingRight);
		expect(Math.abs(panel.right - right)).toBeLessThanOrEqual(1);
		const top = parseFloat(getComputedStyle(root).paddingTop);
		expect(Math.abs(panel.top - content.top - top)).toBeLessThanOrEqual(1);
		await userEvent.keyboard('{Escape}');
		await expect.element(box).not.toBeInTheDocument();
		// Back where the keyboard was: the host's button.
		expect(document.activeElement).toBe(before);

		await userEvent.click(page.getByRole('rowheader', { name: 'A-1' }));
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.element(box).toHaveFocus();
		await userEvent.keyboard('{Escape}');

		// Other text shows in a new rendering: the host's last ask doesn't open it again.
		v.update({ text: `${CSV}D-4,40\n` });
		await expect.poll(rows).toBe(4);
		expect(target.querySelector('[role=search]')).toBeNull();
	});

	it('shows a document’s images from the web once asked to, through its changes; another document asks again', async () => {
		const md = (alt: string) =>
			`![${alt}](https://img.example.invalid/a.png)\n`;
		const v = mounted(doc(md('one'), { name: 'a.md', document: '1' }));
		const show = page.getByRole('button', {
			name: t('webMedia.imagesShow', { count: 1 })
		});
		await show.click();
		const image = (alt: string) =>
			document.querySelector(`img[src^="https:"][alt="${alt}"]`);
		await expect.poll(() => image('one')).toBeTruthy();
		v.update({ text: md('two') });
		await expect.poll(() => image('two')).toBeTruthy();
		v.update({ text: md('three'), document: '2' });
		await expect.element(show).toBeVisible();
		expect(image('three')).toBeNull();
	});

	it('keeps the reader’s sort, hidden column and mask on new data under the same name, but for the answer on images; another name starts anew', async () => {
		// As the tag does for a page that sets `value` again: the same name, another `document`.
		const data = (note: string) =>
			JSON.stringify(
				['B-2', 'A-1'].map((sku) => ({
					sku,
					note,
					card: 'visible-1',
					about: `![${sku}](https://img.example.invalid/${sku}.png)`
				}))
			);
		const v = mounted(
			doc(data('one'), {
				name: 'live',
				document: '1',
				// Column settings, the masks among them, come with a host that can save the view.
				saveView: () => {},
				auiOptions: { '$[].about': { format: 'markdown' } }
			})
		);
		const ask = page.getByRole('button', {
			name: t('webMedia.imagesShow', { count: 2 })
		});
		await ask.click();
		await expect.element(ask).not.toBeInTheDocument();
		await openSettings(document.querySelector('.au-table [data-key="card"]')!);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
		await userEvent.keyboard('{Escape}');
		rightClick(heading('Note'));
		await page
			.getByRole('menuitemcheckbox', { name: t('menu.hide'), exact: true })
			.click();
		heading('SKU').querySelector('button')!.click();
		const shown = () => ({
			sort: heading('SKU').ariaSort,
			first: document
				.querySelector('.au-table tbody tr')!
				.textContent.includes('A-1'),
			note: [...document.querySelectorAll('thead th')].some((h) =>
				h.textContent.trim().startsWith('Note')
			),
			card: document
				.querySelector('.au-table tbody')!
				.textContent.includes('visible')
		});
		const chosen = { sort: 'ascending', first: true, note: false, card: false };
		await expect.poll(shown).toEqual(chosen);

		v.update({ text: data('two'), document: '2' });
		await expect.element(ask).toBeVisible();
		expect(shown()).toEqual(chosen);

		v.update({ text: data('three'), name: 'other', document: '3' });
		await expect
			.poll(shown)
			.toMatchObject({ first: false, note: true, card: true });
	});

	it('reads a table’s cells by the host’s words for a missing value, again when they change', async () => {
		const v = mounted(doc('item,price\na,10\nb,-\nc,30\n', { name: 'x.csv' }));
		const dash = () =>
			page.getByRole('cell', { name: '-', exact: true }).all().length;
		await expect.poll(rows).toBe(3);
		// `-` isn't among the usual words: the column is text, the dash in it.
		expect(dash()).toBe(1);
		v.update({ missing: ['-'] });
		await expect.poll(dash).toBe(0);
		expect(rows()).toBe(3);
	});

	it('shows the text as a table and says where an Alt+clicked cell sits in it', async () => {
		const ranges: (TextRange | undefined)[] = [];
		const paths: Path[] = [];
		await render(Viewer, {
			doc: doc(CSV),
			host: {
				showInSource: (r: TextRange | undefined, path: Path) => {
					ranges.push(r);
					paths.push(path);
				}
			}
		});
		await expect.poll(rows).toBe(3);

		const cell = page.getByText('B-2').element();
		// Without Alt a click is the page's own.
		await userEvent.click(cell);
		expect(ranges).toEqual([]);
		cell.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				altKey: true
			})
		);
		expect(ranges).toHaveLength(1);
		expect(CSV.slice(ranges[0]!.start, ranges[0]!.end)).toBe('B-2');
		expect(paths[0][0]).toBe(1);
	});

	it('says where an Alt+clicked part of a markdown file sits: a code block, a heading, a cell', async () => {
		const md =
			'## Orders\n\n```sql\nselect Id from orders\n```\n\n| Id | Name |\n|---|---|\n| 781 | Ann |\n\n_1 row_\n';
		const shown: string[] = [];
		await render(Viewer, {
			doc: doc(md, { name: 'query.md' }),
			host: {
				showInSource: (r: TextRange | undefined) =>
					shown.push(r ? md.slice(r.start, r.end) : '')
			}
		});
		// One row: still a table, not a field list.
		await expect.poll(rows).toBe(1);
		const altClick = (el: Element) =>
			el.dispatchEvent(
				new MouseEvent('click', {
					bubbles: true,
					cancelable: true,
					altKey: true
				})
			);
		altClick(page.getByText('select Id from orders').element());
		altClick(page.getByRole('heading', { name: 'Orders' }).element());
		altClick(page.getByText('Ann', { exact: true }).element());
		altClick(page.getByText('1 row').element());
		expect(shown).toEqual([
			'```sql\nselect Id from orders\n```',
			'## Orders',
			'Ann',
			'_1 row_'
		]);
	});

	it('says where an Alt+clicked value of several select matches sits in the file, not in their list', async () => {
		const json =
			'{"orders": [{"city": "Brno", "total": 4}, {"city": "Praha", "total": 9}, {"city": "Plzen", "total": 12}]}';
		const shown: string[] = [];
		await render(Viewer, {
			doc: doc(json, {
				auiOptions: { $: { select: '$.orders[?@.total > 5]' } }
			}),
			host: {
				showInSource: (r: TextRange | undefined) =>
					shown.push(r ? json.slice(r.start, r.end) : '')
			}
		});
		await expect.element(page.getByText('Plzen')).toBeVisible();
		page
			.getByText('Plzen')
			.element()
			.dispatchEvent(
				new MouseEvent('click', {
					bubbles: true,
					cancelable: true,
					altKey: true
				})
			);
		// Second in the list, third in the file.
		expect(shown).toEqual(['"city": "Plzen"']);
	});

	it('shows a markdown file: front matter as fields, text rendered, tables as tables', async () => {
		const md = `---\ntitle: Release notes\n---\n# Changes\n\n| Id | Name |\n|---:|------|\n| 10 | Ann |\n| 2 | Bob |\n\nDone.\n`;
		await render(Viewer, { doc: doc(md, { name: 'notes.md' }) });
		await expect.element(page.getByText('Release notes')).toBeVisible();
		expect(document.querySelector('.au-markdown h1')?.textContent).toBe(
			'Changes'
		);
		await expect.poll(rows).toBe(2);
		// A table to sort: numbers by value, not as text.
		await userEvent.click(heading('Id').querySelector('button')!);
		const ids = () =>
			[
				...document.querySelectorAll('.au-table tbody tr .au-td:first-child')
			].map((td) => td.textContent?.trim());
		await expect.poll(ids).toEqual(['2', '10']);
		expect(document.body.textContent).toContain('Done.');
	});

	it('renders a markdown table’s cells as written, and sorts them by the text they show', async () => {
		const md =
			'| Approach | Friction |\n|---|---|\n'
			+ '| [Zed](#zed) | Low |\n'
			+ '| **Atom** | High |\n'
			+ '| Brackets | `n/a` |\n';
		await render(Viewer, { doc: doc(md, { name: 'tools.md' }) });
		await expect.poll(rows).toBe(3);
		const cells = () =>
			[
				...document.querySelectorAll('.au-table tbody tr .au-td:first-child')
			].map((td) =>
				td.innerHTML.replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ')
			);
		expect(cells().join(' ')).toMatch(/<strong>Atom<\/strong>/);
		expect(document.querySelector('.au-table a')?.getAttribute('href')).toBe(
			'#zed'
		);
		expect(document.querySelector('.au-table code')?.textContent).toBe('n/a');
		// Sorted as Atom, Brackets, Zed: not by `**`, `[`.
		await userEvent.click(heading('Approach').querySelector('button')!);
		const shown = () =>
			[
				...document.querySelectorAll('.au-table tbody tr .au-td:first-child')
			].map((td) => td.textContent?.trim());
		await expect.poll(shown).toEqual(['Atom', 'Brackets', 'Zed']);
	});

	it('brings the value at a place in the text into view: the editor’s cursor', async () => {
		// Three levels down: closed until revealed.
		const json =
			'{"a": {"x": 1, "b": {"x": 1, "c": {"x": 1, "found": "deep value"}}}}';
		const v = mounted(doc(json));
		await expect.element(page.getByText('deep value')).not.toBeInTheDocument();
		v.revealAt(json.indexOf('deep value'));
		await expect.element(page.getByText('deep value')).toBeVisible();
	});

	it('shows the outline the host picks: it follows the cursor and says where an Alt+clicked line sits', async () => {
		const json =
			'{"a": {"x": 1, "b": {"x": 1, "c": {"x": 1, "found": "deep value"}}}}';
		const ranges: (TextRange | undefined)[] = [];
		const target = document.createElement('div');
		document.body.append(target);
		const v = mountViewer(target, doc(json, { view: 'outline' }), {
			showInSource: (r) => ranges.push(r)
		});
		onTestFinished(async () => {
			await v.destroy();
			target.remove();
		});
		await expect
			.element(page.getByRole('tree', { name: t('app.paneOutline') }))
			.toBeVisible();
		await expect.element(page.getByText('deep value')).not.toBeInTheDocument();
		v.revealAt(json.indexOf('deep value'));
		const line = page.getByText('"deep value"');
		await expect.element(line).toBeVisible();

		const at = line.element();
		const alt = {
			bubbles: true,
			cancelable: true,
			altKey: true
		};
		at.dispatchEvent(new PointerEvent('pointerdown', alt));
		at.dispatchEvent(new MouseEvent('click', alt));
		expect(ranges).toHaveLength(1);
		expect(json.slice(ranges[0]!.start, ranges[0]!.end)).toBe(
			'"found": "deep value"'
		);

		v.update({ view: 'structure' });
		await expect
			.element(page.getByRole('tree', { name: t('app.paneOutline') }))
			.not.toBeInTheDocument();
		await expect.element(page.getByText('found').first()).toBeVisible();
		v.update({ view: 'preview' });
		await expect.element(page.getByText('deep value')).toBeVisible();
	});

	it("takes updates from a host's own effect, a table mounting in between", async () => {
		const v = mounted(doc(CSV, { view: 'outline' }));
		let view = $state<'outline' | 'preview'>('outline');
		const stop = $effect.root(() => {
			$effect(() => v.update({ view }));
		});
		onTestFinished(stop);
		await expect
			.element(page.getByRole('tree', { name: t('app.paneOutline') }))
			.toBeVisible();
		view = 'preview';
		await expect.poll(rows).toBe(3);
	});

	it('keeps the last good rendering up, with the error, while the text is mid-edit', async () => {
		const props = $state({
			doc: doc('[{"id":1,"name":"a"},{"id":2,"name":"b"}]')
		});
		await render(Viewer, props);
		await expect.poll(rows).toBe(2);

		props.doc = doc('[{"id":1,"name":"a"},{"id":2,"name":"b"},');
		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(rows()).toBe(2);

		props.doc = doc(
			'[{"id":1,"name":"a"},{"id":2,"name":"b"},{"id":3,"name":"c"}]'
		);
		await expect.poll(rows).toBe(3);
		expect(document.querySelector('[role=alert]')).toBeNull();
	});

	it('shows nothing of the file before when another file doesn’t read', async () => {
		const props = $state({
			doc: doc('[{"id":1,"name":"a"},{"id":2,"name":"b"}]', {
				name: 'orders.json'
			})
		});
		await render(Viewer, props);
		await expect.poll(rows).toBe(2);

		props.doc = doc('{"a": ', { name: 'broken.json' });
		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(rows()).toBe(0);
	});

	it('shows the last value of a repeated key and marks the key, saying how many times it is written', async () => {
		await renderShowingSource('{"id": 7, "name": "first", "name": "last"}');
		await expect.element(page.getByText('last')).toBeVisible();
		expect(page.getByText('first').elements()).toHaveLength(0);
		const says = t('document.keyRepeated', { count: 2, n: '2' });
		const marked = [...document.querySelectorAll<HTMLElement>('.au-repeated')];
		expect(marked.map((el) => el.dataset.key)).toEqual(['name']);
		expect(marked[0].dataset.tooltip).toContain(says);
		// Beside the key, not in a strip above the document.
		expect(document.querySelector('.banner')).toBeNull();
	});

	it('marks a table cell whose row writes its key twice', async () => {
		await renderShowingSource(
			'[{"id": 1, "port": 5432, "port": 6432}, {"id": 2, "port": 5432}]'
		);
		await expect.element(page.getByText('6432')).toBeVisible();
		const marked = [
			...document.querySelectorAll<HTMLElement>('.au-td.au-repeated')
		];
		expect(marked.map((el) => el.textContent?.trim())).toEqual(['6432']);
	});

	it('reads a CSV past a quote never closed and names its line', async () => {
		const shown = await renderShowingSource(
			'id,name\n1,a\n2,"oops\n3,c\n4,d\n'
		);
		await expect.poll(rows).toBe(4);
		expect(warningLines('stray-quotes')).toEqual([
			t('document.strayQuotes', { count: 1, n: '1' }),
			t('document.quoteLine', { line: '3' })
		]);

		await userEvent.click(
			page.getByRole('button', { name: t('document.quoteLine', { line: '3' }) })
		);
		expect(shown()).toEqual(['2,"oops']);
	});

	it('opens a CSV file with a row wider than the header, shows the field past it, and names the row', async () => {
		const text = 'id,name\n1,a\n2,Smith, John\n3,c\n';
		const shown = await renderShowingSource(text, 'people.csv');
		await expect.poll(rows).toBe(3);
		expect(
			[...document.querySelectorAll('.au-table thead th')].map((th) =>
				th.textContent?.trim()
			)
		).toEqual(['ID', 'Name', 'Column 3']);
		expect(
			document.querySelector('.au-table tbody tr:nth-child(2)')?.textContent
		).toContain('John');
		expect(warningLines('long-rows')).toEqual([
			t('document.longRows', { count: 1, n: '1' }),
			t('document.longRow', { line: '3', count: 3, n: '3' })
		]);
		await userEvent.click(
			page.getByRole('button', {
				name: t('document.longRow', { line: '3', count: 3, n: '3' })
			})
		);
		expect(shown()).toEqual(['2,Smith, John']);
	});

	it('opens a CSV file of a header alone as an empty table with its headings', async () => {
		await renderShowingSource('id,name,amount\n', 'empty.csv');
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-table thead th')].map((th) =>
					th.textContent?.trim()
				)
			)
			.toEqual(['ID', 'Name', 'Amount']);
		expect(warningLines('csv-as-cells')).toEqual([]);
		// No search or filter emptied it: it has no items to match.
		expect(
			document.querySelector('.au-table tbody td')?.textContent?.trim()
		).toBe(t('table.noItems'));
	});

	it('shows a file with no header with its first line as a row, and says so', async () => {
		await render(Viewer, {
			doc: doc('1,google.com\n2,cloudflare.com\n3,microsoft.com\n', {
				name: 'top.csv'
			})
		});
		await expect.poll(rows).toBe(3);
		expect(warningLines('no-header')).toEqual([
			t('document.noHeaderGuessed'),
			t('document.useFirstLine')
		]);
	});

	it('reads the first line as the header where the aui file says so, the guess aside', async () => {
		await render(Viewer, {
			doc: doc('1,2,3\n4,5,2\n3,3,1\n', {
				name: 'survey.csv',
				auiOptions: { $: { header: true } }
			})
		});
		await expect.poll(rows).toBe(2);
		expect(warningLines('no-header')).toEqual([]);
	});

	it('reads two exports joined, the header written again, as one table, and names where the second starts', async () => {
		const text = 'id,amount\n1,10\n2,20\nid,amount\n3,30\n4,40\n';
		const shown = await renderShowingSource(text, 'joined.csv');
		await expect.poll(rows).toBe(4);
		await goesToLine5(
			'repeated-headers',
			t('document.repeatedHeaders', { count: 1, n: '1' })
		);
		expect(shown()).toEqual(['3,30']);
	});

	it('names where a CSV goes on with another separator, and shows that line', async () => {
		const text = 'id,name,amount\n1,a,1\n2,b,2\n3,c,3\n4;d;4\n5;e;5\n';
		const shown = await renderShowingSource(text, 'orders.csv');
		await expect.poll(rows).toBe(5);
		await goesToLine5(
			'other-separators',
			t('document.otherSeparators', { count: 2, n: '2' }),
			t('document.otherSeparator', { line: '5', separator: 'semicolon' })
		);
		expect(shown()).toEqual(['4;d;4']);
	});

	it('says which line of a JSON-lines file is cut short, and shows it', async () => {
		const text =
			'{"id":1}\n{"id":2}\n{"id":3}\n{"id":4}\n{"id":5,"pay":\n{"id":6}\n';
		const shown = await renderShowingSource(text, 'cut.ndjson');
		await expect.poll(rows).toBe(6);
		await goesToLine5('cut-lines', `${t('value.cutJsonBadge')}:`);
		expect(shown()).toEqual(['{"id":5,"pay":']);
	});

	it('shows a CSV file that doesn’t read as a table as its cells, and names the first row that doesn’t fit', async () => {
		const text = 'id,name,amount\n1,a,1\n2,b,2\n3,c,3\n4;d;4\n5;e;5\n6;f;6\n';
		const shown = await renderShowingSource(text, 'orders.csv');
		await expect
			.element(page.getByText('4;d;4', { exact: false }))
			.toBeVisible();
		await expect.poll(rows).toBe(7);
		await goesToLine5(
			'csv-as-cells',
			t('document.csvAsCells', { count: 3, n: '3' })
		);
		expect(shown()).toEqual(['4;d;4']);
	});

	// A broker's statement: each line's section, then what the line is; the file's totals after the rows.
	const STATEMENT = [
		'Statement,Header,Field Name,Field Value',
		'Statement,Data,Account,DU0000001',
		'Trades,Header,Symbol,Quantity,Proceeds',
		'Trades,Data,AAPL,10,-2251.00',
		'Trades,Data,AAPL,-4,962.00',
		'Trades,Data,MSFT,5,-2100.00',
		'Trades,Total,,,-3389.00',
		'Dividends,Header,Currency,Amount',
		'Dividends,Data,USD,1.56',
		''
	].join('\n');
	const tabs = () =>
		[...document.querySelectorAll('.au-table-tab')].map((tab) => [
			tab.textContent?.trim(),
			tab.getAttribute('aria-selected')
		]);
	const footer = () =>
		[...document.querySelectorAll('.au-stated-totals td')]
			.map((td) => td.textContent?.trim())
			.filter(Boolean);

	it('shows a CSV’s tables under tabs, the biggest first, its totals as the table’s footer', async () => {
		await render(Viewer, { doc: doc(STATEMENT, { name: 'activity.csv' }) });
		await expect.poll(tabs).toEqual([
			['Statement · 1', 'false'],
			['Trades · 3', 'true'],
			['Dividends · 1', 'false']
		]);
		await expect.poll(rows).toBe(3);
		expect(footer()).toEqual(['-3,389.00']);
		// The totals are the footer's, not a list of their own.
		expect(page.getByText('Totals', { exact: true }).query()).toBeNull();
		await page.getByRole('tab', { name: 'Dividends · 1' }).click();
		await expect.poll(rows).toBe(1);
		expect(footer()).toEqual([]);
		// The arrows move along the tabs, showing each as they reach it.
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(rows).toBe(3);
		expect(document.activeElement?.textContent?.trim()).toBe('Trades · 3');
	});

	it('marks a total of the file’s the rows don’t add up to, where the page sums the column too', async () => {
		const wrong = STATEMENT.replace('-3389.00', '-3300.00');
		await render(Viewer, {
			doc: doc(wrong, {
				name: 'activity.csv',
				auiOptions: {
					'$.tables.Trades.rows[*].Proceeds': { aggregate: 'sum' }
				}
			})
		});
		await expect.poll(footer).toEqual(['-3,300.00']);
		const marked = document.querySelector<HTMLElement>('.au-tf-differs');
		expect(marked?.textContent?.trim()).toBe('-3,300.00');
		expect(marked?.dataset.tooltip).toBe(
			t('table.statedDiffers', { sum: '-3,389.00' })
		);
	});

	it('shows markdown that takes too long to lay out as its text, the page answering meanwhile', async () => {
		// Unclosed emphasis: micromark's time grows with the square of it, well past the check's limit here.
		const text = '*a'.repeat(40_000);
		let ticks = 0;
		const ticking = setInterval(() => ticks++, 100);
		await render(Viewer, { doc: doc(text, { name: 'slow.md' }) });
		await expect
			.poll(() => warningLines('markdown-as-text'), { timeout: 8000 })
			.toEqual([
				'Shown as text: laying out this Markdown takes too long, and would freeze the page.'
			]);
		clearInterval(ticking);
		// The check ran in a worker: the page's own timer kept firing throughout.
		expect(ticks).toBeGreaterThan(10);
		expect(document.querySelector('em')).toBeNull();
	});

	it('lays out a long markdown file that reads quickly', async () => {
		const text = `# Notes\n\n${'Some *text* to read.\n\n'.repeat(1_000)}`;
		await render(Viewer, { doc: doc(text, { name: 'notes.md' }) });
		await expect
			.element(page.getByRole('heading', { name: 'Notes' }))
			.toBeVisible();
		expect(warningLines('markdown-as-text')).toEqual([]);
	});

	it('says where a CSV cut off inside its quotes leaves the rest in one cell', async () => {
		await renderShowingSource('id,fact\n1,ok\n2,"{\n  ""a"": 1,\n  ""b');
		await expect.poll(rows).toBe(2);
		expect(warningLines('unclosed-quote')).toEqual([
			t('document.unclosedQuote'),
			t('document.quoteLine', { line: '3' })
		]);
		expect(warningLines('stray-quotes')).toEqual([]);
	});

	it('a column named as something every object has shows only what the data holds', async () => {
		await render(Viewer, {
			doc: doc(
				'[{"id": 1, "name": "a"}, {"id": 2, "name": "b", "constructor": "x", "toString": "y"}]'
			)
		});
		await expect.poll(rows).toBe(2);
		expect(
			[...document.querySelectorAll('.au-table th')].map((th) =>
				th.textContent.trim()
			)
		).toEqual(expect.arrayContaining(['Constructor', 'To String']));
		expect(document.body.textContent).not.toContain('native code');
	});

	it('marks each repeated key with how many times it is written, a nested one too', async () => {
		await render(Viewer, {
			doc: doc(
				'a: 1\na: 2\nb: 1\nb: 2\nb: 3\nc: 1\ndb:\n  port: 1\n  port: 2\n',
				{
					name: 'keys.yaml'
				}
			)
		});
		const marks = () =>
			[...document.querySelectorAll<HTMLElement>('.au-repeated')].map((el) => [
				el.dataset.key,
				el.dataset.tooltip?.split('\n').at(-1)
			]);
		await expect.poll(marks).toEqual([
			['a', 'Written 2 times in this object; only the last value is shown.'],
			['b', 'Written 3 times in this object; only the last value is shown.'],
			['port', 'Written 2 times in this object; only the last value is shown.']
		]);
	});

	it('shows a document already read as it is, without reading the text', async () => {
		const value = [
			{ id: 1, name: 'a' },
			{ id: 2, name: 'b' },
			{ id: 3, name: 'c' }
		];
		const props = $state({ doc: doc('{"read from bytes', { value }) });
		await render(Viewer, props);
		await expect.poll(rows).toBe(3);
		expect(document.querySelector('[role=alert]')).toBeNull();

		props.doc = doc('{"read from bytes');
		await expect.element(page.getByRole('alert')).toBeVisible();
	});

	it('follows the light or dark it is given, and the host can update it after mounting', async () => {
		const v = mounted(doc('[{"id":1,"name":"a"}]', { colorScheme: 'dark' }));
		await expect
			.poll(() => document.documentElement.dataset.colorScheme)
			.toBe('dark');
		v.update({
			colorScheme: 'light',
			text: '[{"id":1,"name":"a"},{"id":2,"name":"b"},{"id":3,"name":"c"}]'
		});
		await expect
			.poll(() => document.documentElement.dataset.colorScheme)
			.toBe('light');
		await expect.poll(rows).toBe(3);
	});

	// The check runs in a worker: what a host hands mountViewer has to reach it as plain data.
	it("flags values that break the schema a host mounts it with, $ref'd files included", async () => {
		mounted(
			doc('[{"id":"two","total":3},{"id":3,"total":500}]', {
				schema: JSON.stringify({
					items: {
						properties: {
							id: { type: 'integer' },
							total: { $ref: 'money.json' }
						}
					}
				}),
				schemaFiles: { 'money.json': JSON.stringify({ maximum: 100 }) }
			})
		);
		const titles = () =>
			[...document.querySelectorAll<HTMLElement>('.au-td.au-invalid')].map(
				(td) => td.dataset.tooltip
			);
		await expect
			.poll(titles)
			.toEqual([
				'The schema expects a whole number here, not text.',
				'The schema expects at most 100.'
			]);
	});

	it('a Serilog log shows its fields by name, its message filled in, and takes options', async () => {
		await render(Viewer, {
			doc: doc(
				'{"@t":"2026-10-12T04:20:58Z","@mt":"Order {OrderId} shipped","OrderId":1042}\n{"@t":"2026-10-12T04:20:59Z","@mt":"Payment failed","@l":"Error"}\n',
				{
					name: 'app.clef',
					auiOptions: parseAui(
						'{ "$": { "columns": ["@t", "level", "message"] }, "level": { "filter": ["Information"] } }'
					).auiOptions
				}
			),
			host: {}
		});
		await expect.poll(rows).toBe(1);
		const texts = (selector: string) =>
			[...document.querySelectorAll(selector)].map((c) => c.textContent.trim());
		expect(texts('.au-table thead th')).toEqual(['Time', 'Level', 'Message']);
		expect(texts('.au-table tbody .au-td').slice(1)).toEqual([
			'Information',
			'Order 1042 shipped'
		]);
	});

	it('compares translation files with their comments as a Note column', async () => {
		const combined = combineFiles([
			{
				name: 'ui.en.yaml',
				text: "# The main window\napp:\n  # Tooltip on the Save button\n  save: 'Save'\n  quit: 'Quit'\n"
			},
			{
				name: 'ui.cs.yaml',
				text: "app:\n  # Informal on purpose\n  save: 'Uložit'\n"
			}
		]);
		await render(Viewer, {
			doc: doc(combined.text, {
				auiOptions: parseAui(combined.auiText!).auiOptions
			}),
			host: {}
		});
		// A group line for `app`, its two keys, and the note under the one that has one.
		await expect.poll(rows).toBe(4);
		const rowOf = (key: string) =>
			[...document.querySelectorAll('.au-table tbody tr.au-row')].find((r) =>
				r.querySelector('.au-td')?.textContent?.includes(key)
			)!;
		const headings = [...document.querySelectorAll('.au-table thead th')].map(
			(th) => th.textContent?.trim()
		);
		// The note reads under its row, so the languages keep the width.
		expect(headings).toEqual(['Key', 'English (en)', 'Czech (cs)']);
		const save = rowOf('save');
		expect(save.nextElementSibling?.classList).toContain('au-detail');
		// The files' comments differ: each one shows, named by its file.
		const both = 'en: Tooltip on the Save button\ncs: Informal on purpose';
		expect(save.nextElementSibling?.textContent?.trim()).toBe(both);
		// All of it is written there: the key has no tooltip to repeat it.
		expect(
			save.querySelector<HTMLElement>('.au-td')?.dataset.tooltip
		).toBeUndefined();
		// A key without a comment has no note line, and its missing translation is flagged.
		const quit = rowOf('quit');
		expect(
			quit.nextElementSibling?.classList.contains('au-detail') ?? false
		).toBe(false);
		expect(
			quit.querySelectorAll('.au-td')[2].querySelector('.au-missing')
		).not.toBeNull();
		// A section's comment shows on its line.
		expect(
			document.querySelector<HTMLElement>('.au-group [data-tooltip]')?.dataset
				.tooltip
		).toBe('The main window');
	});

	it("keeps a comparison's column widths as its sections open", async () => {
		const long =
			'A message long enough to want the whole width of its column. '.repeat(3);
		const file = (lang: string) => ({
			name: `ui.${lang}.yaml`,
			text: `short:\n  a: 'A'\n  b: 'B'\nlong:\n  a: '${long}'\n  b: '${long}'\n`
		});
		const combined = combineFiles([file('en'), file('cs')]);
		await render(Viewer, {
			doc: doc(combined.text, {
				auiOptions: parseAui(combined.auiText!).auiOptions
			}),
			host: {}
		});
		// Nothing differs, so both sections start closed.
		await expect.poll(rows).toBe(2);
		const widths = () =>
			[...document.querySelectorAll('.au-table thead th')].map((th) =>
				Math.round(th.getBoundingClientRect().width)
			);
		const closed = widths();
		// The count is the data's, not what's open.
		const count = page.getByText(
			t('table.itemsInGroups', {
				count: 4,
				n: '4',
				groupCount: 2,
				groups: '2'
			}),
			{ exact: true }
		);
		await expect.element(count).toBeVisible();
		await page.getByRole('button', { name: /^long/ }).click();
		await expect.poll(rows).toBe(4);
		expect(widths()).toEqual(closed);
		await expect.element(count).toBeVisible();
		// The languages share what the key leaves.
		expect(closed[1]).toBe(closed[2]);
		expect(closed[0]).toBeLessThan(closed[1]);
	});

	it('scrolls a comparison too wide for a phone sideways, its rows and section names with it', async () => {
		const before = [window.innerWidth, window.innerHeight] as const;
		await page.viewport(412, 900);
		try {
			const file = (lang: string) => ({
				name: `ui.${lang}.yaml`,
				text: `common:\n  save: 'Save'\n  quit: 'Quit'\n`
			});
			const combined = combineFiles(['en', 'cs', 'sk', 'uk'].map(file));
			await render(Viewer, {
				doc: doc(combined.text, {
					auiOptions: parseAui(combined.auiText!).auiOptions
				}),
				host: {}
			});
			await expect.poll(rows).toBe(1);
			const box = document.querySelector<HTMLElement>('.au-table-box')!;
			const table = box.querySelector('table')!;
			// Each language keeps room to be read, so the table outgrows the box…
			const languages = [...table.querySelectorAll('thead th')].slice(1);
			for (const th of languages)
				expect(th.getBoundingClientRect().width).toBeGreaterThanOrEqual(160);
			// …and what scrolls is the table, rows included, not headings spilling past it.
			expect(box.scrollWidth).toBe(table.offsetWidth);
			const row = table.querySelector('tbody tr')!;
			expect(row.getBoundingClientRect().width).toBe(
				table.getBoundingClientRect().width
			);
			// Scrolled to the end, the section's name stays in view.
			box.scrollLeft = box.scrollWidth;
			const name = page.getByRole('button', { name: /^common/ });
			await expect
				.poll(
					() =>
						name.element().getBoundingClientRect().left
						- box.getBoundingClientRect().left
				)
				.toBeLessThan(40);
		} finally {
			await page.viewport(...before);
		}
	});

	it('keeps a wide table inside its own box: the page in a side panel never scrolls sideways', async () => {
		const before = [window.innerWidth, window.innerHeight] as const;
		await page.viewport(900, 900);
		try {
			// Booleans in every column: a check mark's hidden screen-reader text is absolutely
			// positioned, and in the far columns it widened the page past the table's scroll box.
			const wide = Array.from({ length: 30 }, (_, i) =>
				Object.fromEntries(
					Array.from({ length: 40 }, (_, c) => [`flag${c}`, (i + c) % 3 === 0])
				)
			);
			await render(Viewer, { doc: doc(JSON.stringify(wide)), host: {} });
			await expect.poll(rows).toBeGreaterThan(0);
			const limit = document.documentElement.clientWidth;
			// The outermost elements past the edge: where the page's extra width comes from.
			const past = [...document.querySelectorAll('.au-root *')]
				.filter((el) => {
					const b = el.getBoundingClientRect();
					const parent = el.parentElement!.getBoundingClientRect();
					return (
						b.width > 0 && b.right > limit + 1 && parent.right <= limit + 1
					);
				})
				.map((el) => `${el.tagName.toLowerCase()}.${String(el.className)}`);
			expect(
				document.documentElement.scrollWidth,
				`past the edge: ${past.slice(0, 10).join(', ')}`
			).toBeLessThanOrEqual(limit + 1);
		} finally {
			await page.viewport(...before);
		}
	});

	it('shows a detail column on a line under each row, and back as a column from its menu', async () => {
		const issues = [
			{
				id: 1,
				title: 'Login fails',
				body: 'After the update the login form spins forever.'
			},
			// Enough rows for the table to offer search. An empty list or object shows no line.
			...[[], {}, '', '', ''].map((body, i) => ({
				id: i + 2,
				title: `Typo ${i + 2}`,
				body
			}))
		];
		await render(Viewer, {
			doc: doc(JSON.stringify(issues), {
				auiOptions: { body: { detail: true } }
			}),
			host: {}
		});
		// Six rows, and the detail line of the one with a body.
		await expect.poll(rows).toBe(7);
		const headings = () =>
			[...document.querySelectorAll('.au-table thead th')].map((th) =>
				th.textContent?.trim()
			);
		expect(headings()).toEqual(['ID', 'Title']);
		const detail = document.querySelector('.au-detail')!;
		expect(detail.textContent?.trim()).toBe(
			'After the update the login form spins forever.'
		);
		expect(detail.previousElementSibling?.classList).toContain('au-has-detail');

		// Search still reads it: the row and its detail line are what's left.
		await page.getByRole('button', { name: t('table.searchItems') }).click();
		await userEvent.keyboard('spins');
		await expect.poll(rows).toBe(2);
		await userEvent.keyboard('{Escape}');
		await expect.poll(rows).toBe(7);

		// Its column's menu opens from the line, and turns it back into a column.
		const line = detail.querySelector('[data-key="body"]')!;
		rightClick(line);
		await page
			.getByRole('menuitemcheckbox', { name: t('menu.detail') })
			.click();
		await expect.poll(headings).toEqual(['ID', 'Title', 'Body']);
		expect(document.querySelector('.au-detail')).toBeNull();
	});

	it("shows a YAML file's comments as the descriptions of the keys below them", async () => {
		const yaml = `# Shop settings
shop:
  # Shown on invoices
  name: Northwind
  currency: EUR # ISO 4217
orders:
  - id: 1
    # Gross, with VAT
    amount: 12.5
  - id: 2
    amount: 7
`;
		await render(Viewer, {
			doc: doc(yaml, { name: 'shop.yaml' }),
			host: {}
		});
		await expect.poll(rows).toBe(2);
		expect(tooltipOf('Name')).toBe('Shown on invoices');
		expect(tooltipOf('Currency')).toBe('ISO 4217');
		expect(
			heading('Amount').querySelector<HTMLElement>('[data-tooltip]')?.dataset
				.tooltip
		).toMatch(/^Gross, with VAT/);
	});

	it("ends with the product's name, the host's own line, or none, as a valid license key allows", async () => {
		const signer = await testSigner();
		checkKeysWith(signer.publicKey);
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		onTestFinished(() => {
			checkKeysWith(undefined);
			warn.mockRestore();
		});
		const line = () => document.querySelector<HTMLElement>('.au-brand');
		const text = () => line()?.textContent?.trim();
		const viewer = mounted(doc(CSV));
		await expect.poll(rows).toBe(3);
		expect(text()).toBe('Arbitrary UI');
		expect(line()?.querySelector('a')?.href).toMatch(/^https:\/\//);

		// Without a key, the host's line, none, or a licensee it names change nothing, and say so.
		viewer.update({ brand: { text: 'Acme Inspector' }, licensee: 'Acme Inc.' });
		await expect.poll(() => warn.mock.calls.length).toBe(1);
		expect(warn.mock.calls[0][0]).toContain('mountViewer');
		viewer.update({ brand: false });
		await expect.poll(() => warn.mock.calls.length).toBe(2);
		expect(text()).toBe('Arbitrary UI');

		const key = await signedKey(
			{ ...ACME, expires: '2999-12-31' },
			signer.pair.privateKey
		);
		viewer.update({ brand: undefined, licenseKey: key });
		await expect.poll(text).toBe('Arbitrary UI · Acme Inc.');

		viewer.update({ brand: { text: 'Acme Inspector' } });
		await expect.poll(text).toBe('Acme Inspector');
		expect(line()?.querySelector('a')).toBeNull();

		viewer.update({ brand: false });
		await expect.poll(line).toBeNull();
	});

	it('mounts no credit line and warns of nothing for a host built in this repository', async () => {
		const { warn, target } = brandTrial((t) => mountOwnViewer(t, doc(CSV)));
		await expect.poll(rows).toBe(3);
		expect(target.querySelector('.au-brand')).toBeNull();
		expect(warn).not.toHaveBeenCalled();
	});

	it('mountViewer keeps the product line for brand false without a key, and says why', async () => {
		const { warn, target } = brandTrial((t) =>
			mountViewer(t, doc(CSV, { brand: false }))
		);
		await expect.poll(rows).toBe(3);
		expect(target.querySelector('.au-brand')?.textContent?.trim()).toBe(
			'Arbitrary UI'
		);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('mountViewer');
	});

	// A heading's text is its sort button's, and browsers keep buttons out of text-transform.
	it("applies the file's CSS to a heading's text: upper case, as the CSS tab's example sets", async () => {
		await render(Viewer, {
			doc: doc(CSV, { css: '.au-th { text-transform: uppercase; }' }),
			host: {}
		});
		await expect.poll(rows).toBe(3);
		expect(heading('Price').innerText.trim()).toBe('PRICE');
	});

	it('says when the document holds only the first items of its file, and Read all asks the host for the rest', async () => {
		const readWhole = vi.fn();
		await render(Viewer, {
			doc: doc('', {
				value: SKUS,
				part: { shown: 5000, total: 3_000_000 },
				readWhole
			})
		});
		await expect
			.element(page.getByText('Showing the first 5,000 of 3,000,000 items.'))
			.toBeVisible();
		await page.getByRole('button', { name: t('app.readAll') }).click();
		expect(readWhole).toHaveBeenCalledOnce();
	});

	it('shows cells the way their file formats each, and fades what was hidden in it', async () => {
		await render(Viewer, {
			doc: doc('', {
				value: {
					Results: [
						{ Item: 'Sales', FY25: 79_195_000_000 },
						{ Item: 'Growth', FY25: 0.067 }
					]
				},
				fileOptions: {
					'$.Results': {
						cellLooks: {
							looks: [
								{ format: 'number', decimals: 0, look: { times: 1e-6 } },
								{
									format: 'percent',
									sourceUnit: 'fraction',
									decimals: 1,
									look: { hidden: true }
								}
							],
							patterns: [{ FY25: 0 }, { FY25: 1 }],
							rows: [
								[0, 1],
								[1, 1]
							]
						}
					}
				}
			})
		});
		await expect
			.element(page.getByText('79,195', { exact: true }))
			.toBeVisible();
		const faded = page.getByText('6.7%', { exact: true });
		await expect.element(faded).toBeVisible();
		expect(faded.element().closest('.au-hidden-in-file')).not.toBeNull();
	});

	it('says in one notice what of a workbook is not shown, and what was hidden', async () => {
		await render(Viewer, {
			doc: doc('', {
				value: SKUS,
				leftOut: {
					sheets: [{ name: 'By month', kind: 'chart' }],
					comments: 2,
					hidden: { columns: 1 }
				}
			})
		});
		await expect
			.element(page.getByText('Not shown from this workbook:'))
			.toBeVisible();
		await expect.element(page.getByText('“By month” (a chart)')).toBeVisible();
		await expect
			.element(page.getByText('Hidden in Excel, shown here: 1 column.'))
			.toBeVisible();
	});

	it('says so without Read all where the host can’t read the rest', async () => {
		await render(Viewer, {
			doc: doc('', { value: SKUS, part: { shown: 5000, total: 3_000_000 } })
		});
		await expect.poll(rows).toBe(3);
		expect(
			page.getByText('Showing the first 5,000 of 3,000,000 items.').elements()
		).toHaveLength(1);
		expect(
			page.getByRole('button', { name: t('app.readAll') }).elements()
		).toHaveLength(0);
	});

	it('holds a table change for the View button until asked; Always save writes it and says so for every file', async () => {
		const saveView = vi.fn();
		const viewStatus = new ViewStatus();
		await render(Viewer, {
			doc: doc(CSV, { saveView }),
			host: { viewStatus }
		});
		await expect.poll(rows).toBe(3);
		await userEvent.click(heading('Price').querySelector('button')!);
		await expect.poll(() => viewStatus.unsaved).toBe(true);
		expect(saveView).not.toHaveBeenCalled();
		viewStatus.always!();
		expect(saveView).toHaveBeenCalledOnce();
		expect(saveView.mock.calls[0][0]).not.toEqual([]);
		expect(saveView.mock.calls[0][1]).toBe(true);
	});

	it('writes a table change into the options without asking once the reader chose so', async () => {
		const saveView = vi.fn();
		await render(Viewer, { doc: doc(CSV, { saveView, savesView: true }) });
		await expect.poll(rows).toBe(3);
		await userEvent.click(heading('Price').querySelector('button')!);
		await expect.poll(() => saveView.mock.calls.length).toBe(1);
		expect(saveView.mock.calls[0][0]).not.toEqual([]);
		expect(saveView.mock.calls[0][1]).toBeUndefined();
		// The host can tell it from a click.
		expect(saveView.mock.calls[0][2]).toBe(true);
	});

	it('names what the files beside the data say wrong above the document, while the host says so', async () => {
		const wrong = [
			{ name: 'orders.aui.json', error: 'unknown option "lable".' }
		];
		const viewer = mounted(doc(CSV, { fileProblems: wrong }));
		await expect.poll(rows).toBe(3);
		expect(document.querySelector('.banner.warn')?.textContent.trim()).toBe(
			'orders.aui.json: unknown option "lable".'
		);
		viewer.update({ fileProblems: [] });
		await expect.poll(() => document.querySelector('.banner.warn')).toBeNull();
	});
});
