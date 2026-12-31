import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync, type ComponentProps } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { examples, loadExample } from '@arbitrary-ui/examples';
import Preview from '../Preview.svelte';
import { renderOnce, renderView } from '../table-testing';
import { ValueSearch } from './value-search.svelte';
import { DocumentFind } from './document-find.svelte';
import { PICKS, pagePicks } from '../picks.svelte';
import {
	box,
	current,
	marked,
	markedAll,
	matchAt,
	status
} from './find-testing';
import '../layout.css';

const doc = {
	shop: 'Novák & syn',
	orders: Array.from({ length: 60 }, (_, i) => ({
		id: `ORD-${1000 + i}`,
		customer: i % 20 === 7 ? 'Žofie Nováková' : `Customer ${i}`,
		total: i * 10
	}))
};

const hits = () =>
	[...document.querySelectorAll<HTMLElement>('.au-find-hit')].map((b) =>
		[...b.children]
			.map((c) => c.textContent?.replace(/\s+/g, ' ').trim())
			.join(' | ')
	);

async function typeQuery(text: string) {
	await userEvent.fill(box()!, text);
}

/** Shows the document, with the find box open and focused. */
async function openSearch(auiOptions: AuiOptions = {}, value: unknown = doc) {
	await page.viewport(1200, 800);
	await renderView(Preview, {
		value,
		auiOptions,
		format: { locale: 'en-US', timeZone: 'UTC' }
	});
	await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
	await userEvent.keyboard('{Control>}f{/Control}');
	await expect.poll(() => document.activeElement === box()).toBe(true);
}

/**
 * Shows `value` in a preview whose find is the host's, as a host shares one: no box of the preview's
 * own. `more` adds props, given the find.
 */
async function withHostFind(
	value: unknown,
	more: (
		find: DocumentFind
	) => Partial<ComponentProps<typeof Preview>> = () => ({})
) {
	let find!: DocumentFind;
	const stop = $effect.root(() => {
		find = new DocumentFind();
	});
	find.setDocument(value);
	const shown = await render(Preview, {
		value,
		find,
		markPaths: true,
		ownSearch: false,
		format: { locale: 'en-US', timeZone: 'UTC' },
		...more(find)
	});
	return { find, stop, shown };
}

describe('the find bar as it opens', () => {
	it('steps through the matches with no list, and its list button shows and hides them', async () => {
		await openSearch();
		await typeQuery('novak');
		await expect.poll(status).toBe(matchAt('1', '4'));
		expect(document.querySelector('.au-find-results')).toBeNull();
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('2', '4'));
		const list = page.getByRole('button', { name: t('find.list') });
		await expect.element(list).toHaveAttribute('aria-pressed', 'false');
		await list.click();
		await expect.poll(() => hits().length).toBe(4);
		await expect.element(list).toHaveAttribute('aria-pressed', 'true');
		await list.click();
		await expect
			.poll(() => document.querySelector('.au-find-results'))
			.toBeNull();
	});
});

