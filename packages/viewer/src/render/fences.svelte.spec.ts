import { afterAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { uninstall } from '@arbitrary-ui/core/plugins';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { install } from '../plugins';
import FenceTesting from './FenceTesting.svelte';
import Preview from './Preview.svelte';
import './layout.css';

// Installs a plugin that draws `demo` blocks, and Mermaid's.
install({
	name: 'fences',
	fences: { demo: FenceTesting, mermaid: FenceTesting }
});
afterAll(() => uninstall('fences'));

describe('fenced blocks in markdown', () => {
	it('a plugin draws, given the code and the page’s context, the code kept hidden beside it', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'# Flow\n\n```Mermaid\ngraph TD; A-->B\n```\n\n```demo\nline one\nline two\n```\n'
			)
		});
		const drawn = page.getByText('mermaid: graph TD; A-->B');
		await expect.element(drawn).toBeVisible();
		expect(drawn.element().dataset.context).toBe('true');
		await expect
			.element(page.getByText('demo: line one line two'))
			.toBeVisible();
		const figure = drawn.element().closest('figure')!;
		expect(figure.querySelector('pre')?.checkVisibility()).toBe(false);
		expect(figure.querySelector('pre')?.textContent).toBe('graph TD; A-->B\n');
	});

	it('shows a block in a language every object inherits a member of as its code', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'```constructor\nVISIBLE ONE\n```\n\n```toString\nVISIBLE TWO\n```\n'
			)
		});
		await expect.element(page.getByText('VISIBLE ONE')).toBeVisible();
		await expect.element(page.getByText('VISIBLE TWO')).toBeVisible();
	});

	it('shows a drawing other tools make as its code, under what it is', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'```stl\nsolid cube\nendsolid cube\n```\n\n```sql\nselect 1\n```\n'
			)
		});
		await expect.element(page.getByText('3D model (STL)')).toBeVisible();
		expect(
			document.querySelector('figure.au-fence pre')?.textContent
		).toContain('solid cube');
		// Code that's only code gets no caption.
		expect(document.querySelectorAll('figure.au-fence')).toHaveLength(1);
	});
});
