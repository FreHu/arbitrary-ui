import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	closeMenu,
	menuLines,
	renderOnce,
	renderView,
	rightClick,
	settled
} from '../table-testing';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { PICKS, pagePicks } from '../picks.svelte';
import DocumentStructure from './DocumentStructure.svelte';
import GoToMenu from './GoToMenu.svelte';
import { orders, ordersSchema as schema } from './diagram-schema-testing';
import '../layout.css';

const heads = () =>
	[...document.querySelectorAll('.au-structure-box > div:first-child')].map(
		(h) => h.textContent?.replace(/\s+/g, ' ').trim()
	);

describe('DocumentStructure', () => {
	it('draws a list of objects as one box, its fields summed up', async () => {
		await page.viewport(1200, 800);
		const rows = Array.from({ length: 1000 }, (_, i) => ({
			id: i,
			status: ['paid', 'shipped'][i % 2],
			lines: [{ sku: 'a' }]
		}));
		await render(DocumentStructure, { value: { orders: rows } });
		await expect
			.poll(heads)
			.toEqual([
				`$ ${t('common.object')}`,
				`orders ${t('common.itemCount', { count: 1000, n: '1,000' })}`,
				`lines ${t('common.itemCount', { count: 1000, n: '1,000' })}`
			]);
		// A short list of words, as chips: listed, never joined into text.
		expect(
			[...document.querySelectorAll('.au-structure-box .chip')].map((c) =>
				c.textContent?.trim()
			)
		).toEqual(['paid', 'shipped']);
	});
	it('marks each field with the kind of value it holds, as the preview does', async () => {
		await page.viewport(1400, 900);
		const user = {
			id: 4821,
			email: 'cleo@example.com',
			avatar: 'https://i.pravatar.cc/120?img=5',
			homepage: 'https://cleo.example.com',
			verified: true,
			createdAt: '2023-04-12T09:15:00Z',
			lastLoginAt: 1_760_340_000,
			favoriteColor: '#7c3aed',
			roles: ['admin', 'billing', 'support'],
			address: { city: 'Prague' },
			orders: [{ amount: 12.5, currency: 'EUR' }],
			bio: null
		};
		await render(DocumentStructure, { value: user });
		const kinds = () =>
			Object.fromEntries(
				[...document.querySelectorAll('.au-structure-box .name')].map((n) => [
					n.textContent,
					n.querySelector('.au-kind')?.getAttribute('data-kind') ?? null
				])
			);
		await expect.poll(kinds).toMatchObject({
			id: 'id',
			email: 'email',
			avatar: 'image',
			homepage: 'link',
			verified: 'boolean',
			createdAt: 'date',
			lastLoginAt: 'date',
			favoriteColor: 'color',
			roles: 'list',
			address: 'object',
			orders: 'list',
			// The amount read beside its currency.
			amount: 'money',
			// Never a value to read a kind from: no icon, its space kept.
			bio: null
		});
	});

	describe('pointed at, Alt+clicked and right-clicked', () => {
		const doc = {
			customer: { name: 'Ana', address: { city: 'Brno' } },
			orders: [
				{ id: 1, lines: [] },
				{ id: 2, coupon: 'C2', lines: [{ sku: 'a' }] }
			]
		};
		const rowEl = (box: string, row: string) =>
			[...document.querySelectorAll<HTMLElement>('.au-structure-box')]
				.find((b) => b.querySelector('.key')?.textContent?.trim() === box)
				?.querySelector<HTMLElement>(`[data-row="${row}"]`);
		const headEl = (box: string) =>
			[
				...document.querySelectorAll<HTMLElement>('.au-structure-box .head')
			].find((h) => h.querySelector('.key')?.textContent?.trim() === box);
		const boxKeys = () =>
			[...document.querySelectorAll('.au-structure-box .key')].map((k) =>
				k.textContent?.trim()
			);

		/** Names what is selected: the box's key, and the row's (or "head"); else how many are. */
		const selection = () => {
			const s = document.querySelectorAll<HTMLElement>(
				'.au-structure .selected'
			);
			if (s.length !== 1) return s.length;
			const box = s[0].closest('.au-structure-box')?.querySelector('.key');
			return `${box?.textContent?.trim()} ${s[0].dataset.row ?? 'head'}`;
		};
		const press = (key: string) => userEvent.keyboard(key);
		/** Picks a diagram by its button, through the DOM: the buttons sit at the pane's foot, under boxes panned there. */
		const pickMode = (name: string) =>
			[...document.querySelectorAll<HTMLButtonElement>('.au-structure .mode')]
				.find((b) => b.textContent?.trim() === name)!
				.click();

		/** Renders the view in a pane of a set height, like a host's: it fits its drawing to that. */
		const showInPane = async (props: Record<string, unknown>) => {
			const shown = await render(DocumentStructure, props);
			shown.container.style.height = '800px';
			return shown;
		};

		it('marks the row a place in the document stands in, pointed at from elsewhere', async () => {
			await page.viewport(1200, 800);
			await render(DocumentStructure, {
				value: doc,
				reveal: { path: ['orders', 1, 'coupon'], seq: 1 }
			});
			await expect
				.poll(() => rowEl('orders', 'coupon')?.className)
				.toContain('pointed');
			expect(rowEl('orders', 'id')?.className).not.toContain('pointed');
		});

		it('gives an Alt+clicked row the path of the first place it stands for, where the host maps paths', async () => {
			await page.viewport(1200, 800);
			const shown = await render(DocumentStructure, {
				value: doc,
				markPaths: true
			});
			await expect.poll(() => rowEl('orders', 'coupon')).toBeTruthy();
			const press = (el: HTMLElement) =>
				el.dispatchEvent(
					new PointerEvent('pointerdown', {
						bubbles: true,
						altKey: true,
						button: 0
					})
				);
			press(rowEl('orders', 'coupon')!);
			expect(JSON.parse(rowEl('orders', 'coupon')!.dataset.path!)).toEqual([
				'orders',
				1,
				'coupon'
			]);
			// The header stands for the box's own first place.
			press(headEl('orders')!);
			expect(JSON.parse(headEl('orders')!.dataset.path!)).toEqual([
				'orders',
				0
			]);
			// Without a host that maps paths, nothing is marked.
			await shown.rerender({ value: { ...doc }, markPaths: false });
			const plain = rowEl('customer', 'name')!;
			press(plain);
			expect(plain.dataset.path).toBeUndefined();
		});

		it("offers a row's path as written in an option, and opens or puts away what hangs below", async () => {
			await page.viewport(1200, 800);
			await showInPane({ value: doc, markPaths: true });
			await expect
				.poll(boxKeys)
				.toEqual(['$', 'customer', 'orders', 'address', 'lines']);

			rightClick(rowEl('orders', 'coupon')!);
			await expect.element(page.getByRole('menu')).toBeVisible();
			await settled();
			expect(menuLines()).toEqual([
				'» $.orders[].coupon',
				`${t('structure.showInText')} Alt+click`,
				'—',
				t('common.copyPath')
			]);
			await closeMenu();

			rightClick(headEl('$')!);
			await expect.element(page.getByRole('menu')).toBeVisible();
			await page
				.getByRole('menuitem', { name: t('common.collapseAll') })
				.click();
			await expect.poll(boxKeys).toEqual(['$']);

			rightClick(rowEl('$', 'customer')!);
			await expect.element(page.getByRole('menu')).toBeVisible();
			await page.getByRole('menuitem', { name: t('common.expandAll') }).click();
			await expect.poll(boxKeys).toEqual(['$', 'customer', 'address']);
		});

		it('opens the objects a box stands for as a table, where it stands for several', async () => {
			await page.viewport(1200, 800);
			await showInPane({ value: doc });
			await expect.poll(boxKeys).toContain('orders');

			rightClick(headEl('customer')!);
			await expect.element(page.getByRole('menu')).toBeVisible();
			await settled();
			expect(menuLines()).not.toContain(t('structure.openAsTable'));
			await closeMenu();

			rightClick(headEl('orders')!);
			await page
				.getByRole('menuitem', { name: t('structure.openAsTable') })
				.click();
			const dialog = page.getByRole('dialog', {
				name: t('structure.tableTitle', { name: 'orders', count: 2, n: '2' })
			});
			await expect.element(dialog).toBeVisible();
			// The orders as shown in the preview: a table, a row each, with its column menus.
			await expect
				.element(
					dialog.getByRole('button', {
						name: t('filter.title', { column: 'ID' })
					})
				)
				.toBeVisible();
			expect(
				[
					...document.querySelectorAll('dialog tbody tr .au-td[data-key="id"]')
				].map((c) => c.textContent?.trim())
			).toEqual(['1', '2']);

			await userEvent.keyboard('{Escape}');
			await expect.element(dialog).not.toBeInTheDocument();
		});

		it('makes the same Alt+click from its menu, for the host to show in the text', async () => {
			await page.viewport(1200, 800);
			await showInPane({ value: doc, markPaths: true });
			const clicked: unknown[] = [];
			const listen = (e: MouseEvent) => {
				const at = (e.target as HTMLElement).closest<HTMLElement>(
					'[data-path]'
				);
				if (e.altKey && at) clicked.push(JSON.parse(at.dataset.path!));
			};
			document.addEventListener('click', listen);
			try {
				await expect.poll(() => rowEl('lines', 'sku')).toBeTruthy();
				rightClick(rowEl('lines', 'sku')!);
				await expect.element(page.getByRole('menu')).toBeVisible();
				await page
					.getByRole('menuitem', { name: t('structure.showInText') })
					.click();
				expect(clicked).toEqual([['orders', 1, 'lines', 0, 'sku']]);
			} finally {
				document.removeEventListener('click', listen);
			}
		});

		it('selects a row by click, then moves through a box and along its lines by keyboard', async () => {
			await page.viewport(1200, 800);
			await showInPane({ value: doc });
			await expect.poll(() => rowEl('$', 'customer')).toBeTruthy();

			await page
				.elementLocator(rowEl('$', 'customer')!.querySelector('.name')!)
				.click();
			expect(selection()).toBe('$ customer');
			const pane = document.querySelector<HTMLElement>('[role="application"]')!;
			expect(document.activeElement).toBe(pane);
			expect(pane.getAttribute('aria-activedescendant')).toBe(
				rowEl('$', 'customer')!.id
			);

			await press('{ArrowDown}');
			expect(selection()).toBe('$ orders');
			// Right follows the row's line to its box, Left comes back.
			await press('{ArrowRight}');
			expect(selection()).toBe('orders head');
			await press('{ArrowDown}');
			expect(selection()).toBe('orders id');
			await press('{ArrowLeft}');
			expect(selection()).toBe('$ orders');
			// Enter puts away what a row holds; Right opens it again and goes in.
			await press('{ArrowUp}');
			await press('{Enter}');
			await expect.poll(boxKeys).toEqual(['$', 'orders', 'lines']);
			await press('{ArrowRight}');
			await expect.poll(selection).toBe('customer head');
			expect(boxKeys()).toContain('customer');

			await press('{Escape}');
			expect(selection()).toBe(0);
			// With nothing selected an arrow starts at the top box; a click between boxes selects nothing.
			await press('{ArrowDown}');
			expect(selection()).toBe('$ head');
			await page.elementLocator(pane).click({ position: { x: 4, y: 4 } });
			await expect.poll(selection).toBe(0);
		});

		it('says where references point, and goes there by click or Right and back by Left', async () => {
			await page.viewport(1200, 800);
			// Enough schemas to read as a map, as an API's are; responses that refer to them.
			const schemas = Object.fromEntries(
				Array.from({ length: 40 }, (_, i) => [
					`Schema${i}`,
					{ type: 'object', properties: {} }
				])
			);
			const api = {
				components: { schemas },
				responses: Array.from({ length: 6 }, (_, i) => ({
					code: 200 + i,
					schema: { $ref: `#/components/schemas/Schema${i}` },
					other: { $ref: 'shared.yaml#/Error' },
					gone: { $ref: '#/components/schemas/Gone' }
				}))
			};
			await showInPane({ value: api });
			await expect.poll(() => rowEl('responses', 'schema')).toBeTruthy();
			// Objects that are only a reference draw no box: their row says where they point.
			const schemaRow = rowEl('responses', 'schema')!;
			// An arrow and the name shown; the words are the button's name.
			const link = schemaRow.querySelector('button')!;
			expect(link.textContent?.trim()).toBe('schemas');
			expect(link.querySelector('.ref-icon')).not.toBeNull();
			expect(link.getAttribute('aria-label')).toBe(
				t('structure.refersTo', { name: 'schemas', count: 0, n: '0' })
			);
			expect(boxKeys()).not.toContain('schema');
			expect(rowEl('responses', 'other')!.textContent).toContain(
				t('structure.refersOutside')
			);
			// A place this file lacks is no other file.
			expect(rowEl('responses', 'gone')!.textContent).toContain(
				t('structure.refersMissing')
			);

			await page.elementLocator(schemaRow.querySelector('button')!).click();
			await expect.poll(selection).toBe('schemas head');
			await press('{ArrowLeft}');
			expect(selection()).toBe('responses schema');
			await press('{ArrowRight}');
			await expect.poll(selection).toBe('schemas head');
		});

		it('draws the data itself when asked: a reference opens the object it points to, which lists what refers to it', async () => {
			await page.viewport(1200, 800);
			const api = {
				paths: {
					'/orders': {
						get: { schema: { $ref: '#/components/schemas/Order' } }
					},
					'/order': {
						get: { schema: { $ref: '#/components/schemas/Order' } }
					}
				},
				components: {
					schemas: {
						Order: { type: 'object', paid: true },
						Customer: { type: 'object' }
					}
				}
			};
			await showInPane({ value: api });
			pickMode(t('structure.modeObjects'));
			// The top object and its few children, each its own keys.
			await expect.poll(boxKeys).toEqual(['$', 'paths', 'components']);
			expect(rowEl('paths', '/orders')!.textContent).toContain(
				t('structure.fields', { count: 1, n: '1' })
			);

			// Down to the first reference, by keyboard.
			await page
				.elementLocator(rowEl('paths', '/orders')!.querySelector('.name')!)
				.click();
			await press('{ArrowRight}');
			await press('{ArrowDown}');
			await press('{ArrowRight}');
			await expect.poll(selection).toBe('get head');
			await press('{ArrowDown}');
			const toOrder = rowEl('get', 'schema')!.querySelector('button')!;
			expect(toOrder.textContent?.trim()).toBe('Order');
			expect(toOrder.getAttribute('aria-label')).toBe(
				t('structure.refersTo', { name: 'Order', count: 0, n: '0' })
			);
			// Right opens the object it points to beside it; one value says itself.
			await press('{ArrowRight}');
			await expect.poll(selection).toBe('Order head');
			expect(rowEl('Order', 'paid')!.textContent).toContain('true');

			// Two places refer to Order: its header lists them, and a pick draws one beside it.
			const usedBy = headEl('Order')!.querySelector<HTMLElement>('.used-by')!;
			expect(usedBy.textContent?.trim()).toBe('2');
			expect(usedBy.getAttribute('aria-label')).toBe(
				t('structure.usedByTitle', { count: 2, n: '2' })
			);
			usedBy.click();
			await expect.element(page.getByRole('menu')).toBeVisible();
			await settled();
			expect(menuLines()).toEqual([
				`» ${t('structure.usedByHeading', { count: 2, n: '2' })}`,
				'—',
				'paths › /orders › get › schema',
				'paths › /order › get › schema'
			]);
			await page
				.getByRole('menuitem', { name: 'paths › /order › get › schema' })
				.click();
			await expect.poll(selection).toBe('get schema');
			expect(
				[...document.querySelectorAll('.au-structure-box .key')].filter(
					(k) => k.textContent?.trim() === 'get'
				)
			).toHaveLength(2);
			// Left comes back to Order.
			await press('{ArrowLeft}');
			await expect.poll(selection).toBe('Order head');

			// Back to the structure, its own boxes; the choice is kept, so the next spec starts there too.
			pickMode(t('structure.modeOverview'));
			await expect
				.poll(() => document.querySelector('.au-structure .used-by'))
				.toBeNull();
		});

		it('starts the data diagram at an object picked by name, and at the top again', async () => {
			await page.viewport(1200, 800);
			const schemas = Object.fromEntries(
				['Order', 'Customer', 'Address'].map((name) => [
					name,
					{ type: 'object', title: name }
				])
			);
			const api = {
				info: { title: 'Shop' },
				paths: {
					'/orders': { schema: { $ref: '#/components/schemas/Order' } },
					'/order': { schema: { $ref: '#/components/schemas/Order' } },
					'/customer': { schema: { $ref: '#/components/schemas/Customer' } }
				},
				components: { schemas }
			};
			await showInPane({ value: api });
			// The structure has no references to start from: no picker.
			expect(document.querySelector('.au-structure .go-to')).toBeNull();
			pickMode(t('structure.modeObjects'));
			const goTo = () =>
				document.querySelector<HTMLButtonElement>('.au-structure .go-to')!;
			await expect.poll(goTo).not.toBeNull();

			goTo().click();
			await expect.element(page.getByRole('dialog')).toBeVisible();
			// The most referred to first; Address, referred to by nothing, isn't listed.
			const names = () =>
				[...document.querySelectorAll('.au-structure-go-to .target .name')].map(
					(x) => x.textContent?.trim()
				);
			expect(names()).toEqual(['Order', 'Customer']);
			await userEvent.keyboard('cust');
			await expect.poll(names).toEqual(['Customer']);
			await userEvent.keyboard('{Enter}');
			// The diagram starts at Customer, selected, and its references lead out from there.
			await expect.poll(boxKeys).toEqual(['Customer']);
			await expect.poll(selection).toBe('Customer head');
			expect(
				headEl('Customer')!
					.querySelector('.used-by')!
					.getAttribute('aria-label')
			).toBe(t('structure.usedByTitle', { count: 1, n: '1' }));

			goTo().click();
			await expect.element(page.getByRole('dialog')).toBeVisible();
			await page.getByRole('button', { name: t('structure.goToTop') }).click();
			await expect.poll(boxKeys).toEqual(['$', 'info', 'paths', 'components']);
			pickMode(t('structure.modeOverview'));
		});
	});

	describe('with the schema laid over it', () => {
		const rowText = (box: string, row: string) =>
			[...document.querySelectorAll<HTMLElement>('.au-structure-box')]
				.find((b) => b.querySelector('.key')?.textContent?.trim() === box)
				?.querySelector<HTMLElement>(`[data-row="${row}"]`)
				?.textContent?.replace(/\s+/g, ' ')
				.trim();
		/** Lists a row's chips, each marked where the schema set it apart. */
		const chipsAt = (box: string, row: string) =>
			[
				...([...document.querySelectorAll<HTMLElement>('.au-structure-box')]
					.find((b) => b.querySelector('.key')?.textContent?.trim() === box)
					?.querySelectorAll<HTMLElement>(`[data-row="${row}"] .chip`) ?? [])
			].map((c) => {
				const text = c.textContent?.trim();
				if (c.classList.contains('unused')) return `${text} (unused)`;
				if (c.classList.contains('stray')) return `${text} (stray)`;
				return text;
			});
		const headText = (box: string) =>
			[...document.querySelectorAll<HTMLElement>('.au-structure-box .head')]
				.find((h) => h.querySelector('.key')?.textContent?.trim() === box)
				?.textContent?.replace(/\s+/g, ' ')
				.trim();

		it('starts off, and lays the schema over the structure when its button is pressed', async () => {
			pagePicks.set(PICKS.structureSchema, 'off');
			await page.viewport(1400, 900);
			await render(DocumentStructure, { value: orders, schema });
			await expect
				.poll(() => chipsAt('$', 'status'))
				.toEqual(['paid', 'shipped']);
			expect(rowText('$', 'coupon')).toBeUndefined();

			// The view fills its parent's height, which this page doesn't give it: clicked as an element.
			document.querySelector<HTMLButtonElement>('.schema-toggle')!.click();
			await expect
				.poll(() => rowText('$', 'coupon'))
				.toBe(`coupon ${t('structure.notInData')}`);
			expect(chipsAt('$', 'status')).toEqual([
				'pending (unused)',
				'paid',
				'shipped',
				'delivered (unused)',
				'refunded (unused)'
			]);
			expect(rowText('$', 'payment')).toBeDefined();
			expect(rowText('payment', 'email')).toBe(
				`email ${t('structure.notInData')}`
			);
			// From the check, in its worker: what breaks the schema, and the forms the data takes.
			await expect.poll(() => rowText('$', 'amount')).toContain('✕ 1');
			await expect.poll(() => rowText('$', 'currency')).toContain('✕ 1');
			await expect
				.poll(() => headText('payment'))
				.toContain(t('structure.kinds', { used: '2', n: '3', count: 3 }));
			// The form no value takes, drawn beside it, faded: its fields named, nothing of the data.
			await expect
				.poll(() =>
					[...document.querySelectorAll('.au-structure-box.form .head')].map(
						(h) => h.textContent?.replace(/\s+/g, ' ').trim()
					)
				)
				.toEqual([
					`payment ${t('structure.formNotInData', { name: 'PayPal' })}`
				]);
			expect(pagePicks.get(PICKS.structureSchema)).toBe('on');
		});

		it('counts a value that breaks two rules once', async () => {
			pagePicks.set(PICKS.structureSchema, 'on');
			await page.viewport(1400, 900);
			await render(DocumentStructure, {
				value: [
					{ id: 1, code: 'a' },
					{ id: 2, code: '12345' }
				],
				schema: JSON.stringify({
					items: {
						properties: {
							code: { type: 'string', minLength: 3, pattern: '^\\d+$' }
						}
					}
				})
			});
			await expect.poll(() => rowText('$', 'code')).toContain('✕ 1');
		});

		it('offers no button without a schema', async () => {
			await page.viewport(1400, 900);
			await render(DocumentStructure, { value: orders });
			await expect.poll(() => rowText('$', 'id')).toBeDefined();
			expect(document.querySelector('.schema-toggle')).toBeNull();
		});
	});

	describe('past the first levels drawn', () => {
		// 30 boxes at the top, each with a nested object; kind17's holds the field sought, two
		// levels below what is drawn at first. The pane is small enough for the minimap.
		const value = Object.fromEntries(
			Array.from({ length: 30 }, (_, i) => [
				`kind${i}`,
				{ inner: i === 17 ? { needle: 'found it', other: 1 } : { deeper: i } }
			])
		);
		renderOnce(async () => {
			await page.viewport(900, 500);
			await renderView(DocumentStructure, { value });
			await expect.poll(() => heads().length).toBe(25);
		});

		it('opens a closed row into its box, and puts it away again', async () => {
			// A row of the second level, whose box isn't drawn.
			const opener = document.querySelector<HTMLButtonElement>(
				'button[aria-expanded="false"]'
			)!;
			opener.click();
			await expect.poll(() => heads().length).toBe(26);
			expect(opener.getAttribute('aria-expanded')).toBe('true');
			opener.click();
			await expect.poll(() => heads().length).toBe(25);
		});

		it('finds a field in a box not drawn, opens the way to it, and marks it on the minimap', async () => {
			await page.getByRole('searchbox').fill('needle');
			await expect
				.element(page.getByText(t('find.matchAt', { at: '1', n: '1' })))
				.toBeInTheDocument();
			// kind17's inner box is drawn, its row the one in view.
			await expect.poll(() => heads().length).toBe(26);
			const row = [...document.querySelectorAll('.au-structure-box div')].find(
				(d) => d.textContent?.trim().startsWith('needle')
			);
			expect(row?.className).toContain('au-structure-current');
			// The drawing doesn't fit the pane: the minimap shows, the box with the match in color.
			expect(document.querySelector('.au-structure-map .hit')).not.toBeNull();
			// By value too.
			await page.getByRole('searchbox').fill('found it');
			await expect
				.element(page.getByText(t('find.matchAt', { at: '1', n: '1' })))
				.toBeInTheDocument();
		});
	});
});

describe('Go to…', () => {
	it('finds a name typed without its accents', async () => {
		await render(GoToMenu, {
			x: 0,
			y: 0,
			targets: ['Order', 'Zákazník'].map((name) => ({
				name,
				place: [name],
				count: 1
			})),
			atTop: true,
			format: String,
			onpick: () => {},
			onclose: () => {}
		});
		await userEvent.fill(page.getByRole('searchbox'), 'zakaznik');
		await expect
			.poll(() =>
				[...document.querySelectorAll('.target .name')].map(
					(x) => x.textContent
				)
			)
			.toEqual(['Zákazník']);
	});
});
