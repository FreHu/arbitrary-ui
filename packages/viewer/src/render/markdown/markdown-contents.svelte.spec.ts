import { afterEach, describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import {
	currentHeading,
	headingEntries,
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
const headingTop = (text: string) =>
	[...document.querySelectorAll('h2, h3')]
		.find((h) => h.textContent === text)!
		.getBoundingClientRect().top;

afterEach(() => window.scrollTo(0, 0));

describe("a markdown document's outline", () => {
	describe('of a long document', () => {
		renderOnce(async () => {
			await page.viewport(1400, 800);
			await showMarkdown(LONG);
			await expect.element(nav()).toBeVisible();
		});

		it('lists the title, then the sections beside the text, the title at their indent', () => {
			expect(entries().slice(0, 3)).toEqual([
				'Release notes',
				'Version 1',
				'Fixed in 1'
			]);
			expect(current()).toBe('Version 1');
			const depth = (text: string) =>
				[...document.querySelectorAll<HTMLElement>('.au-contents li')]
					.find((li) => li.textContent?.trim() === text)
					?.style.getPropertyValue('--depth');
			expect(depth('Release notes')).toBe(depth('Version 1'));
		});

		it('goes back to the top from the title', async () => {
			window.scrollTo(0, headingTop('Version 4') + window.scrollY);
			await expect.poll(current).toBe('Version 4');
			await nav()
				.getByRole('button', { name: 'Release notes', exact: true })
				.click();
			await expect.poll(() => window.scrollY).toBeLessThan(20);
		});

		it('marks the section being read as the text scrolls', async () => {
			const y = headingTop('Version 5') + window.scrollY;
			window.scrollTo(0, y - 10);
			await expect.poll(current).toBe('Version 5');
			// The section's subsection is listed while it is read.
			expect(entries()).toContain('Fixed in 5');
			expect(entries()).not.toContain('Fixed in 1');
			window.scrollTo(0, headingTop('Fixed in 5') + window.scrollY - 10);
			await expect.poll(current).toBe('Fixed in 5');
		});

		it('goes to a heading on a click', async () => {
			await nav()
				.getByRole('button', { name: 'Version 9', exact: true })
				.click();
			await expect
				.poll(() => Math.abs(headingTop('Version 9')))
				.toBeLessThan(1);
			await expect.poll(current).toBe('Version 9');
			// The outline stays on screen beside the text.
			expect(
				document.querySelector('.au-contents')!.getBoundingClientRect().top
			).toBeGreaterThanOrEqual(0);
		});

		it('has a filter box only once the list doesn’t fit, which filters by words, deeper headings too', async () => {
			// Thirteen entries fit beside the text in a window this tall.
			expect(
				document.querySelector('.au-contents input[type="search"]')
			).toBeNull();
			await page.viewport(1400, 300);
			const search = page.getByRole('searchbox');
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
			await page.viewport(1400, 800);
			await expect.element(search).not.toBeInTheDocument();
		});

		it('shows the headings alone beside the text, with no caption over them', () => {
			const nav = document.querySelector('nav.au-contents')!;
			expect(nav.querySelector('[aria-expanded]')).toBeNull();
			expect(nav.textContent).not.toContain(t('document.onThisPage'));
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

	it('opens above the text when there is no room beside it', async () => {
		await page.viewport(600, 800);
		await showMarkdown(LONG);
		const summary = page.getByText(/Contents/);
		await expect.element(summary).toBeVisible();
		expect(document.querySelector('nav.au-contents')).toBeNull();
		const details = document.querySelector<HTMLDetailsElement>(
			'details.au-contents'
		)!;
		expect(details.open).toBe(false);
		expect(
			details.compareDocumentPosition(document.querySelector('h2')!)
				& Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		await summary.click();
		await page.getByRole('button', { name: 'Version 3', exact: true }).click();
		// It folds, stays at the top as the page scrolls, and the heading lands just under it.
		await expect.poll(() => details.open).toBe(false);
		await expect
			.poll(() => {
				const box = details.getBoundingClientRect().bottom;
				const gap = headingTop('Version 3') - box;
				return gap >= 0 && gap < 24;
			})
			.toBe(true);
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
