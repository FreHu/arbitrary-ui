import { watchCopies } from '../clipboard-testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { numberSpellings } from '@arbitrary-ui/core/infer/spelling';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import Outline from './Outline.svelte';
import {
	currentHeading,
	headingEntries,
	renderOnce,
	renderView
} from '../table-testing';
import type { Rendered } from '../render-once.svelte';
import type { ComponentProps } from 'svelte';
import '../layout.css';

const doc = {
	name: 'Order book',
	open: true,
	note: null,
	orders: Array.from({ length: 250 }, (_, i) => ({ id: i, amount: i * 10 })),
	meta: { owner: { name: 'Ana' } }
};

/** Finds the drawn line at `path`: each segment is the next line one level deeper with that key. */
function lineOf(path: (string | number)[]): HTMLElement | null {
	const lines = [...document.querySelectorAll<HTMLElement>('[data-outline]')];
	let at = 0;
	if (!lines.length) return null;
	for (const [i, segment] of path.entries()) {
		const depth = i + 1;
		let found = -1;
		for (let j = at + 1; j < lines.length; j++) {
			const d = Number(lines[j].dataset.depth);
			if (d < depth) break;
			const key = lines[j].querySelector('.au-outline-key, .au-outline-index');
			if (d === depth && key?.textContent?.trim() === String(segment)) {
				found = j;
				break;
			}
		}
		if (found < 0) return null;
		at = found;
	}
	return lines[at];
}

