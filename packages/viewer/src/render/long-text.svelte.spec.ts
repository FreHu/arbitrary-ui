import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import Preview from './Preview.svelte';
import { renderView } from './table-testing';
import './layout.css';

/** Holds 1,600 characters with nowhere to break. */
const UNBROKEN = 'a1B2'.repeat(400);

describe('a long text without spaces', () => {
	it.each([
		['alone', UNBROKEN],
		['as a field', JSON.stringify({ key: UNBROKEN })]
	])('%s stays inside a narrow page', async (_, text) => {
		await page.viewport(400, 700);
		const { value, comments } = parseResponse(text);
		await renderView(Preview, { value, auiOptions: comments });
		await expect
			.poll(() => document.querySelector('.au-text')?.textContent)
			.toContain('a1B2');
		const edge = () =>
			document.querySelector('.au-text')!.getBoundingClientRect().right;
		expect(edge()).toBeLessThanOrEqual(400);
		await page.getByRole('button', { name: /^\+/ }).click();
		expect(edge()).toBeLessThanOrEqual(400);
	});
});
