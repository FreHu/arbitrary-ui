import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { dragSideways, auiOf, show, text } from '../table-testing';

// Holds a page as Playwright's ariaSnapshot() writes it: in a run's steps, one per row.
const snapshot = `- banner:
  - link "Home":
    - /url: https://example.com/
- main:
  - heading "Orders" [level=1]
  - checkbox "Express only" [checked]
  - paragraph: Showing 20 of 120 orders.`;

describe('an ARIA snapshot in a cell', () => {
	it('reads as its headings and size; opened, as an outline', async () => {
		await show([
			{ step: 1, aria_snapshot: snapshot },
			{ step: 2, aria_snapshot: null }
		]);
		expect(text()).toContain('Orders ARIA · 6 NODES');
		expect(text()).not.toContain('[level=1]');

		await page.getByRole('button', { name: /in full, below/ }).click();
		const tree = document.querySelector('.au-aria-tree')!;
		// In the row below, across the table, not squeezed into its column.
		expect(tree.closest('td')!.colSpan).toBeGreaterThan(1);
		const lines = [...tree.querySelectorAll('.au-aria-line')].map((d) =>
			d.textContent?.replace(/\s+/g, ' ').trim()
		);
		expect(lines).toEqual([
			'banner',
			'link Home',
			'main',
			'heading Orders level=1',
			'checkbox Express only checked',
			'paragraph Showing 20 of 120 orders.'
		]);
		expect(tree.querySelector('a')?.getAttribute('href')).toBe(
			'https://example.com/'
		);
	});
});

describe('a path or an ID too wide for its column', () => {
	const guid = '3f2a8c4e-91b7-4d2e-a6f0-5c1d9e41ab07';
	const file = '/srv/exports/2026/orders-november.csv';

	it('loses its middle, keeping its end, and only when it doesn’t fit', async () => {
		await show([
			{
				ref: guid,
				file,
				note: 'Picked up at the depot after two attempts.'
			},
			{
				ref: guid.replace('3f', '7c'),
				file,
				note: 'Left with a neighbour.'
			}
		]);
		/** Reads what shows: the value, and its end when that's repeated beside it. */
		const shown = () =>
			[...document.querySelectorAll<HTMLElement>('.au-ellipsis')]
				.slice(0, 2)
				.map((m) => {
					const after = getComputedStyle(m, '::after');
					return {
						// All of it is text in the page, once; the repeated end isn't.
						whole: m.textContent?.trim(),
						end:
							after.content === 'none' || after.display === 'none'
								? ''
								: m.dataset.end,
						tooltip: m.dataset.tooltip ?? ''
					};
				});
		await expect.poll(shown).toEqual([
			{
				whole: guid,
				end: '',
				tooltip: ''
			},
			{
				whole: file,
				end: '',
				tooltip: ''
			}
		]);

		// The reader drags the ID's column narrower.
		const grip = document.querySelector('thead th[data-key="ref"] .au-resize')!;
		dragSideways(grip, -150);
		await expect.poll(shown).toEqual([
			{
				whole: guid,
				end: '41ab07',
				tooltip: guid
			},
			{
				whole: file,
				end: '',
				tooltip: ''
			}
		]);
		const m = document.querySelector<HTMLElement>('.au-ellipsis')!;
		expect(m.getBoundingClientRect().height).toBeLessThan(30);

		// Fitted to its content again, the whole ID shows.
		grip.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await expect
			.poll(() => shown()[0])
			.toEqual({
				whole: guid,
				end: '',
				tooltip: ''
			});
	});

	it('puts the "…" where the ellipsis option says, whatever the value looks like', async () => {
		await show(
			[
				{
					code: 'ACME-NORTH-WAREHOUSE-RETURNS',
					ref: guid,
					note: 'Picked up at the depot after two attempts.'
				},
				{
					code: 'ACME-SOUTH',
					ref: guid,
					note: 'Left with a neighbour.'
				}
			],
			auiOf(
				'{"code": {"ellipsis": "middle"}, "ref": {"ellipsis": "none"}, "note": {"ellipsis": "end"}}'
			)
		);
		const cell = (key: string) => {
			const i = [...document.querySelectorAll('thead th')].findIndex(
				(th) => th.getAttribute('data-key') === key
			);
			return document.querySelector('tbody tr')!.children[i];
		};
		// A code without digits keeps its end; the note its start.
		expect(
			cell('code').querySelector('.au-ellipsis')?.getAttribute('data-end')
		).toBe('ETURNS');
		const note = cell('note').querySelector('.au-ellipsis');
		expect(note).toBeTruthy();
		expect(note!.hasAttribute('data-end')).toBe(false);
		// The GUID wraps as text does, whole.
		expect(cell('ref').querySelector('.au-ellipsis')).toBeNull();
		expect(cell('ref').textContent?.trim()).toBe(guid);
	});
});