describe('searching the whole document', () => {
	// What these find is in the list of matches.
	beforeEach(() => pagePicks.set(PICKS.findList, 'on'));
	afterEach(() => pagePicks.set(PICKS.findList, 'off'));

	describe('opened on a document with a label', () => {
		renderOnce(() => openSearch({ customer: { label: 'Buyer' } }));

		it('opens with Ctrl+F, lists each value found with where it is, in labels, and the match marked', async () => {
			await typeQuery('novak');
			// The first match comes into view as it is found.
			await expect.poll(status).toBe(matchAt('1', '4'));
			expect(document.querySelector('.au-find-current')?.textContent).toContain(
				'Novák & syn'
			);
			expect(hits()).toEqual([
				'Shop | Novák & syn',
				'Orders › #8 › Buyer | Žofie Nováková',
				'Orders › #28 › Buyer | Žofie Nováková',
				'Orders › #48 › Buyer | Žofie Nováková'
			]);
			expect(
				[...document.querySelectorAll('.au-find-hit mark')].map(
					(m) => m.textContent
				)
			).toEqual(['Novák', 'Novák', 'Novák', 'Novák']);
		});

		it('leaves an input method’s Enter to the input method', async () => {
			await typeQuery('novak');
			await expect.poll(status).toBe(matchAt('1', '4'));

			// The Enter that commits a Chinese candidate belongs to the input method.
			const composing = new KeyboardEvent('keydown', {
				key: 'Enter',
				bubbles: true,
				cancelable: true,
				isComposing: true
			});
			box()!.dispatchEvent(composing);
			expect(composing.defaultPrevented).toBe(false);
			await expect.poll(status).toBe(matchAt('1', '4'));

			// A plain Enter still steps to the next match.
			await userEvent.keyboard('{Enter}');
			await expect.poll(status).toBe(matchAt('2', '4'));
		});
	});

	it('brings a chosen value into view, paging its table; Enter and Shift+Enter step through', async () => {
		await page.viewport(1200, 800);
		await render(Preview, { value: doc });
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await typeQuery('zofie');
		await expect.poll(() => hits().length).toBe(3);

		await userEvent.click(document.querySelectorAll('.au-find-hit')[2]);
		await expect.poll(marked).toBe(JSON.stringify(['orders', 47, 'customer']));
		expect(document.body.textContent).toContain(
			t('table.range', { first: '26', last: '50', total: '60' })
		);
		expect(status()).toBe(matchAt('3', '3'));

		await userEvent.click(box()!);
		await userEvent.keyboard('{Enter}');
		await expect.poll(marked).toBe(JSON.stringify(['orders', 7, 'customer']));
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(marked).toBe(JSON.stringify(['orders', 47, 'customer']));
		expect(status()).toBe(matchAt('3', '3'));

		await userEvent.keyboard('{Escape}');
		await expect.poll(box).toBeNull();
	});

	it('opens the closed groups of a translation comparison above a match, and marks it', async () => {
		await page.viewport(1200, 800);
		const catalog = (lang: string, none: string) => ({
			app: { open: `${lang} open`, save: `${lang} save` },
			vscode: {
				messages: {
					...Object.fromEntries(
						Array.from({ length: 30 }, (_, i) => [`m${i}`, `${lang} ${i}`])
					),
					noneOfThese: none
				}
			}
		});
		await render(Preview, {
			value: {
				en: catalog('en', 'Arbitrary UI: none of these'),
				cs: catalog('cs', 'Arbitrary UI: žádné z nich')
			}
		});
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		const line = () =>
			document.querySelector<HTMLElement>(
				'tr[data-row="vscode.messages.noneOfThese"]'
			);
		// No language lacks a key, so every group starts closed.
		expect(line()).toBeNull();
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await typeQuery('none of these');
		await expect.poll(status).toBe(matchAt('1', '1'));
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(marked)
			.toBe(JSON.stringify(['en', 'vscode', 'messages', 'noneOfThese']));
		const { top, bottom } = line()!.getBoundingClientRect();
		expect(top >= 0 && bottom <= window.innerHeight).toBe(true);
	});

	it('goes to a host’s match in the translations example, opened as the app opens it', async () => {
		await page.viewport(1200, 800);
		const e = examples().find((x) => x.id === 'arbitrary-ui-translations')!;
		const loaded = await loadExample(e);
		const { auiOptions } = documentOptions({
			aui: loaded.auiText,
			folders: loaded.folderAui,
			language: 'en'
		});
		const value = parseResponse(loaded.text).value;
		const { find, stop, shown } = await withHostFind(value, () => ({
			auiOptions
		}));
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		const at = ['en', 'vscode', 'commandsAndSettings'];
		const key = 'config.followCursor.description';
		const line = () =>
			document.querySelector(
				`tr[data-row="${[...at.slice(1), key].join('.')}"]`
			);
		expect(line()).toBeNull();
		find.query = 'Scroll the preview to the value';
		flushSync();
		await expect.poll(() => find.found?.total).toBe(1);
		expect(find.found?.paths[0]).toEqual([...at, key]);
		// The host goes to it as the app does: the find's path, as read.
		await shown.rerender({
			reveal: { path: find.found!.paths[0], occurrence: 0, seq: 1 }
		});
		await expect.poll(marked).toBe(JSON.stringify([...at, key]));
		expect(line()).toBeTruthy();
		stop();
	});

	it('brings a match in a markdown file’s text or tables into view', async () => {
		await page.viewport(1200, 800);
		const sections = ['orders', 'invoices', 'refunds'].map(
			(name) =>
				`## ${name}\n\nRead from localhost.\n\n| Id | Table |\n|---|---|\n| ${name.length} | ${name}_log |\n`
		);
		await render(Preview, { value: parseMarkdown(sections.join('\n')) });
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await typeQuery('localhost');
		await expect.poll(() => hits().length).toBe(3);
		// Each named by the heading it sits under, though a text block holds two sections.
		expect(hits().map((h) => h.split(' | ')[0])).toEqual([
			'orders',
			'invoices',
			'refunds'
		]);
		await userEvent.click(document.querySelectorAll('.au-find-hit')[2]);
		// The paragraph it is in, the second part of that text block (its heading the first).
		await expect.poll(marked).toBe(JSON.stringify(['blocks', 4, 'text', 1]));

		await typeQuery('invoices_log');
		await expect.poll(() => hits().length).toBe(1);
		expect(hits()).toEqual(['invoices › #1 › Table | invoices_log']);
		await userEvent.click(document.querySelectorAll('.au-find-hit')[0]);
		await expect
			.poll(marked)
			.toBe(JSON.stringify(['blocks', 3, 'rows', 0, 'Table']));
	});

	it('marks a host’s match, found in the document as read, where the preview shows it unwrapped', async () => {
		await page.viewport(1200, 800);
		const value = {
			documents: [
				{
					name: 'projects/shop/databases/(default)/documents/orders/ORD-1',
					fields: {
						customer: { stringValue: 'Jan Novak' },
						items: { integerValue: '3' }
					}
				}
			]
		};
		const { find, stop, shown } = await withHostFind(value);
		await expect
			.poll(() => document.body.textContent?.includes('Jan Novak'))
			.toBe(true);
		find.query = 'novak';
		flushSync();
		await expect.poll(() => find.found?.total).toBe(1);
		// Found at documents[0].fields.customer.stringValue; shown at documents[0].customer.
		expect(find.found?.paths[0]).toEqual([
			'documents',
			0,
			'fields',
			'customer',
			'stringValue'
		]);
		const markedAt = () => {
			const r = [...(CSS.highlights.get('au-find') ?? [])][0] as
				| Range
				| undefined;
			return r?.startContainer.parentElement?.closest<HTMLElement>(
				'[data-path]'
			)?.dataset.path;
		};
		await expect
			.poll(markedAt)
			.toBe(JSON.stringify(['documents', 0, 'customer']));
		// The host goes to it by the same path as read.
		await shown.rerender({
			reveal: { path: find.found!.paths[0], occurrence: 0, seq: 1 }
		});
		await expect
			.poll(marked)
			.toBe(JSON.stringify(['documents', 0, 'customer']));
		stop();
	});

	it('a host’s find covers what the select option shows, one match or a list of several', async () => {
		await page.viewport(1200, 800);
		const value = {
			shop: { name: 'Brno Lamps', city: 'Brno' },
			orders: [
				{ id: 1, city: 'Brno', total: 4 },
				{ id: 2, city: 'Praha', total: 9 },
				{ id: 3, city: 'Brno', total: 12 }
			]
		};
		const { find, stop, shown } = await withHostFind(value, (find) => ({
			auiOptions: { $: { select: '$.orders' } },
			onsearchable: (s) =>
				find.setDocument(s.value, undefined, s.scope, s.masks)
		}));
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		find.query = 'brno';
		flushSync();
		// The shop's two are outside what shows: only the orders' are found, by their paths in the document.
		await expect.poll(() => find.found?.total).toBe(2);
		expect(find.found?.paths).toEqual([
			['orders', 0, 'city'],
			['orders', 2, 'city']
		]);
		await expect
			.poll(markedAll)
			.toEqual([
				JSON.stringify(['orders', 0, 'city']),
				JSON.stringify(['orders', 2, 'city'])
			]);

		// Several matches show as a list of them: a match is marked at its place in the list.
		await shown.rerender({
			auiOptions: { $: { select: '$.orders[?@.total > 5]' } }
		});
		await expect.poll(() => find.found?.total).toBe(1);
		expect(find.found?.paths).toEqual([['orders', 2, 'city']]);
		await expect.poll(markedAll).toEqual([JSON.stringify([1, 'city'])]);
		stop();
	});

	it('marks and goes to a match in JSON written in a string, shown as its fields', async () => {
		await page.viewport(1200, 800);
		const fact = (what: string, by: string) =>
			JSON.stringify({ what, by, at: '2026-11-09T16:40:00Z' });
		await render(Preview, {
			value: {
				log: [
					{ id: 926, fact: fact('Two lamps were backordered.', 'support') },
					{ id: 946, fact: fact('No instructions in the parcel.', 'courier') }
				]
			},
			auiOptions: { '$.log': { cards: true } },
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await expect
			.poll(() => document.body.textContent?.includes('Two lamps'), {
				timeout: 3000
			})
			.toBe(true);
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await typeQuery('two');
		await expect.poll(() => hits().length).toBe(1);
		await userEvent.click(document.querySelectorAll('.au-find-hit')[0]);
		// The string has no element of its own: the field of it that shows the word is marked.
		await expect.poll(marked).toBe(JSON.stringify(['log', 0, 'fact', 'what']));
	});

	it('marks every occurrence in markdown, counts them, and steps through each, two in one paragraph', async () => {
		await page.viewport(1200, 800);
		await render(Preview, {
			value: parseMarkdown(
				'# Rules\n\nNever sign. **Never** count twice.\n\n> Never guess.\n'
			)
		});
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await typeQuery('never');
		await expect.poll(status).toBe(matchAt('1', '3'));
		// Each marked where it shows, the bold one too.
		await expect
			.poll(() =>
				[...(CSS.highlights.get('au-find') ?? [])].map((r) =>
					(r as Range).toString()
				)
			)
			.toEqual(['Never', 'Never', 'Never']);
		const paragraph = JSON.stringify(['blocks', 0, 'text', 1]);
		const current = () =>
			[...(CSS.highlights.get('au-find-current') ?? [])].map((r) => {
				const range = r as Range;
				return `${range.toString()}@${range.startOffset}`;
			})[0];
		expect(marked()).toBe(paragraph);
		expect(current()).toBe('Never@0');
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('2', '3'));
		// The second, in the same paragraph, inside the bold.
		expect(marked()).toBe(paragraph);
		await expect.poll(current).toBe('Never@0');
		expect(
			([...CSS.highlights.get('au-find-current')!][0] as Range).startContainer
				.parentElement?.tagName
		).toBe('STRONG');
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('3', '3'));
		await expect.poll(marked).toBe(JSON.stringify(['blocks', 0, 'text', 2]));
		// Back across the paragraph's last.
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(status).toBe(matchAt('2', '3'));
		await expect.poll(marked).toBe(paragraph);
	});

	it('marks every word of a query of several in the value gone to, which is one step', async () => {
		await page.viewport(1200, 800);
		await render(Preview, {
			value: [
				{ customer: 'Ann Berg', city: 'Vienna' },
				{ customer: 'Ann Silva', city: 'Brno' },
				{ customer: 'Berg Ann', city: 'Brno' }
			]
		});
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await typeQuery('ann berg');
		const current = () =>
			[...(CSS.highlights.get('au-find-current') ?? [])].map((r) =>
				(r as Range).toString()
			);
		// As typed, by default: one value, marked whole.
		await expect.poll(status).toBe(matchAt('1', '1'));
		await expect.poll(current).toEqual(['Ann Berg']);
		await userEvent.click(page.getByRole('button', { name: t('find.words') }));
		await expect.poll(status).toBe(matchAt('1', '2'));
		await expect.poll(current).toEqual(['Ann', 'Berg']);
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('2', '2'));
		await expect.poll(current).toEqual(['Berg', 'Ann']);
	});

	it('moves through the matches with the arrows, back to the box from the first', async () => {
		await openSearch();
		await typeQuery('zofie');
		await expect.poll(() => hits().length).toBe(3);
		const focusedHit = () =>
			(document.activeElement as HTMLElement | null)?.dataset.hit;
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(focusedHit).toBe('0');
		await userEvent.keyboard('{ArrowDown}');
		expect(focusedHit()).toBe('1');
		await userEvent.keyboard('{End}');
		expect(focusedHit()).toBe('2');
		await userEvent.keyboard('{ArrowDown}');
		expect(focusedHit()).toBe('2');
		await userEvent.keyboard('{Home}');
		expect(focusedHit()).toBe('0');
		await userEvent.keyboard('{ArrowUp}');
		expect(document.activeElement).toBe(box());
		await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
		await expect.poll(marked).toBe(JSON.stringify(['orders', 27, 'customer']));
	});

	it('reads a regular expression when asked, and says when the pattern is none', async () => {
		await render(Preview, { value: doc });
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await typeQuery('ORD-10[0-2]5');
		await expect.poll(status).toBe(t('find.noMatches'));
		await userEvent.click(page.getByRole('button', { name: t('find.regex') }));
		await expect
			.poll(hits)
			.toEqual([
				'Orders › #6 › ID | ORD-1005',
				'Orders › #16 › ID | ORD-1015',
				'Orders › #26 › ID | ORD-1025'
			]);
		await typeQuery('ORD-(');
		await expect
			.poll(() => document.querySelector('.au-find [role=alert]')?.textContent)
			.toContain(t('find.invalid'));
	});

	/** Finds "item" in a list of 2,500 items, each a match, and waits for the first. */
	const findInMany = async () => {
		const many = Array.from({ length: 2500 }, (_, i) => ({
			name: `item ${i}`
		}));
		await render(Preview, { value: many });
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await typeQuery('item');
		await expect.poll(status).toBe(matchAt('1', '2,500'));
	};

	it('finds a value by what the page shows of it, marked there, as well as by what is written', async () => {
		await render(Preview, {
			value: Array.from({ length: 3 }, (_, i) => ({
				code: 'PRS'[i],
				placed: `2026-0${i + 1}-15T10:00:00Z`
			})),
			auiOptions: { code: { values: { P: 'Paid', R: 'Refunded' } } },
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await typeQuery('Refun');
		await expect.poll(status).toBe(matchAt('1', '1'));
		expect(hits()[0]).toContain('Refunded');
		await expect.poll(marked).toBe(JSON.stringify([1, 'code']));
		expect(current()!.toString()).toBe('Refun');
		await typeQuery('Feb 15');
		await expect.poll(marked).toBe(JSON.stringify([1, 'placed']));
		// The day as written, on no page.
		await typeQuery('2026-02');
		await expect.poll(status).toBe(matchAt('1', '1'));
	});

	it('lists a field’s name that comes after thousands of matching values, and steps to it', async () => {
		const many = [
			...Array.from({ length: 2500 }, (_, i) => ({ name: `item ${i}` })),
			{ name: 'last', item: 'lamp' }
		];
		await render(Preview, { value: many });
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await typeQuery('item');
		await expect.poll(status).toBe(matchAt('1', '2,501'));
		expect(hits()).toHaveLength(1001);
		const field = [...document.querySelectorAll('.au-find-hit')].at(-1)!;
		expect(field.querySelector('.text')?.textContent?.trim()).toBe('item');
		await userEvent.click(field);
		await expect.poll(status).toBe(matchAt('2,501', '2,501'));
		await userEvent.click(box()!);
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(status).toBe(matchAt('2,500', '2,501'));
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('2,501', '2,501'));
	});

	it('lists the first thousand, counts the rest, and steps on past them and back round to the last', async () => {
		await findInMany();
		expect(hits()).toHaveLength(1000);
		expect(document.querySelector('.au-find-results')?.textContent).toContain(
			t('find.listed', { listed: '1,000', n: '2,500' })
		);

		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(status).toBe(matchAt('2,500', '2,500'));
		await expect.poll(marked).toBe(JSON.stringify([2499, 'name']));
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('1', '2,500'));

		await userEvent.click(document.querySelectorAll('.au-find-hit')[999]);
		await expect.poll(status).toBe(matchAt('1,000', '2,500'));
		await userEvent.click(box()!);
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('1,001', '2,500'));
		await expect.poll(marked).toBe(JSON.stringify([1000, 'name']));
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(status).toBe(matchAt('1,000', '2,500'));
		await expect.poll(marked).toBe(JSON.stringify([999, 'name']));
	});
});

