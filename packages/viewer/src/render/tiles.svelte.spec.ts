import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import Preview from './Preview.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import './layout.css';

const files = [
	{ path: 'docs', type: 'folder' },
	{ path: 'orders.json', type: 'json' },
	{ path: 'logo.png', type: 'png' }
];
const auiOptions = {
	$: { view: 'tiles' as const, title: 'path' },
	path: { format: 'text' as const, link: 'path' },
	type: { icons: { folder: 'folder' as const, json: 'file-json' as const } }
};

describe('the tiles view', () => {
	it('shows a tile per row, named and linked by its title field', async () => {
		const asked: string[] = [];
		await render(Preview, {
			value: files,
			auiOptions,
			openLink: (href: string) => {
				asked.push(href);
				return { opened: true };
			}
		});
		const tiles = () => [...document.querySelectorAll('.au-tile')];
		await expect.poll(() => tiles().length).toBe(3);
		expect(tiles().map((t) => t.textContent?.trim())).toEqual([
			'docs',
			'orders.json',
			'logo.png'
		]);
		await page.getByRole('link', { name: 'orders.json' }).click();
		expect(asked).toEqual(['orders.json']);
		// Anywhere on the tile, the icon too, opens it.
		const icon = tiles()[0].querySelector('.glyph')!.getBoundingClientRect();
		await page.elementLocator(document.body).click({
			position: {
				x: icon.left + icon.width / 2,
				y: icon.top + icon.height / 2
			}
		});
		expect(asked).toEqual(['orders.json', 'docs']);
	});

	it("shows a row's image, from the folder, in place of its icon", async () => {
		const png = new Blob([new Uint8Array([137, 80, 78, 71])], {
			type: 'image/png'
		});
		await render(Preview, {
			value: files,
			auiOptions,
			localFile: (path: string) =>
				Promise.resolve(path === 'logo.png' ? png : undefined)
		});
		await expect
			.poll(() => document.querySelectorAll('.au-tile img').length)
			.toBe(1);
		// The others show the icon their type's option gives, or a file's.
		expect(document.querySelectorAll('.au-tile svg').length).toBe(2);
	});

	it("offers the host's commands on a tile's row", async () => {
		await render(Preview, {
			value: files,
			auiOptions,
			rowCommands: (path: Path) => [
				{ label: `Rename ${String(path[0])}`, run: () => {} }
			]
		});
		await expect
			.poll(() => document.querySelectorAll('.au-tile').length)
			.toBe(3);
		const tile = document.querySelectorAll('.au-tile')[1];
		const r = tile.getBoundingClientRect();
		tile.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: r.left + 5,
				clientY: r.top + 5
			})
		);
		await expect
			.element(page.getByRole('menuitem', { name: 'Rename 1' }))
			.toBeVisible();
	});

	it('picks tiles as a table picks rows, for the host’s commands on them all', async () => {
		const ran: Path[][] = [];
		const opened: string[] = [];
		await render(Preview, {
			value: files,
			auiOptions,
			openLink: (href: string) => {
				opened.push(href);
				return { opened: true };
			},
			pickedCommands: (paths: Path[]) => [
				{
					label: 'Delete…',
					key: 'Delete',
					run: () => ran.push(paths)
				}
			]
		});
		await page.getByRole('button', { name: 'Select items' }).click();
		const tiles = () => [...document.querySelectorAll('.au-tile')];
		await expect.poll(() => document.activeElement?.role).toBe('listbox');
		// A click picks the tile rather than opening it; Shift picks up to the one clicked.
		await page.getByRole('link', { name: 'docs' }).click();
		await page
			.getByRole('link', { name: 'logo.png' })
			.click({ modifiers: ['Shift'] });
		expect(opened).toEqual([]);
		expect(tiles().map((t) => t.getAttribute('aria-selected'))).toEqual([
			'true',
			'true',
			'true'
		]);
		await userEvent.keyboard('{Delete}');
		expect(ran).toEqual([[[0], [1], [2]]]);
		// The arrows move the keyboard's tile, Space picks and unpicks it.
		await userEvent.keyboard('{ArrowLeft} ');
		expect(tiles()[1].getAttribute('aria-selected')).toBe('false');
		await page.getByRole('button', { name: 'Delete…' }).click();
		expect(ran.at(-1)).toEqual([[0], [2]]);
	});

	it('marks a tile with its badge field’s icon, named on hover, its name left as it is', async () => {
		await render(Preview, {
			value: [
				{
					path: 'docs',
					type: 'folder',
					state: 'gone'
				},
				{ path: 'orders.json', type: 'json' }
			],
			auiOptions: {
				...auiOptions,
				$: { ...auiOptions.$, badge: 'state' },
				state: {
					hidden: true,
					icons: { gone: 'alert' as const },
					values: { gone: 'Not there' }
				}
			}
		});
		const tiles = () => [...document.querySelectorAll('.au-tile')];
		await expect.poll(() => tiles().length).toBe(2);
		expect(tiles()[0].querySelector('.name')?.textContent?.trim()).toBe('docs');
		const badge = tiles()[0].querySelector('[role=img]');
		expect(badge?.getAttribute('aria-label')).toBe('Not there');
		expect(tiles()[1].querySelector('[role=img]')).toBeNull();
		// The badge's icon marks the tile; the folder's stays its glyph.
		expect(tiles()[0].querySelectorAll('svg').length).toBe(2);
		// At the icon's top corner, not the tile's: a wide tile (one to a line on a phone) keeps it there.
		const glyph = tiles()[0].querySelector('.glyph')!.getBoundingClientRect();
		const mark = badge!.getBoundingClientRect();
		expect(Math.abs(mark.left - glyph.right)).toBeLessThan(1);
		expect(Math.abs(mark.top - glyph.top)).toBeLessThan(1);
	});

	it('names its badge as a cell does where two values share the name', async () => {
		await render(Preview, {
			value: [
				{ path: 'a', state: 'P' },
				{ path: 'b', state: 'PD' }
			],
			auiOptions: {
				$: { ...auiOptions.$, badge: 'state' },
				state: { values: { P: 'Paid', PD: 'Paid' } }
			}
		});
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-tile [role=img]')].map((b) =>
					b.getAttribute('aria-label')
				)
			)
			.toEqual(['Paid · P', 'Paid · PD']);
	});

	it('takes a field’s options from every item, as a table does, not from the first alone', async () => {
		const state = (at: string) => ({
			[at]: { values: { gone: 'Not there' } }
		});
		const badges = () =>
			[...document.querySelectorAll('.au-tile [role=img]')].map((b) =>
				b.getAttribute('aria-label')
			);
		const shown = {
			value: [
				{ path: 'a', state: 'gone' },
				{ path: 'b', state: 'gone' }
			]
		};
		const root = { ...auiOptions.$, badge: 'state' };
		const page = await render(Preview, {
			...shown,
			auiOptions: { $: root, ...state('$[0].state') }
		});
		await expect.poll(badges).toEqual(['gone', 'gone']);
		await page.rerender({
			...shown,
			auiOptions: { $: root, ...state('$[].state') }
		});
		await expect.poll(badges).toEqual(['Not there', 'Not there']);
	});

	it('renames a tile in place, its name a field, as a table’s row', async () => {
		const saved: string[] = [];
		await render(Preview, {
			value: files,
			auiOptions,
			rowCommands: (path: Path) => [
				{
					label: 'Rename…',
					key: 'F2',
					edit: {
						column: 'path',
						value: String(files[path[0] as number].path),
						label: 'New name',
						save: (v: string) => {
							saved.push(v);
							return Promise.resolve(undefined);
						}
					}
				}
			]
		});
		const link = page.getByRole('link', { name: 'orders.json' });
		await expect.element(link).toBeVisible();
		link.element().focus();
		await userEvent.keyboard('{F2}');
		const field = page.getByRole('textbox', { name: 'New name' });
		await expect.element(field).toHaveFocus();
		await userEvent.keyboard('{Control>}a{/Control}sales.json{Enter}');
		await expect.element(field).not.toBeInTheDocument();
		expect(saved).toEqual(['sales.json']);
	});

	it('offers no picking where the host can do nothing with picked tiles', async () => {
		await render(Preview, { value: files, auiOptions });
		await expect
			.poll(() => document.querySelectorAll('.au-tile').length)
			.toBe(3);
		expect(
			page.getByRole('button', { name: 'Select items' }).query()
		).toBeNull();
	});

	// Drawing every tile of a big list froze the page for 40 s at 100,000 rows.
	it('draws one page of a big list, as a table does, the pager where the options put it', async () => {
		const many = Array.from({ length: 250 }, (_, i) => ({
			path: `file-${i + 1}.json`,
			type: 'json'
		}));
		const shown = () =>
			[...document.querySelectorAll('.au-tile')].map((t) =>
				t.textContent?.trim()
			);
		await render(Preview, {
			value: many,
			auiOptions: {
				...auiOptions,
				$: { ...auiOptions.$, pager: 'bottom' as const }
			}
		});
		await expect.poll(() => shown().length).toBe(100);
		expect(shown()[0]).toBe('file-1.json');
		await expect
			.element(page.getByText('1–100 of 250', { exact: true }))
			.toBeVisible();
		// Below the tiles only, as the option says.
		expect(document.querySelectorAll('.au-tiles .pager')).toHaveLength(1);
		const grid = document.querySelector('.au-tiles .grid')!;
		expect(
			grid.compareDocumentPosition(document.querySelector('.au-tiles .pager')!)
				& Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		await page.getByRole('button', { name: 'Next page' }).click();
		await expect.poll(() => shown()[0]).toBe('file-101.json');
		await page.getByRole('button', { name: 'Next page' }).click();
		await expect.poll(() => shown()).toHaveLength(50);
		expect(shown().at(-1)).toBe('file-250.json');
	});

	it('pages by the pageSize option', async () => {
		const many = Array.from({ length: 30 }, (_, i) => ({
			path: `file-${i + 1}.json`
		}));
		await render(Preview, {
			value: many,
			auiOptions: { $: { ...auiOptions.$, pageSize: 10 } }
		});
		await expect
			.poll(() => document.querySelectorAll('.au-tile').length)
			.toBe(10);
		await expect
			.element(page.getByText('1–10 of 30', { exact: true }).first())
			.toBeVisible();
	});

	it('counts the picked tiles in the locale picked, not the browser’s', async () => {
		await render(Preview, {
			value: Array.from({ length: 1200 }, (_, i) => ({ path: `f${i}` })),
			auiOptions,
			format: { locale: 'de-DE', timeZone: 'UTC' },
			pickedCommands: () => [{ label: 'Delete…', run: () => {} }]
		});
		await page.getByRole('button', { name: 'Select items' }).click();
		await expect
			.poll(() =>
				document
					.querySelector('.selected')
					?.textContent?.replace(/\s+/g, ' ')
					.trim()
			)
			.toBe('0 of 1.200 selected');
	});
});

