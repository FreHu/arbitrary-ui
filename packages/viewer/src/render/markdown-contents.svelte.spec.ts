import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { currentHeading, headingEntries, showMarkdown } from './table-testing';
import './layout.css';

/** A long document: a title, twelve sections each with a subsection, text enough to scroll. */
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

const nav = () => page.getByRole('navigation', { name: 'On this page' });
const entries = headingEntries;
const current = currentHeading;
const headingTop = (text: string) =>
	[...document.querySelectorAll('h2, h3')]
		.find((h) => h.textContent === text)!
		.getBoundingClientRect().top;

afterEach(() => window.scrollTo(0, 0));

describe("a markdown document's outline", () => {
	it('lists the sections beside the text, the title left out', async () => {
		await page.viewport(1400, 800);
		await showMarkdown(LONG);
		await expect.element(nav()).toBeVisible();
		expect(entries()).toEqual([
			'Version 1',
			'Fixed in 1',
			...Array.from({ length: 11 }, (_, i) => `Version ${i + 2}`)
		]);
		expect(current()).toBe('Version 1');
	});

	it('has none for a document with two headings', async () => {
		await page.viewport(1400, 800);
		await showMarkdown('# Notes\n\n## One\n\nText.\n\n## Two\n\nText.\n');
		await expect.element(page.getByText('Text.').first()).toBeVisible();
		expect(document.querySelector('.au-contents')).toBeNull();
	});

	it('marks the section being read as the text scrolls', async () => {
		await page.viewport(1400, 800);
		await showMarkdown(LONG);
		await expect.element(nav()).toBeVisible();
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
		await page.viewport(1400, 800);
		await showMarkdown(LONG);
		await expect.element(nav()).toBeVisible();
		await nav().getByRole('button', { name: 'Version 9', exact: true }).click();
		await expect.poll(() => Math.abs(headingTop('Version 9'))).toBeLessThan(1);
		await expect.poll(current).toBe('Version 9');
		// The outline stays on screen beside the text.
		expect(
			document.querySelector('.au-contents')!.getBoundingClientRect().top
		).toBeGreaterThanOrEqual(0);
	});

	it('filters a long list by its words, deeper headings too', async () => {
		await page.viewport(1400, 800);
		await showMarkdown(LONG);
		await userEvent.fill(page.getByRole('searchbox'), 'fixed in 1');
		await expect
			.poll(entries)
			.toEqual(['Fixed in 1', 'Fixed in 10', 'Fixed in 11', 'Fixed in 12']);
		await userEvent.fill(page.getByRole('searchbox'), 'nothing like it');
		await expect.poll(entries).toEqual([]);
		await expect.element(page.getByText('No heading matches')).toBeVisible();
	});

	it('closes beside the text, and stays closed', async () => {
		await page.viewport(1400, 800);
		await showMarkdown(LONG);
		const toggle = nav().getByRole('button', { name: 'On this page' });
		await toggle.click();
		await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
		expect(entries()).toEqual([]);
		await toggle.click();
		await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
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
		await expect.poll(() => Math.abs(headingTop('Version 3'))).toBeLessThan(1);
	});
});
