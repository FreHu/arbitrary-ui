import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { expectWithin } from '@arbitrary-ui/core/timing-testing';
import Preview from './Preview.svelte';
import './layout.css';

/** Builds `{ a: { a: … { a: 'end' } } }`, `depth` objects deep. */
function chain(depth: number): unknown {
	let v: unknown = 'end';
	for (let i = 0; i < depth; i++) v = { a: v };
	return v;
}

describe('pathological nesting', () => {
	it('a 20,000-deep chain of single-key objects folds a few levels per heading, then stops at the depth guard', async () => {
		const start = performance.now();
		await render(Preview, { value: { root: chain(20_000) } });
		await expect
			.element(page.getByText(/Nested \d+\+ levels deep/))
			.toBeInTheDocument();
		const ms = performance.now() - start;
		// Folding all 20,000 levels into one heading drew 20,000 crumbs in ~5 s, unthrottled.
		const crumbs = document.querySelector('.au-root')!.textContent.split('›');
		expect(crumbs.length).toBeLessThan(300);
		expect(document.querySelectorAll('.au-root *').length).toBeLessThan(5000);
		expectWithin(ms, 2000);
	});
});