describe('the keyboard among tiles', () => {
	it('the arrows move from tile to tile, Home and End to the ends', async () => {
		await render(Preview, { value: files, auiOptions });
		const link = (name: string) => page.getByRole('link', { name });
		await expect.element(link('docs')).toBeVisible();
		(link('docs').element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(link('orders.json').element());
		await userEvent.keyboard('{End}');
		expect(document.activeElement).toBe(link('logo.png').element());
		await userEvent.keyboard('{ArrowLeft}{Home}');
		expect(document.activeElement).toBe(link('docs').element());
	});

	it('Tab passes the tiles in one step, to the tile the arrows reached last', async () => {
		await render(Preview, { value: files, auiOptions });
		const link = (name: string) =>
			page.getByRole('link', { name }).element() as HTMLElement;
		const stops = () =>
			[...document.querySelectorAll<HTMLElement>('.au-tile a[href]')].filter(
				(a) => a.tabIndex >= 0
			);
		await expect.poll(stops).toEqual([link('docs')]);
		link('docs').focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(stops).toEqual([link('orders.json')]);
	});
});

describe('the tiles button beside Table and Cards', () => {
	const PIXEL =
		'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
	const pictures = ['Lamp', 'Chair', 'Desk'].map((name, i) => ({
		name,
		price: 10 * i,
		photo: PIXEL
	}));
	const mode = (name: string) =>
		page.getByRole('button', { name, exact: true });

	/** Shows `value` for a host that saves the view; returns the edits it would save. */
	async function saving(value: unknown, options = {}) {
		let edits: AuiEdit[] = [];
		await render(Preview, {
			value,
			auiOptions: options,
			onviewedits: (e: AuiEdit[]) => (edits = e)
		});
		return () => edits;
	}

	it('shows the items as tiles, and Table goes back', async () => {
		const edits = await saving(pictures);
		await userEvent.click(mode(t('table.modeTiles')));
		await expect
			.poll(() => document.querySelectorAll('.au-tile img').length)
			.toBe(3);
		await expect
			.poll(edits)
			.toEqual([{ pattern: '$', option: 'view', value: 'tiles' }]);
		await userEvent.click(mode(t('common.table')));
		await expect
			.poll(() => document.querySelectorAll('.au-row').length)
			.toBe(3);
		expect(edits()).toEqual([]);
	});

	it('goes back from tiles the file sets, to a table or cards, and to tiles again', async () => {
		const edits = await saving(files, auiOptions);
		await userEvent.click(mode(t('table.modeCards')));
		await expect.poll(() => document.querySelector('.au-cards')).toBeTruthy();
		await expect.poll(edits).toEqual([
			{ pattern: '$', option: 'view', value: undefined },
			{ pattern: '$', option: 'cards', value: true }
		]);
		await userEvent.click(mode(t('common.table')));
		await expect.poll(() => document.querySelector('.au-cards')).toBeNull();
		await userEvent.click(mode(t('table.modeTiles')));
		await expect
			.poll(() => document.querySelectorAll('.au-tile').length)
			.toBe(3);
		expect(edits()).toEqual([]);
	});

	it('goes from one item’s tile to a table of it', async () => {
		await saving([pictures[0]], { $: { view: 'tiles' } });
		await userEvent.click(mode(t('common.table')));
		await expect
			.poll(() => document.querySelectorAll('.au-row').length)
			.toBe(1);
	});

	it('is left out where no item holds a picture', async () => {
		await saving(pictures.map(({ name, price }) => ({ name, price })));
		await expect.element(mode(t('table.modeCards'))).toBeVisible();
		expect(mode(t('table.modeTiles')).query()).toBeNull();
	});
});
