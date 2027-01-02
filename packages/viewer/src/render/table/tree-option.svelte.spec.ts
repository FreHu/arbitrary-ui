import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { menuLines, rightClick, show } from '../table-testing';

const files = [
	{ path: 'docs/guide/setup.md', size: 10 },
	{ path: 'docs/guide/usage.md', size: 20 },
	{ path: 'docs/notes.md', size: 30 },
	{ path: 'README.md', size: 40 }
];
/** Holds enough rows for the table to show its toolbar, which a small table goes without. */
const many = [
	...files,
	...['a', 'b', 'c'].map((n, i) => ({ path: `src/lib/${n}.ts`, size: i }))
];
const opened = [] as string[];
const tree = {
	$: { tree: columnKey('path') },
	path: { link: 'path' }
};

/** Lists the group lines' labels, in order. */
const groups = () =>
	[...document.querySelectorAll('.au-group .group-label')].map((g) =>
		g.textContent?.trim()
	);

describe('a tree option', () => {
	it('nests the rows by their paths, each folder shut until opened, each row named by its last segment and linked by the whole path', async () => {
		await show(files, tree, undefined, {
			openLink: (href) => {
				opened.push(href);
				return { opened: true };
			}
		});
		expect(groups()).toEqual(['docs']);
		await expect
			.element(page.getByRole('link', { name: 'README.md' }))
			.toBeVisible();
		await page.getByRole('button', { name: /docs/ }).click();
		expect(groups()).toEqual(['docs', 'guide']);
		await expect
			.element(page.getByRole('link', { name: 'notes.md' }))
			.toBeVisible();
		await page.getByRole('button', { name: /guide/ }).click();
		await page.getByRole('link', { name: 'setup.md' }).click();
		expect(opened.at(-1)).toBe('docs/guide/setup.md');
	});

	it('starts open when the host asks and the tree is small, the item the host has open marked', async () => {
		await show(files, tree, undefined, { treeOpen: true, openRow: '0' });
		expect(groups()).toEqual(['docs', 'guide']);
		const current = document.querySelector('tr[aria-current="true"]');
		expect(current?.classList.contains('au-open')).toBe(true);
		expect(current?.textContent).toContain('setup.md');
	});

	it('a group line totals its own rows under each column the table totals', async () => {
		const subtotal = (label: string) =>
			[...document.querySelectorAll('tr.au-group')]
				.find(
					(tr) =>
						tr.querySelector('.group-label')?.textContent?.trim() === label
				)
				?.querySelector('[data-key="size"]')
				?.textContent?.trim();
		await show(files, {
			...tree,
			size: { aggregate: 'sum' }
		});
		// docs: setup 10, usage 20, notes 30; its guide folder: 30.
		await expect.poll(() => subtotal('docs')).toBe('60');
		await page.getByRole('button', { name: /docs/ }).click();
		await expect.poll(() => subtotal('guide')).toBe('30');
		await expect
			.element(page.getByText('100', { exact: true }).last())
			.toBeVisible();
	});

	it('sorted by a column it totals, each level ranks its groups by their totals beside its rows', async () => {
		await show(files, {
			...tree,
			size: { aggregate: 'sum' },
			$: { ...tree.$, sort: [{ by: columnKey('size'), dir: 'desc' }] }
		});
		// A small table has no toolbar: its folders open by a click.
		await page.getByRole('button', { name: /docs/ }).click();
		await page.getByRole('button', { name: /guide/ }).click();
		const lines = () =>
			[...document.querySelectorAll('.au-table tbody tr')].map(
				(tr) =>
					tr.querySelector('.group-label')?.textContent?.trim()
					?? tr.querySelector('a')?.textContent?.trim()
			);
		// docs (60) above README (40); in docs, notes.md (30) and guide (30) tie and stay as they
		// came, then guide's files, 20 and 10.
		await expect
			.poll(lines)
			.toEqual([
				'docs',
				'notes.md',
				'guide',
				'usage.md',
				'setup.md',
				'README.md'
			]);
	});

	it('draws the tree as a treemap of what it sums: a group opens on a click, the path goes back up', async () => {
		// More than a small table, so the toolbar shows.
		const sized = [
			...files,
			{ path: 'src/a.ts', size: 50 },
			{ path: 'src/b.ts', size: 25 }
		];
		await show(sized, {
			...tree,
			size: { aggregate: 'sum' },
			$: { ...tree.$, chart: 'treemap' }
		});
		const figure = () => document.querySelector('figure.au-treemap');
		const outer = () =>
			[...(figure()?.querySelectorAll('.cell:not(.inner)') ?? [])].map(
				// The name alone: a group's strip goes on with its amount.
				(g) => g.querySelector('.name')?.firstChild?.textContent?.trim() ?? ''
			);
		// src 75, docs 60, README 40: the biggest first; the groups hold their own cells.
		await expect.poll(outer).toEqual(['src', 'docs', 'README.md']);
		expect(figure()!.querySelectorAll('.cell.inner').length).toBe(4);
		// The sum shows as the totals row's icon; its character stays for what takes the title as text.
		const title = figure()!.querySelector('.chart-title')!;
		expect(title.textContent).toBe('∑ Size');
		expect(title.querySelector('svg')).toBeTruthy();
		expect(title.querySelector('.sr-only')?.textContent).toBe('∑');

		// By the keyboard, as by a click: Enter on the group's rectangle.
		page.getByRole('button', { name: 'Open “docs”' }).element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(outer).toEqual(['guide', 'notes.md']);
		const trail = () =>
			[...figure()!.querySelectorAll('nav button')].map((b) => b.textContent);
		expect(trail()).toEqual(['All', 'docs']);
		await page.getByRole('button', { name: 'All', exact: true }).click();
		await expect.poll(outer).toEqual(['src', 'docs', 'README.md']);

		// Its line in the toolbar's Chart menu, checked while it shows, closes it and opens it again.
		const pick = async () => {
			await page.getByRole('button', { name: 'Chart', exact: true }).click();
			await page
				.getByRole('menuitemcheckbox', { name: 'Treemap', exact: true })
				.click();
		};
		expect(
			page.getByRole('button', { name: 'Treemap', exact: true }).elements()
		).toEqual([]);
		await pick();
		await expect.poll(figure).toBeNull();
		await pick();
		await expect.poll(figure).toBeTruthy();
	});

	it('offers Chart on a tree whose only chart is the treemap', async () => {
		// Years are summed, but are no amounts to plot.
		const dated = many.map((f, i) => ({ path: f.path, year: 2000 + i }));
		await show(dated, { ...tree, year: { aggregate: 'sum' } });
		await page.getByRole('button', { name: 'Chart', exact: true }).click();
		expect(menuLines()).toEqual(['Treemap']);
	});

	it('a group line of a table that totals nothing is its name alone', async () => {
		await show(files, tree);
		await expect.poll(() => document.querySelector('tr.au-group')).toBeTruthy();
		expect(document.querySelector('tr.au-group .au-subtotal')).toBeNull();
	});

	it('the toolbar opens and closes the whole tree, whose top level has no line to right-click', async () => {
		await show(many, tree);
		await expect.poll(groups).toEqual(['docs', 'src › lib']);
		await page.getByRole('button', { name: 'Expand all', exact: true }).click();
		await expect.poll(groups).toEqual(['docs', 'guide', 'src › lib']);
		await expect
			.element(page.getByRole('link', { name: 'setup.md' }))
			.toBeVisible();
		await page
			.getByRole('button', { name: 'Collapse all', exact: true })
			.click();
		await expect.poll(groups).toEqual(['docs', 'src › lib']);
		expect(page.getByRole('link', { name: 'a.ts' }).query()).toBeNull();
		// Flat, there is nothing to open or close.
		await page.getByRole('button', { name: 'Flat', exact: true }).click();
		expect(
			page.getByRole('button', { name: 'Expand all', exact: true }).query()
		).toBeNull();
	});

	it('under a host’s own modes (a folder’s Tree and Flat), no Flat button of its own; the tree still opens and closes', async () => {
		await show(many, tree, undefined, {
			tableTools: createRawSnippet(() => ({
				render: () => '<span>host modes</span>'
			}))
		});
		await expect.element(page.getByText('host modes')).toBeVisible();
		expect(
			page.getByRole('button', { name: 'Flat', exact: true }).query()
		).toBeNull();
		await page.getByRole('button', { name: 'Expand all', exact: true }).click();
		await expect.poll(groups).toEqual(['docs', 'guide', 'src › lib']);
	});

	it('a path ending in a slash is a folder line with nothing to open, named and counted as the others', async () => {
		await show([...files, { path: 'drafts/' }, { path: 'docs/old/' }], tree);
		await expect.poll(groups).toEqual(['docs', 'drafts']);
		const line = (name: string) =>
			[...document.querySelectorAll<HTMLElement>('tr.au-group')].find(
				(tr) => tr.querySelector('.group-label')?.textContent?.trim() === name
			)!;
		const drafts = line('drafts').querySelector('.group-toggle')!;
		expect(drafts.hasAttribute('aria-expanded')).toBe(false);
		expect(drafts.textContent).toContain('0 items');
		(drafts as HTMLElement).click();
		await expect.poll(groups).toEqual(['docs', 'drafts']);
		(line('docs').querySelector('.group-toggle') as HTMLElement).click();
		await expect.poll(groups).toEqual(['docs', 'guide', 'old', 'drafts']);
	});

	it('Expand all opens 32 levels, no deeper: nobody reads further, and opening it all could freeze the page', async () => {
		// A file at every level, so no folder is merged with the one inside it.
		const deep = Array.from({ length: 40 }, (_, level) => ({
			path: `${Array.from({ length: level + 1 }, (_, i) => `d${i}`).join('/')}/f.md`,
			size: level
		}));
		await show(deep, tree);
		await expect.poll(() => groups().length).toBe(1);
		await page.getByRole('button', { name: 'Expand all', exact: true }).click();
		// The 32 groups opened, and the closed one inside the deepest of them.
		await expect.poll(() => groups().length).toBe(33);
		await page
			.getByRole('button', { name: 'Collapse all', exact: true })
			.click();
		await expect.poll(() => groups().length).toBe(1);
	});

	it('a group line’s right-click menu: the host’s commands on it, then opening or closing all below', async () => {
		const asked: string[][] = [];
		const ran: string[] = [];
		await show(files, tree, undefined, {
			groupCommands: (_table: unknown, segments: string[]) => {
				asked.push(segments);
				return [{ label: 'Open', run: () => ran.push(segments.join('/')) }];
			}
		});
		const line = (label: string) =>
			[...document.querySelectorAll('tr.au-group')].find(
				(tr) => tr.querySelector('.group-label')?.textContent?.trim() === label
			)!;
		rightClick(line('docs'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()).toEqual(['Open', '—', 'Expand all', 'Collapse all']);
		expect(asked.at(-1)).toEqual(['docs']);

		await page.getByRole('menuitem', { name: 'Expand all' }).click();
		await expect.poll(groups).toEqual(['docs', 'guide']);
		await expect
			.element(page.getByRole('link', { name: 'setup.md' }))
			.toBeVisible();

		rightClick(line('guide'));
		await page.getByRole('menuitem', { name: 'Open' }).click();
		expect(ran).toEqual(['docs/guide']);

		rightClick(line('docs'));
		await page.getByRole('menuitem', { name: 'Collapse all' }).click();
		await expect.poll(groups).toEqual(['docs']);
		// Opened again by a click, what was below stays closed.
		await page.getByRole('button', { name: /docs/ }).click();
		await expect.poll(groups).toEqual(['docs', 'guide']);
		expect(page.getByRole('link', { name: 'setup.md' }).query()).toBeNull();
	});
});

describe('the keyboard in a tree', () => {
	const focused = () =>
		document.activeElement
			?.closest('tr')
			?.textContent?.replace(/\s+/g, ' ')
			.trim();

	it('Up and Down move between lines, Right opens a group then steps in, Left steps out then closes', async () => {
		await show(files, tree);
		const docs = page.getByRole('button', { name: /docs/ });
		await expect.element(docs).toBeVisible();
		(docs.element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowDown}');
		expect(focused()).toMatch(/^README\.md/);
		await userEvent.keyboard('{ArrowUp}');
		expect(docs.element().getAttribute('aria-expanded')).toBe('false');
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(groups).toEqual(['docs', 'guide']);
		await userEvent.keyboard('{ArrowRight}');
		expect(focused()).toMatch(/^guide/);
		await userEvent.keyboard('{ArrowLeft}');
		expect(focused()).toMatch(/^docs/);
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(groups).toEqual(['docs']);
	});

	it('Left and Right move between the toolbar’s buttons, round its ends', async () => {
		await show(many, tree);
		const buttons = [
			...document.querySelectorAll<HTMLButtonElement>(
				'.au-table-toolbar button:not(:disabled)'
			)
		].filter((b) => b.getClientRects().length > 0);
		buttons[0].focus();
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(buttons[1]);
		await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
		expect(document.activeElement).toBe(buttons.at(-1));
	});
});

describe('the keyboard in a flat table', () => {
	it('Up and Down move between the rows’ links', async () => {
		await show(files, { path: { link: 'path' } });
		const link = (name: string) => page.getByRole('link', { name });
		await expect.element(link('docs/guide/setup.md')).toBeVisible();
		(link('docs/guide/setup.md').element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowDown}');
		expect(document.activeElement).toBe(link('docs/guide/usage.md').element());
		await userEvent.keyboard('{End}{ArrowUp}');
		expect(document.activeElement).toBe(link('docs/notes.md').element());
	});
});

describe('the keyboard in a table with nothing to focus in its rows', () => {
	it('the table takes the focus, and the arrows move a cursor row without picking it', async () => {
		await show(files);
		const grid = document.querySelector<HTMLElement>('table.au-table')!;
		grid.focus();
		const cursor = () =>
			document
				.querySelector('tr.au-active')
				?.textContent?.replace(/\s+/g, ' ')
				.trim();
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(cursor).toMatch(/setup\.md/);
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(cursor).toMatch(/usage\.md/);
		await userEvent.keyboard('{End}');
		await expect.poll(cursor).toMatch(/README\.md/);
		expect(document.querySelectorAll('tr.au-selected')).toHaveLength(0);
		expect(grid.getAttribute('aria-activedescendant')).toBeTruthy();
		grid.blur();
		await expect.poll(cursor).toBeUndefined();
	});

	it('opens the folders above a row a search goes to, and brings it into view', async () => {
		const { rerender } = await show(files, tree);
		expect(groups()).toEqual(['docs']);
		// setup.md, under docs › guide, both shut.
		await rerender({ reveal: { path: [0, 'path'], seq: 1 } });
		await expect
			.element(page.getByRole('link', { name: 'setup.md' }))
			.toBeVisible();
		expect(groups()).toEqual(['docs', 'guide']);
		// The value itself, scrolled to and flashed: the host named it, so values carry their paths.
		await expect
			.poll(
				() => document.querySelector<HTMLElement>('.au-flash')?.dataset.path
			)
			.toBe('[0,"path"]');
	});
});
