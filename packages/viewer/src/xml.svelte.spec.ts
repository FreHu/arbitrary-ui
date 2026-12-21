// XML examples as a host shows them: read by name, and laid out by the same views JSON gets.
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import rss from '@arbitrary-ui/examples/logs-and-formats/rss-feed.xml?raw';
import junit from '@arbitrary-ui/examples/logs-and-formats/junit-report.xml?raw';
import sitemap from '@arbitrary-ui/examples/blocks/more-formats/sitemap.xml?raw';
import pom from '@arbitrary-ui/examples/blocks/more-formats/maven-pom.xml?raw';
import './render/layout.css';
import { renderOnce, renderView, tooltipOf } from './render/table-testing';
import type { ViewerDoc } from './types';
import Viewer from './Viewer.svelte';

const doc = (text: string, name: string): ViewerDoc => ({
	text,
	name,
	auiOptions: {},
	format: { locale: 'en-US', timeZone: 'UTC' },
	theme: '',
	css: '',
	language: 'en'
});

/** Lists each table on the page: its headings, and how many rows it shows. */
const tables = () =>
	[...document.querySelectorAll<HTMLTableElement>('.au-table')].map((t) => ({
		headings: [...t.querySelectorAll('thead th')]
			.map((th) => th.textContent?.trim() ?? '')
			.filter(Boolean),
		rows: t.querySelectorAll(':scope > tbody > tr').length
	}));

/** Finds the table whose headings include all of `names`. */
const tableWith = (...names: string[]) =>
	tables().find((t) =>
		names.every((n) => t.headings.some((h) => h.startsWith(n)))
	);

async function show(text: string, name: string) {
	await page.viewport(1400, 1000);
	await render(Viewer, { doc: doc(text, name), host: {} });
	await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
}

describe('XML', () => {
	it("shows a feed's items as a table, its channel's fields above it", async () => {
		await show(rss, 'rss-feed.xml');
		await expect
			.poll(
				() =>
					tableWith('Title', 'Link', 'Category', 'Pub Date', 'Creator')?.rows
			)
			.toBe(12);
		await expect.element(page.getByText('Example Blog')).toBeVisible();
		// The channel's `link` beside `atom:link`: the prefix stays where it tells the two apart.
		await expect
			.element(page.getByText('Atom Link', { exact: true }))
			.toBeVisible();
	});

	it('shows a test report: one table of every test case, its status and suite', async () => {
		await show(junit, 'junit-report.xml');
		await expect
			.poll(() => tableWith('Status', 'Suite', 'Test', 'Time')?.rows)
			// Its 18 test cases, the failure first with its message on a line under it.
			.toBe(19);
		const first = document.querySelector('.au-table > tbody > tr');
		expect(first?.textContent).toContain('failed');
	});

	it("shows a build file's dependencies as a table, its comments on what they explain", async () => {
		await show(pom, '76-maven-pom.xml');
		await expect
			.poll(
				() => tableWith('Group ID', 'Artifact ID', 'Version', 'Scope')?.rows
			)
			.toBe(7);
		expect(tooltipOf('Properties')).toBe(
			'Versions used in more than one place below'
		);
	});
	describe('a sitemap', () => {
		const ranges: (TextRange | undefined)[] = [];
		const paths: Path[] = [];
		renderOnce(async () => {
			await page.viewport(1400, 1000);
			await renderView(Viewer, {
				doc: doc(sitemap, '75-sitemap.xml'),
				host: {
					showInSource: (r: TextRange | undefined, path: Path) => {
						ranges.push(r);
						paths.push(path);
					}
				}
			});
			await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		});

		it("shows a sitemap's pages as one table", async () => {
			await expect
				.poll(() => tableWith('Loc', 'Lastmod', 'Changefreq', 'Priority')?.rows)
				.toBe(22);
		});

		it('says where an Alt+clicked value sits in the XML', async () => {
			await expect.poll(() => tableWith('Loc')?.rows).toBe(22);
			const cell = page
				.getByText('shop.example.com/help/returns', { exact: true })
				.element();
			cell.dispatchEvent(
				new MouseEvent('click', {
					bubbles: true,
					cancelable: true,
					altKey: true
				})
			);
			expect(paths[0]).toEqual(['urlset', 'url', 15, 'loc']);
			expect(sitemap.slice(ranges[0]!.start, ranges[0]!.end)).toBe(
				'<loc>https://shop.example.com/help/returns</loc>'
			);
		});
	});
});
