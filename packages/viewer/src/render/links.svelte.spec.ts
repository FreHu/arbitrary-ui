import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { ValueEditing } from './context';
import Preview from './Preview.svelte';
import { renderView, show, table } from './table-testing';

/** Reads the links in a column's cells, by heading. */
function links(column: string): (HTMLAnchorElement | null)[] {
	const ths = [...table().querySelectorAll('thead th')];
	const i = ths.findIndex((t) => t.textContent?.trim().startsWith(column));
	if (i < 0) throw new Error(`no heading "${column}"`);
	return [...table().querySelectorAll('tbody tr')].map((tr) =>
		tr.children[i].querySelector('a')
	);
}

/** Stands for a host that can write values: a text is drawn to be changed, and whatever else is asked has no answer. */
const EDITING = new Proxy({} as ValueEditing, {
	get: (_, asked) => asked === 'on' || (() => undefined)
});

describe('values that link somewhere', () => {
	it('coordinates open a map, and still read as numbers', async () => {
		await show([
			{
				city: 'Prague',
				lat: 50.0755,
				lng: 14.4378
			},
			{
				city: 'Brno',
				lat: 49.1951,
				lng: 16.6068
			}
		]);
		const [prague] = links('Lat');
		expect(prague?.textContent?.trim()).toBe('50.0755');
		expect(prague?.href).toContain('openstreetmap.org/?mlat=50.0755');
		expect(prague?.target).toBe('_blank');
		expect(links('City').every((a) => a === null)).toBe(true);
	});
	it('a link option links a value, which still reads as it did', async () => {
		await show(
			[
				{ appId: 730, title: 'Dota 2' },
				{ appId: 570, title: 'Dota 2 Workshop Tools' }
			],
			{ appId: { link: "'https://store.example.com/app/' + appId" } }
		);
		const [dota] = links('App ID');
		expect(dota?.textContent?.trim()).toBe('730');
		expect(dota?.href).toBe('https://store.example.com/app/730');
		expect(dota?.target).toBe('_blank');
	});
	describe.each([
		['short', 'A game about nothing, for two players.'],
		['long', 'word '.repeat(100).trim()],
		['two-line', 'Dota 2\nWorkshop']
	])('a %s text keeps its link', (_, title) => {
		it.each([
			['outside a table', { id: 7, title }, false],
			['outside a table, where it can be changed', { id: 7, title }, true],
			[
				'in a table',
				[
					{ id: 7, title },
					{ id: 8, title }
				],
				false
			],
			[
				'in a table, where it can be changed',
				[
					{ id: 7, title },
					{ id: 8, title }
				],
				true
			]
		])('%s', async (_where, value, changes) => {
			await renderView(Preview, {
				value,
				auiOptions: { title: { link: "'https://store.example.com/' + id" } },
				edit: changes ? EDITING : undefined
			});
			const a = () => document.querySelector<HTMLAnchorElement>('a.url-link');
			await expect
				.poll(() => document.body.textContent)
				.toContain(title.slice(0, 6));
			// Its cell shows a glimpse that opens the text below: the link is there.
			if (Array.isArray(value) && title.length > 280)
				await page
					.getByRole('button', { name: /in full, below/ })
					.first()
					.click();
			await expect.poll(() => a()?.href).toBe('https://store.example.com/7');
			expect(a()?.textContent?.trim().slice(0, 6)).toBe(title.slice(0, 6));
		});
	});

	it('a link formula that reads a field no column has says so above the table', async () => {
		await show(
			[
				{ file: 'src/a.js', line: 93 },
				{ file: 'src/b.js', line: 12 }
			],
			{ file: { link: "'/src/' + file + '#L' + lin" } }
		);
		expect(links('File').every((a) => a === null)).toBe(true);
		const chip = document.querySelector('.chip.problem');
		if (import.meta.env.VITE_SHOT)
			await page.screenshot({
				path: import.meta.env.VITE_SHOT,
				element: chip?.closest('.au-table-toolbar')?.parentElement ?? table()
			});
		expect(chip?.textContent).toContain('File link:');
		expect(chip?.textContent).toContain('lin');
		expect(chip?.textContent).toContain('line');
		// Its formula is in the aui file, not the formula row: nothing to click.
		expect(chip?.querySelector('button')).toBeNull();
	});
});
