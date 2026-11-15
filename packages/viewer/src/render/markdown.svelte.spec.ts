import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import Preview from './Preview.svelte';
import { show } from './table-testing';
import './layout.css';

const description =
	'Use **bold**, `code` and [the guide](https://example.com/guide).';
const api = {
	openapi: '3.1.0',
	info: {
		title: 'Orders API',
		version: '1.0',
		description
	}
};

describe('markdown', () => {
	it('renders an OpenAPI document’s descriptions; links open outside the page', async () => {
		await render(Preview, { value: api });
		await expect.element(page.getByText('bold', { exact: true })).toBeVisible();
		expect(document.querySelector('.au-markdown strong')?.textContent).toBe(
			'bold'
		);
		expect(document.querySelector('.au-markdown code')?.textContent).toBe(
			'code'
		);
		const link = document.querySelector('.au-markdown a')!;
		expect(link.getAttribute('href')).toBe('https://example.com/guide');
		expect(link.getAttribute('target')).toBe('_blank');
	});

	it('leaves the same text alone in a document that isn’t OpenAPI', async () => {
		await render(Preview, { value: { info: { title: 'Notes', description } } });
		await expect.element(page.getByText(/\*\*bold\*\*/)).toBeVisible();
		expect(document.querySelector('.au-markdown')).toBeNull();
	});

	it('opens a relative link through the page, and scrolls a #heading in place', async () => {
		const opened: string[] = [];
		await render(Preview, {
			value: parseMarkdown(
				'# Notes\n\n[europe.json](europe.json) and [Albania](#albania)\n\n## Albania\n\nText'
			),
			onlink: (href) => {
				opened.push(href);
				return true;
			}
		});
		await page.getByRole('link', { name: 'europe.json' }).click();
		expect(opened).toEqual(['europe.json']);
		await page.getByRole('link', { name: 'Albania' }).click();
		expect(document.activeElement?.tagName).toBe('H2');
	});

	it('reads OpenAPI in a string as its own document: its descriptions, not the table’s', async () => {
		await show([
			{
				id: 1,
				description: 'A **row** of our own',
				spec: JSON.stringify(api)
			},
			{
				id: 2,
				description: 'Another',
				spec: JSON.stringify(api)
			}
		]);
		expect(document.querySelector('.au-markdown')).toBeNull();
		await page.getByRole('button', { name: /3.1.0/ }).first().click();
		expect(document.querySelector('.au-markdown strong')?.textContent).toBe(
			'bold'
		);
		expect(document.body.textContent).toContain('A **row** of our own');
	});

	it('reads OpenAPI in a string as its own document in a field list too', async () => {
		// A database export of one row: the query, and the row holding the spec as text.
		await render(Preview, {
			value: { 'select * from specs': [{ id: 1, spec: JSON.stringify(api) }] }
		});
		await page.getByText('3.1.0').click();
		await page.getByText('Orders API').click();
		await expect.element(page.getByText('bold', { exact: true })).toBeVisible();
		expect(document.querySelector('.au-markdown strong')?.textContent).toBe(
			'bold'
		);
	});

	it('keeps the text’s own markup and unsafe links out of the page', async () => {
		await render(Preview, {
			value: {
				markdown_body:
					'<img src=x onerror="window.hit=1"> and [click](javascript:window.hit=1)'
			}
		});
		await expect.element(page.getByText(/<img src=x/)).toBeVisible();
		expect(document.querySelector('.au-markdown img')).toBeNull();
		expect(
			document.querySelector('.au-markdown a')?.getAttribute('href') ?? ''
		).toBe('');
	});
});