describe('each word anywhere', () => {
	beforeEach(() => pagePicks.set(PICKS.findList, 'on'));
	afterEach(() => pagePicks.set(PICKS.findList, 'off'));

	const wordsButton = () => page.getByRole('button', { name: t('find.words') });

	it('finds the 2000 orders with Vienna and shipped in different columns, a row a match', async () => {
		await page.viewport(1200, 800);
		const e = examples().find((x) => x.id === '2000-orders')!;
		const value = parseResponse((await loadExample(e)).text).value as Record<
			string,
			unknown
		>[];
		const has = (row: Record<string, unknown>, w: string) =>
			Object.values(row).some((v) => String(v).toLowerCase().includes(w));
		const rows = value.filter((r) => has(r, 'vienna') && has(r, 'shipped'));
		const n = rows.length.toLocaleString('en-US');
		await openSearch({}, value);
		await typeQuery('Vienna shipped');
		// As typed, one value holds the text: none does.
		await expect.poll(status).toBe(t('find.noMatches'));
		await userEvent.click(wordsButton());
		await expect.poll(status).toBe(matchAt('1', n));
		expect(rows[0].orderNumber).toBe('ORD-202600002');
		await expect.poll(() => hits()[0]).toBe('#2 | Vienna · shipped');
		await expect.poll(marked).toBe(JSON.stringify([1, 'city']));
		// Through the row's values, then on to the next row.
		await userEvent.keyboard('{Enter}');
		await expect.poll(marked).toBe(JSON.stringify([1, 'status']));
		expect(status()).toBe(matchAt('1', n));
		await userEvent.keyboard('{Enter}');
		await expect.poll(status).toBe(matchAt('2', n));
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.poll(status).toBe(matchAt('1', n));
		await expect.poll(marked).toBe(JSON.stringify([1, 'status']));
	});

	it('finds a word in a row’s nested list, and none with a word the row lacks', async () => {
		await page.viewport(1200, 800);
		await render(Preview, {
			value: [
				{
					id: 'ORD-1',
					city: 'Vienna',
					items: [{ name: 'Desk lamp' }, { name: 'Chair' }]
				},
				{ id: 'ORD-2', city: 'Brno', items: [{ name: 'Floor lamp' }] }
			],
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await userEvent.click(wordsButton());
		await typeQuery('vienna lamp');
		await expect.poll(status).toBe(matchAt('1', '1'));
		await userEvent.keyboard('{Enter}');
		await expect.poll(marked).toBe(JSON.stringify([0, 'items', 0, 'name']));
		await typeQuery('brno chair');
		await expect.poll(status).toBe(t('find.noMatches'));
	});

	it('takes a file with no list at its top as one', async () => {
		await render(Preview, {
			value: { name: 'shop', server: { host: 'vienna.example' } },
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await userEvent.click(page.getByRole('button', { name: t('find.open') }));
		await userEvent.click(wordsButton());
		await typeQuery('shop vienna');
		await expect.poll(status).toBe(matchAt('1', '1'));
		await expect
			.poll(() => hits()[0])
			.toBe(`${t('find.wholeDocument')} | shop · vienna.example`);
	});
});

describe('ValueSearch', () => {
	it('ends a worker a regular expression holds, says so, and searches again with a new one', async () => {
		const search = new ValueSearch(300);
		// Exponential backtracking: (a+)+ against a run of a's that ends in something else.
		search.setDocument({ evil: `${'a'.repeat(40)}!`, fine: 'abc' });
		search.search({ text: '^(a+)+$', regex: true });
		await expect.poll(() => search.problem).toBe('slow');
		expect(search.searching).toBe(false);
		search.search({ text: 'ab', regex: true });
		await expect
			.poll(() => search.found.hits.map((h) => h.path))
			.toEqual([['fine']]);
		expect(search.problem).toBeUndefined();
		search.destroy();
	});

	it('drops a search typed over: only the latest query answers', async () => {
		const search = new ValueSearch();
		search.setDocument(Array.from({ length: 50_000 }, (_, i) => `row ${i}`));
		search.search({ text: 'row' });
		search.search({ text: 'row 4999' });
		await expect.poll(() => search.searching).toBe(false);
		// The text as typed: row 4999, and row 49990 to 49999.
		expect(search.total).toBe(11);
		search.destroy();
	});
});
