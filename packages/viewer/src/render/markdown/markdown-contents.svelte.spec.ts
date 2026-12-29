import { afterEach, describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import {
	currentDash,
	currentHeading,
	headingEntries,
	openHeadings,
	renderOnce,
	showMarkdown
} from '../table-testing';
import '../layout.css';

/** Holds a long document: a title, twelve sections each with a subsection, text enough to scroll. */
const LONG = [
	'# Release notes',
	...Array.from({ length: 12 }, (_, i) =>
		[
			`## Version ${i + 1}`,
			'Words. '.repeat(200),
			`### Fixed in ${i + 1}`,
			'More words. '.repeat(120)
		].join('\n\n')
	)
].join('\n\n');

const nav = () =>
	page.getByRole('navigation', { name: t('document.onThisPage') });
const entries = headingEntries;
const current = currentHeading;
/** Gives the list's filter box once it shows, opening the list again where a late scroll closed it. */
async function searchbox() {
	await expect
		.poll(() => {
			openHeadings();
			return document.querySelector('.au-heading-popup input');
		})
		.not.toBeNull();
	return page.getByRole('searchbox');
}
const headingTop = (text: string) =>
	[...document.querySelectorAll('h2, h3')]
		.find((h) => h.textContent === text)!
		.getBoundingClientRect().top;

// Waits out the scroll's event too: it would close the next test's list of headings.
afterEach(async () => {
	window.scrollTo(0, 0);
	await new Promise(requestAnimationFrame);
	await new Promise(requestAnimationFrame);
});

describe("a markdown document's outline", () => {
	describe('of a long document', () => {
		renderOnce(async () => {
			await page.viewport(1400, 800);
			await showMarkdown(LONG);
			await expect.element(nav()).toBeVisible();
		});

		it('draws a dash for the title and each section, in order down the rail as in the page', () => {
			const dashes = [
				...document.querySelectorAll<HTMLElement>('.au-heading-dash')
			];
			expect(dashes).toHaveLength(13);
			const at = dashes.map((d) => Number(d.style.getPropertyValue('--at')));
			expect(at[0]).toBeLessThan(0.02);
			expect(at).toEqual([...at].sort((a, b) => a - b));
			// Each section is as long as the next: the dashes are evenly apart.
			expect(at[7] - at[6]).toBeCloseTo(at[2] - at[1], 2);
			expect(currentDash()).toBe(1);
		});

		it('lists every heading from the rail, the title at the sections’ indent', async () => {
			await expect.poll(() => entries().length).toBe(25);
			expect(entries().slice(0, 3)).toEqual([
				'Release notes',
				'Version 1',
				'Fixed in 1'
			]);
			expect(current()).toBe('Version 1');
			const depth = (text: string) =>
				[...document.querySelectorAll<HTMLElement>('.au-heading-popup li')]
					.find((li) => li.textContent?.trim() === text)
					?.style.getPropertyValue('--depth');
			expect(depth('Release notes')).toBe(depth('Version 1'));
			expect(depth('Fixed in 1')).not.toBe(depth('Version 1'));
			await userEvent.keyboard('{Escape}');
			await expect
				.poll(() => document.querySelector('.au-heading-popup'))
				.toBeNull();
		});

		it('goes back to the top from the title', async () => {
			window.scrollTo(0, headingTop('Version 4') + window.scrollY);
			await expect.poll(current).toBe('Version 4');
			await nav()
				.getByRole('button', { name: 'Release notes', exact: true })
				.click();
			await expect.poll(() => window.scrollY).toBeLessThan(20);
		});

		it('marks the section being read as the text scrolls, on the rail and in the list', async () => {
			const y = headingTop('Version 5') + window.scrollY;
			window.scrollTo(0, y - 10);
			await expect.poll(currentDash).toBe(5);
			await expect.poll(current).toBe('Version 5');
			window.scrollTo(0, headingTop('Fixed in 5') + window.scrollY - 10);
			await expect.poll(current).toBe('Fixed in 5');
			// A subsection's dash is its section's.
			expect(currentDash()).toBe(5);
		});

		it('goes to a heading on a click, and closes the list', async () => {
			await expect.poll(() => entries().length).toBe(25);
			// Found through the filter: further down, it's out of the list's view.
			await userEvent.fill(await searchbox(), 'version 9');
			await nav()
				.getByRole('button', { name: 'Version 9', exact: true })
				.click();
			await expect
				.poll(() => Math.abs(headingTop('Version 9')))
				.toBeLessThan(1);
			expect(document.querySelector('.au-heading-popup')).toBeNull();
			await expect.poll(current).toBe('Version 9');
			// The rail stays on screen beside the text.
			expect(
				document.querySelector('.au-contents')!.getBoundingClientRect().top
			).toBeGreaterThanOrEqual(0);
		});

		it('filters the list by its words when it doesn’t fit', async () => {
			await expect.poll(() => entries().length).toBe(25);
			const search = await searchbox();
			await expect.element(search).toBeVisible();
			await userEvent.fill(search, 'fixed in 1');
			await expect
				.poll(entries)
				.toEqual(['Fixed in 1', 'Fixed in 10', 'Fixed in 11', 'Fixed in 12']);
			await userEvent.fill(search, 'nothing like it');
			await expect.poll(entries).toEqual([]);
			await expect
				.element(page.getByText(t('document.noHeadingMatches')))
				.toBeVisible();
			await userEvent.fill(search, '');
			await userEvent.keyboard('{Escape}');
		});

		it('goes to the heading of the dash a mouse clicks, its entry in the list’s middle before', async () => {
			// On the rail at the dash's height: the dash itself is a line too thin to point at alone.
			const railEl = document.querySelector<HTMLElement>('.au-heading-rail')!;
			const position = {
				x: railEl.offsetWidth / 2,
				y:
					document
						.querySelectorAll('.au-heading-dash')[6]
						.getBoundingClientRect().top - railEl.getBoundingClientRect().top
			};
			const dash = {
				hover: () => page.elementLocator(railEl).hover({ position }),
				// The mouse's own click, where it points: the provider's click with a position lands elsewhere on the rail.
				click: () =>
					railEl.dispatchEvent(
						new PointerEvent('click', { bubbles: true, pointerType: 'mouse' })
					)
			};
			await dash.hover();
			await expect
				.poll(
					() => document.querySelector('.au-heading-entry.pointed')?.textContent
				)
				.toBe('Version 6');
			// Off the middle by less than an entry's height, once the list has scrolled.
			await expect
				.poll(() => {
					const list = document.querySelector('.au-heading-popup ol')!;
					const entry = list.querySelector('.pointed')!.getBoundingClientRect();
					const box = list.getBoundingClientRect();
					const off = entry.top + entry.height / 2 - (box.top + box.height / 2);
					return Math.abs(off) < entry.height;
				})
				.toBe(true);
			dash.click();
			await expect
				.poll(() => Math.abs(headingTop('Version 6')))
				.toBeLessThan(1);
			expect(document.querySelector('.au-heading-popup')).toBeNull();
		});

		it('opens the list on a mouse pointing at the rail', async () => {
			await page
				.elementLocator(document.querySelector('.au-heading-rail')!)
				.hover();
			await expect
				.poll(() => document.querySelector('.au-heading-popup'))
				.not.toBeNull();
			await page.elementLocator(document.querySelector('h1')!).hover();
			await expect
				.poll(() => document.querySelector('.au-heading-popup'))
				.toBeNull();
		});

		it('hides and shows again from the button in the document’s corner', async () => {
			const button = page.getByRole('button', {
				name: t('document.outline'),
				exact: true
			});
			await expect.element(button).toHaveAttribute('aria-pressed', 'true');
			await button.click();
			await expect
				.poll(() => document.querySelector('.au-contents'))
				.toBeNull();
			await expect.element(button).toHaveAttribute('aria-pressed', 'false');
			await button.click();
			await expect.element(nav()).toBeVisible();
		});
	});

	it('has none for a document with two headings', async () => {
		await page.viewport(1400, 800);
		await showMarkdown('# Notes\n\n## One\n\nText.\n\n## Two\n\nText.\n');
		await expect.element(page.getByText('Text.').first()).toBeVisible();
		expect(document.querySelector('.au-contents')).toBeNull();
	});

	it('has no filter box over a list that fits', async () => {
		await page.viewport(1400, 800);
		await showMarkdown(
			'# Notes\n\n## One\n\nText.\n\n## Two\n\nText.\n\n## Three\n\nText.\n'
		);
		await expect.poll(headingEntries).toEqual(['Notes', 'One', 'Two', 'Three']);
		expect(document.querySelector('.au-heading-popup input')).toBeNull();
	});

	it('keeps the rail beside the text in a narrow window', async () => {
		await page.viewport(600, 800);
		await showMarkdown(LONG);
		await expect.element(nav()).toBeVisible();
		const rail = document.querySelector('.au-heading-rail')!;
		expect(rail.getBoundingClientRect().left).toBeGreaterThan(
			document.querySelector('h2')!.getBoundingClientRect().left
		);
		await expect.poll(() => entries().length).toBe(25);
	});
});

describe('the list of headings a mouse opens from the rail', () => {
	const box = (selector: string) =>
		document.querySelector(selector)!.getBoundingClientRect();
	/** Points at the rail `at` of the way down what shows of it, and gives the height that is on the screen. */
	async function pointAt(at: number) {
		const rail = box('.au-heading-rail');
		// Clear of the 8px a popup keeps off the window's edges.
		const y = 12 + (Math.min(rail.height, innerHeight - rail.top) - 24) * at;
		await page
			.elementLocator(document.querySelector('.au-heading-rail')!)
			.hover({ position: { x: rail.width / 2, y } });
		await expect
			.poll(() => document.querySelector('.au-heading-popup'))
			.not.toBeNull();
		return rail.top + y;
	}
	/** Holds what no line of the list has room for: shown on one, it made the list wider than its place. */
	const WIDE =
		'A heading with more words than the list of headings has room for';
	const SHORT = ['# Notes', `## ${WIDE}`, '## Two', '## Three'].join(
		`\n\n${'Words. '.repeat(400)}\n\n`
	);

	describe.each([
		['a wide window', 1100],
		['a narrow one', 460],
		['one narrower than the list', 260]
	])('in %s', (_, width) => {
		it.each([
			['a long list, at the rail’s top', `${LONG}\n\n## ${WIDE}`, 0],
			['a long list, in its middle', `${LONG}\n\n## ${WIDE}`, 0.5],
			['a long list, at its foot', `${LONG}\n\n## ${WIDE}`, 1],
			['a short list, at the rail’s top', SHORT, 0],
			['a short list, in its middle', SHORT, 0.5],
			['a short list, at its foot', SHORT, 1]
		])('touches the rail at the pointer: %s', async (_, text, at) => {
			await page.viewport(width, 700);
			await showMarkdown(text);
			await expect.element(nav()).toBeVisible();
			const y = await pointAt(at);
			const list = box('.au-heading-popup');
			expect(Math.abs(list.right - box('.au-heading-rail').left)).toBeLessThan(
				1
			);
			expect(list.left).toBeGreaterThanOrEqual(0);
			expect(list.top).toBeGreaterThanOrEqual(0);
			expect(list.bottom).toBeLessThanOrEqual(innerHeight);
			// Straight across from the rail is the list: the pointer goes into it over nothing else.
			expect(list.top).toBeLessThanOrEqual(y);
			expect(list.bottom).toBeGreaterThanOrEqual(y);
		});
	});

	it('follows the mouse along the rail once it is past the list', async () => {
		await page.viewport(1100, 700);
		await showMarkdown(SHORT);
		await expect.element(nav()).toBeVisible();
		await pointAt(1);
		const low = box('.au-heading-popup').top;
		const y = await pointAt(0);
		await expect
			.poll(() => box('.au-heading-popup').top)
			.toBeLessThanOrEqual(y);
		expect(low).toBeGreaterThan(y);
		expect(box('.au-heading-popup').bottom).toBeGreaterThan(y);
	});

	it('opens beside the rail from the keyboard too', async () => {
		await page.viewport(1100, 700);
		await showMarkdown(SHORT);
		await expect.element(nav()).toBeVisible();
		document.querySelector<HTMLElement>('.au-heading-rail')!.focus();
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => document.querySelector('.au-heading-popup'))
			.not.toBeNull();
		const list = box('.au-heading-popup');
		const rail = box('.au-heading-rail');
		expect(Math.abs(list.right - rail.left)).toBeLessThan(1);
		expect(Math.abs(list.top - rail.top)).toBeLessThan(1);
	});
});

describe('a table of contents the text asks for', () => {
	renderOnce(async () => {
		await page.viewport(1400, 800);
		await showMarkdown(
			['# Guide', '[[_TOC_]]', LONG.replace('# Release notes\n\n', '')].join(
				'\n\n'
			)
		);
	});

	it('lists the headings under the title in its place, nested, each a link to its anchor', async () => {
		const toc = page.getByRole('navigation', { name: t('document.contents') });
		await expect
			.element(toc.getByRole('link', { name: 'Fixed in 3', exact: true }))
			.toHaveAttribute('href', '#fixed-in-3');
		const nested = document.querySelector('.au-markdown-toc ul ul a');
		expect(nested?.textContent).toBe('Fixed in 1');
		expect(document.body.textContent).not.toContain('[[_TOC_]]');
	});

	it('goes to a heading on a click', async () => {
		await page
			.getByRole('navigation', { name: t('document.contents') })
			.getByRole('link', { name: 'Version 9', exact: true })
			.click();
		await expect.poll(() => Math.abs(headingTop('Version 9'))).toBeLessThan(40);
	});
});