describe('a long address in a cell', () => {
	it("keeps its end, the record's own part, where a column of them start the same", async () => {
		const at = (id: number) =>
			`https://services.odata.org/V2/Northwind/Northwind.svc/Orders(${id})`;
		await show([
			{ id: at(10248), customer: 'VINET' },
			{ id: at(10249), customer: 'TOMSP' }
		]);
		const link = document.querySelector<HTMLAnchorElement>('a.au-link')!;
		// The table has room: the whole address shows.
		await expect.poll(() => link.hasAttribute('data-overflowing')).toBe(false);
		// The reader drags its column narrower.
		dragSideways(
			document.querySelector('thead th[data-key="id"] .au-resize')!,
			-250
		);
		await expect.poll(() => link.hasAttribute('data-overflowing')).toBe(true);
		expect(link.dataset.end).toBe('/Orders(10248)');
		expect(getComputedStyle(link, '::after').content).toContain(
			'Orders(10248)'
		);
		// Still the whole link, and its whole address once, in the page and its tooltip.
		expect(link.href).toBe(at(10248));
		expect(link.textContent?.trim()).toBe(
			'services.odata.org/V2/Northwind/Northwind.svc/Orders(10248)'
		);
		expect(link.dataset.tooltip).toBe(at(10248));
	});

	it('takes the room the table has, written whole however long', async () => {
		const blog = (slug: string) => `https://www.example.com/blog/${slug}`;
		const long = blog(
			'best-linkedin-revenue-attribution-tools-for-b2b-marketing-teams'
		);
		await show([
			{ title: 'Attribution', url: long, visits: 1203 },
			{ title: 'Pipeline', url: blog('pipeline-reports'), visits: 877 }
		]);
		const link = document.querySelector<HTMLAnchorElement>('a.au-link')!;
		await expect.poll(() => link.textContent?.trim()).toBe(long.slice(8));
		const cut = link.querySelector('.cut-text')!;
		// Not cut: its text fits the box it shows in.
		await expect.poll(() => cut.scrollWidth <= cut.clientWidth + 1).toBe(true);
		expect(link.hasAttribute('data-overflowing')).toBe(false);
	});
});

describe('long text in a cell', () => {
	const thinking = `${'The page has a search box and a cart. '.repeat(20)}Done.`;

	it('shows two lines, and all of it in the row below', async () => {
		await show([
			{
				step: 1,
				thinking,
				tool: 'navigate'
			},
			{
				step: 2,
				thinking: 'Short.',
				tool: 'click'
			}
		]);
		const cell = page.getByRole('button', {
			name: /search box.*in full, below/
		});
		expect(
			cell.element().closest('.au-td')!.querySelector('.lines-2')
		).toBeTruthy();

		await cell.click();
		const below = [...document.querySelectorAll('td[colspan] .au-text')];
		expect(below.map((e) => e.textContent?.trim())).toEqual([thinking]);
		await cell.click();
		expect(document.querySelectorAll('td[colspan]')).toHaveLength(0);
	});

	it('short text stays in its column', async () => {
		await show([
			{ step: 1, note: 'A sentence that fits, more or less, in a column.' },
			{ step: 2, note: 'Another.' }
		]);
		expect(document.querySelectorAll('[data-cut]')).toHaveLength(0);
	});
});

describe('markdown in a cell', () => {
	const notes = [
		'| Year | Dividend |',
		'| ---- | -------: |',
		'| 2023 | 0.15 USD |',
		'| 2024 | 1.86 USD |',
		'| 2025 | 0.90 USD |',
		'',
		'_Paid to the registered address._'
	].join('\n');

	it('closed, reads as its text with each table as a caption; opened, as written', async () => {
		await show(
			[
				{ id: 'a1', notes },
				{ id: 'b2', notes: 'Held directly.' }
			],
			{ notes: { format: 'markdown' } }
		);
		const cell = page.getByRole('button', { name: /in full, below/ });
		const glimpse = cell.element().closest('.au-td')!;
		expect(glimpse.textContent?.trim()).toBe(
			'[Table · 3 rows]\nPaid to the registered address.'
		);
		expect(glimpse.textContent).not.toContain('|');

		await cell.click();
		const below = document.querySelector('td[colspan] .au-markdown')!;
		// The heading's row and three of data.
		expect(below.querySelectorAll('tr')).toHaveLength(4);
	});
});