describe('Outline', () => {
	// A test that scrolled the page leaves it scrolled. Removing its outline shortens the page, and
	// the scroll that follows is dispatched a frame later: in the next test, after a menu has opened,
	// which a scroll closes.
	beforeEach(async () => {
		scrollTo(0, 0);
		await new Promise(requestAnimationFrame);
	});

	it('wraps a long key in under half the line, leaving its value the rest', async () => {
		await page.viewport(600, 600);
		const long =
			'зеленого цвета (also accepted: зелёного цвета, зеленый, зелёный, зеленая, зелёная, зеленое, зелёное)';
		await render(Outline, {
			value: {
				[long]: `\`${long}\` (also accepted: \`зелёного цвета\`)`,
				[`${long} again`]: {}
			}
		});
		const line = lineOf([long])!;
		const key = line.querySelector<HTMLElement>('.named')!;
		const value = line.querySelector<HTMLElement>('.value')!;
		const width = line.getBoundingClientRect().width;
		expect(key.getBoundingClientRect().width).toBeLessThanOrEqual(width * 0.46);
		expect(value.getBoundingClientRect().width).toBeGreaterThan(width * 0.45);
		// A key with no value beside it stays inside the line too.
		const alone = lineOf([`${long} again`])!;
		expect(alone.scrollWidth).toBeLessThanOrEqual(alone.clientWidth + 1);
	});

	it('keeps the sign of a negative zero', async () => {
		await render(Outline, { value: { zero: -0 } });
		expect(lineOf(['zero'])?.textContent).toContain('-0');
	});

	it('writes NaN and Infinity as they are, as the search reads them', async () => {
		await render(Outline, { value: { nan: NaN, inf: -Infinity } });
		expect(lineOf(['nan'])?.textContent).toContain('NaN');
		expect(lineOf(['inf'])?.textContent).toContain('-Infinity');
	});

	it('shows an empty object or list as a value, with nothing to open', async () => {
		await render(Outline, { value: { tags: [], extra: {} } });
		// The colon after the key is CSS, not text.
		expect(lineOf(['tags'])?.textContent?.replace(/\s/g, '')).toBe('tags[]');
		expect(lineOf(['extra'])?.textContent?.replace(/\s/g, '')).toBe('extra{}');
		expect(lineOf(['tags'])?.querySelector('[aria-expanded]')).toBeNull();
	});

	it('opens an object with a click and pages a long list', async () => {
		await render(Outline, { value: doc });
		await page.getByRole('button', { name: /owner/ }).click();
		await expect.element(page.getByText('"Ana"')).toBeVisible();
		expect(lineOf(['orders', 99])).not.toBeNull();
		expect(lineOf(['orders', 100])).toBeNull();
		await page
			.getByRole('button', {
				name: t('value.showMoreOf', { step: '100', n: '150' })
			})
			.click();
		expect(lineOf(['orders', 199])).not.toBeNull();
	});

	const altDown = (el: Element | null) =>
		el?.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, altKey: true })
		);

	it('gives a line its path as Alt goes down on it, only when asked', async () => {
		await render(Outline, { value: doc, markPaths: true });
		altDown(lineOf(['meta', 'owner']));
		expect(lineOf(['meta', 'owner'])?.dataset.path).toBe('["meta","owner"]');
		document.body.innerHTML = '';
		await render(Outline, { value: doc });
		altDown(lineOf(['name']));
		expect(lineOf(['name'])?.dataset.path).toBeUndefined();
	});

	it('cuts a long value short until asked for the rest', async () => {
		const cover = `data:image/jpeg;base64,${'A'.repeat(5000)}`;
		await render(Outline, { value: { cover } });
		const text = () => lineOf(['cover'])!.textContent;
		// 280 characters, the opening quote among them.
		expect(text()).toContain(`${JSON.stringify(cover).slice(0, 280)}…`);
		expect(text()).not.toContain('A'.repeat(300));
		await page.getByRole('button', { name: '+4745 chars' }).click();
		expect(text()).toContain(`${cover}"`);
		await page.getByRole('button', { name: 'less' }).click();
		expect(text()).not.toContain('A'.repeat(300));
	});

	it('shows a number as written in the text, where it is given the text', async () => {
		const text = '{"zero": -0, "price": 1.50, "big": 1E5, "plain": 7}';
		await render(Outline, {
			value: JSON.parse(text) as unknown,
			spellings: (path, limit) => numberSpellings(text, 'json', path, limit)
		});
		const shownAs = (k: string) =>
			lineOf([k])?.querySelector('.au-outline-value')?.textContent?.trim();
		expect([
			shownAs('zero'),
			shownAs('price'),
			shownAs('big'),
			shownAs('plain')
		]).toEqual(['-0', '1.50', '1E5', '7']);
	});

	const rightClick = (path: (string | number)[]) =>
		lineOf(path)!.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				clientX: 10,
				clientY: 10
			})
		);

	it('expands a document nested thousands of levels deep 32 levels down, no further', async () => {
		const DEPTH = 5000;
		let deep: unknown = 'bottom';
		for (let i = 0; i < DEPTH; i++) deep = { next: deep };
		await render(Outline, { value: { deep } });
		rightClick(['deep']);
		// From the keyboard: the arrow reaches the menu's first item. A click would scroll it into
		// view, and a scroll closes the menu.
		await expect
			.poll(() => document.activeElement?.getAttribute('role'))
			.toBe('menu');
		await userEvent.keyboard('{ArrowDown}');
		await expect
			.element(page.getByRole('menuitem', { name: t('common.expandAll') }))
			.toHaveFocus();
		await userEvent.keyboard('{Enter}');
		const deepest = () =>
			Math.max(
				...[...document.querySelectorAll<HTMLElement>('[data-outline]')].map(
					(l) => Number(l.dataset.depth)
				)
			);
		// `deep` is at depth 1; it and the 31 levels under it open, so lines reach depth 33.
		await expect.poll(deepest).toBe(33);
		expect(page.getByText('"bottom"').query()).toBeNull();
	});

	it('searches keys and values, opening the way to each match in turn', async () => {
		const value = {
			team: [
				{ name: 'Ana', city: 'Brno' },
				{ name: 'Žofie', city: 'Košice' },
				{
					name: 'Petr',
					city: 'Brno',
					manager: { name: 'Ana Brno' }
				}
			]
		};
		await render(Outline, { value });
		await page.getByRole('searchbox').fill('brno');
		// The first match is brought into view, closed rows opened to reach it.
		await expect.element(page.getByText('1 of 3')).toBeInTheDocument();
		expect(lineOf(['team', 0, 'city'])?.classList).toContain(
			'au-outline-current'
		);
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText('2 of 3')).toBeInTheDocument();
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => lineOf(['team', 2, 'manager', 'name'])?.classList)
			.toContain('au-outline-current');
		expect(lineOf(['team', 0, 'city'])?.classList).toContain(
			'au-outline-match'
		);
		// Past the last, back to the first; Shift+Enter goes back.
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText('1 of 3')).toBeInTheDocument();
		await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
		await expect.element(page.getByText('3 of 3')).toBeInTheDocument();

		await page.getByRole('searchbox').fill('zofie');
		await expect
			.element(page.getByText(t('find.matchAt', { at: '1', n: '1' })))
			.toBeInTheDocument();
		// The text as typed, as the preview's document search reads a query; every word with its switch.
		await page.getByRole('searchbox').fill('ana brno');
		await expect
			.element(page.getByText(t('find.matchAt', { at: '1', n: '1' })))
			.toBeInTheDocument();
		expect(lineOf(['team', 2, 'manager', 'name'])?.classList).toContain(
			'au-outline-current'
		);
		await page.getByRole('searchbox').fill('brno ana');
		await expect
			.element(page.getByText(t('find.noMatches')))
			.toBeInTheDocument();
		await userEvent.click(page.getByRole('button', { name: t('find.words') }));
		await expect
			.element(page.getByText(t('find.matchAt', { at: '1', n: '1' })))
			.toBeInTheDocument();
		await userEvent.click(page.getByRole('button', { name: t('find.words') }));
		// A field's name: once, at its first line, however many rows have it.
		await page.getByRole('searchbox').fill('manager');
		await expect
			.element(page.getByText(t('find.matchAt', { at: '1', n: '1' })))
			.toBeInTheDocument();
		await page.getByRole('searchbox').fill('nowhere');
		await expect
			.element(page.getByText(t('find.noMatches')))
			.toBeInTheDocument();
	});

	it('shows only a line’s object or list from its menu, where the host can; a value has no such line', async () => {
		const picked = vi.fn();
		await render(Outline, { value: doc, onshowonly: picked });
		await expect.element(page.getByText('"Order book"')).toBeVisible();
		rightClick(['meta']);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await page.getByRole('menuitem', { name: t('select.showOnly') }).click();
		expect(picked).toHaveBeenCalledWith(['meta']);
		rightClick(['name']);
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(
			page.getByRole('menuitem', { name: t('select.showOnly') }).query()
		).toBeNull();
	});

	describe('of an order book', () => {
		let shown: Rendered<ComponentProps<typeof Outline>>;
		renderOnce(async () => {
			shown = await renderView(Outline, { value: doc });
			await expect.element(page.getByText('"Order book"')).toBeVisible();
		});

		it('copies a line’s path from its menu', async () => {
			const copies = watchCopies();
			rightClick(['orders', 3]);
			await page.getByRole('menuitem', { name: t('common.copyPath') }).click();
			await expect.poll(copies.lastText).toBe('$.orders[3]');
			copies.restore();
		});

		it('expands and collapses everything below a line from its menu', async () => {
			rightClick(['meta']);
			await page.getByRole('menuitem', { name: t('common.expandAll') }).click();
			await expect.poll(() => lineOf(['meta', 'owner', 'name'])).not.toBeNull();
			rightClick(['meta']);
			await page
				.getByRole('menuitem', { name: t('common.collapseAll') })
				.click();
			await expect.poll(() => lineOf(['meta', 'owner'])).toBeNull();
			// Opened again, what was below stays closed.
			await page.getByRole('button', { name: /meta/ }).click();
			expect(lineOf(['meta', 'owner'])).not.toBeNull();
			expect(lineOf(['meta', 'owner', 'name'])).toBeNull();
		});

		it('opens the way to a revealed path, past the items shown', async () => {
			await shown.rerender({
				reveal: { path: ['orders', 230, 'amount'], seq: 1 }
			});
			await expect.poll(() => lineOf(['orders', 230, 'amount'])).not.toBeNull();
			await expect
				.poll(() =>
					lineOf(['orders', 230, 'amount'])?.classList.contains(
						'au-outline-flash'
					)
				)
				.toBe(true);
		});

		// Opens and closes lines: last. Needs meta open and owner closed, as the page started.
		it('moves, opens and closes from the keyboard, as a file tree does', async () => {
			const focused = () => document.activeElement?.closest('[data-outline]');
			const expanded = (path: (string | number)[]) =>
				lineOf(path)?.getAttribute('aria-expanded');
			const press = (keys: string) => userEvent.keyboard(keys);
			// One tab stop: Tab reaches the tree at its first line; so does the arrow from the search box.
			await page.getByRole('searchbox').click();
			for (let i = 0; i < 10 && focused() !== lineOf([]); i++)
				await press('{Tab}');
			expect(focused()).toBe(lineOf([]));
			expect(
				document.querySelectorAll('[role=treeitem][tabindex="0"]')
			).toHaveLength(1);
			expect(expanded([])).toBe('true');
			await page.getByRole('searchbox').click();
			await press('{ArrowDown}');
			await expect.poll(focused).toBe(lineOf([]));

			// meta is open (a small top level opens its children), so the last line is owner, closed.
			await press('{End}');
			await expect.poll(focused).toBe(lineOf(['meta', 'owner']));
			expect(expanded(['meta', 'owner'])).toBe('false');
			// Right opens it, then steps into its first child.
			await press('{ArrowRight}');
			await expect.poll(() => lineOf(['meta', 'owner', 'name'])).not.toBeNull();
			expect(expanded(['meta', 'owner'])).toBe('true');
			await press('{ArrowRight}');
			await expect.poll(focused).toBe(lineOf(['meta', 'owner', 'name']));
			// Left steps out to the parent, then closes it, then steps out of a closed one.
			await press('{ArrowLeft}');
			await expect.poll(focused).toBe(lineOf(['meta', 'owner']));
			await press('{ArrowLeft}');
			await expect.poll(() => lineOf(['meta', 'owner', 'name'])).toBeNull();
			await press('{ArrowLeft}');
			await expect.poll(focused).toBe(lineOf(['meta']));
			// Enter closes and opens, as a click does.
			await press('{Enter}');
			await expect.poll(() => expanded(['meta'])).toBe('false');
			await press('{Enter}');
			await expect.poll(() => expanded(['meta'])).toBe('true');

			await press('{Home}');
			await expect.poll(focused).toBe(lineOf([]));
			await press('{ArrowDown}');
			await expect.poll(focused).toBe(lineOf(['name']));
			// The line's menu from the keyboard, on its first item; Esc closes it, focus back on the line.
			const at = document.activeElement;
			await press('{Shift>}{F10}{/Shift}');
			await expect
				.element(page.getByRole('menuitem', { name: t('common.copyPath') }))
				.toBeInTheDocument();
			await expect
				.poll(() => document.activeElement?.getAttribute('role'))
				.toMatch(/^menuitem/);
			await press('{Escape}');
			await expect.poll(() => document.querySelector('[role=menu]')).toBeNull();
			expect(document.activeElement).toBe(at);
		});
	});
});

