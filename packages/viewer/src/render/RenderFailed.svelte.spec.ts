import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import RenderFailed from './RenderFailed.svelte';
import './layout.css';

/** Finds a half of a character written as two code units, alone: what a cut through an emoji leaves. */
const LONE_HALF =
	/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe('RenderFailed', () => {
	it('cuts a long value without splitting an emoji', async () => {
		const value = `${'a'.repeat(299)}😀 and the rest`;
		const { container } = await render(RenderFailed, { value });
		const text = container.textContent ?? '';
		if (import.meta.env.VITE_SHOT)
			await page.screenshot({
				path: import.meta.env.VITE_SHOT,
				element: container.querySelector('.au-render-failed') as HTMLElement
			});
		expect(text.endsWith('…')).toBe(true);
		expect(text).not.toMatch(LONE_HALF);
	});
});