describe('Outline of a markdown file', () => {
	const md = parseMarkdown(
		[
			'# Changelog',
			'Intro.',
			'## 3.4.2',
			'### Added',
			'- CSV export',
			'### Fixed',
			'```sql\nselect 1\n```',
			'## 3.4.1',
			'Text.'
		].join('\n\n')
	);
	const entries = headingEntries;
	const current = currentHeading;

	it('lists its headings, not the blocks they are read into', async () => {
		await render(Outline, { value: md });
		await expect
			.poll(entries)
			.toEqual(['Changelog', '3.4.2', 'Added', 'Fixed', '3.4.1']);
		expect(document.body.textContent).not.toContain('blocks');
		const indent = (text: string) =>
			getComputedStyle(
				[...document.querySelectorAll<HTMLElement>('.au-heading-entry')]
					.find((e) => e.textContent?.trim() === text)!
					.closest('li')!
			).paddingLeft;
		expect(parseFloat(indent('Added'))).toBeGreaterThan(
			parseFloat(indent('3.4.2'))
		);
	});

	it('marks the heading a revealed place sits under, and goes to one on a click', async () => {
		const ongo = vi.fn();
		const { rerender } = await render(Outline, {
			value: md,
			markPaths: true,
			ongo
		});
		// The SQL block, under "Fixed".
		await rerender({ reveal: { path: ['blocks', 0, 'text', 6], seq: 1 } });
		await expect.poll(current).toBe('Fixed');
		const entry = page.getByRole('button', { name: '3.4.1' });
		await expect
			.element(entry)
			.toHaveAttribute('data-path', JSON.stringify(['blocks', 0, 'text', 7]));
		await entry.click();
		expect(ongo).toHaveBeenCalledWith(['blocks', 0, 'text', 7]);
		await expect.poll(current).toBe('3.4.1');
	});

	it('shows its headings as a list at once, with no rail to open it from', async () => {
		await render(Outline, { value: md });
		await expect
			.poll(() => document.querySelectorAll('.au-heading-entry').length)
			.toBe(5);
		expect(document.querySelector('.au-heading-rail')).toBeNull();
	});

	it('says when there are none', async () => {
		await render(Outline, { value: parseMarkdown('Just text.\n') });
		await expect
			.element(page.getByText(t('document.noHeadings')))
			.toBeVisible();
	});
});
