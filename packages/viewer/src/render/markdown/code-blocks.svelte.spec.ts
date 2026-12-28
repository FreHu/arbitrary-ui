import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from '../Preview.svelte';
import { renderOnce, showMarkdown } from '../table-testing';
import '../layout.css';

const columns = Array.from({ length: 120 }, (_, i) => `column_${i}`);
const query = `SELECT ${columns.join(', ')} FROM orders WHERE id = 1`;
/** Base64 has no spaces to break at. */
const base64 = 'QUJD'.repeat(4000);

const frames = () => [...document.querySelectorAll<HTMLElement>('.code-frame')];
const preOf = (frame: HTMLElement) => frame.querySelector('pre')!;
const scrollsSideways = (pre: HTMLElement) => pre.scrollWidth > pre.clientWidth;
const maximized = () => document.querySelector('.au-maximized > .code-frame');

async function markdown() {
	await page.viewport(900, 800);
	await showMarkdown(
		`# Query\n\n\`\`\`sql\n${query}\n\`\`\`\n\n    ${base64}\n\n\`\`\`\nselect 1\n\`\`\`\n`
	);
	await expect.poll(() => frames().length).toBe(3);
}

describe('code blocks', () => {
	renderOnce(markdown);

	it('offer wrapping and filling the window only on a block with a line wider than it', async () => {
		const [sql, encoded, short] = frames();
		await expect
			.poll(() => sql.querySelectorAll('.code-tools button').length)
			.toBe(2);
		expect(encoded.querySelectorAll('.code-tools button')).toHaveLength(2);
		expect(short.querySelectorAll('.code-tools button')).toHaveLength(0);
		// Over the block's corner: the code starts where it did without them.
		expect(getComputedStyle(preOf(sql)).paddingTop).toBe(
			getComputedStyle(preOf(short)).paddingTop
		);
	});

	it('show the buttons while the pointer is over the block or the keyboard is on one', async () => {
		const sql = frames()[0];
		const shown = () =>
			getComputedStyle(sql.querySelector('.code-tools')!).opacity;
		await expect
			.poll(() => sql.querySelectorAll('.code-tools button').length)
			.toBe(2);
		await userEvent.hover(document.querySelector('h1')!);
		expect(shown()).toBe('0');

		await userEvent.hover(preOf(sql));
		await expect.poll(shown).toBe('1');

		await userEvent.hover(document.querySelector('h1')!);
		await expect.poll(shown).toBe('0');
		sql.querySelector<HTMLElement>('.code-tools button')!.focus();
		await expect.poll(shown).toBe('1');
	});

	it('wraps the lines of one block, base64 too, and shows it pressed', async () => {
		const encoded = frames()[1];
		const wrap = page
			.elementLocator(encoded)
			.getByRole('button', { name: 'Wrap lines' });
		await expect.element(wrap).toHaveAttribute('aria-pressed', 'false');
		expect(scrollsSideways(preOf(encoded))).toBe(true);

		await userEvent.click(wrap);
		await expect.element(wrap).toHaveAttribute('aria-pressed', 'true');
		expect(scrollsSideways(preOf(encoded))).toBe(false);
		// A long one stops at most of the window's height and scrolls inside.
		const pre = preOf(encoded);
		expect(pre.clientHeight).toBeLessThanOrEqual(innerHeight * 0.7 + 1);
		expect(pre.scrollHeight).toBeGreaterThan(pre.clientHeight * 2);
		// The other long block is left as it was.
		expect(scrollsSideways(preOf(frames()[0]))).toBe(true);

		await userEvent.click(wrap);
		await expect.element(wrap).toHaveAttribute('aria-pressed', 'false');
		expect(scrollsSideways(preOf(encoded))).toBe(true);
	});

	it('fills the window with a block, and Esc puts it back', async () => {
		const sql = frames()[0];
		await userEvent.click(
			page.elementLocator(sql).getByRole('button', { name: 'Maximize' })
		);
		await expect.poll(maximized).toBe(sql);
		expect(sql.getBoundingClientRect().width).toBeGreaterThan(850);
		await expect
			.element(page.getByRole('button', { name: 'Restore size' }))
			.toHaveFocus();

		await userEvent.keyboard('{Escape}');
		await expect.poll(maximized).toBeNull();
		expect(sql.closest('.au-markdown')).toBeTruthy();
	});
});

describe('code in a string', () => {
	it('does the same as a block', async () => {
		await page.viewport(900, 800);
		await render(Preview, { value: { name: 'Report', query } });
		await userEvent.click(page.getByRole('button', { name: /SQL/ }));
		await expect.poll(() => frames().length).toBe(1);
		const frame = frames()[0];
		// Copy stays, the new buttons before it.
		await expect
			.poll(() =>
				[...frame.querySelectorAll('.code-tools button')].map(
					(b) => b.getAttribute('aria-label') ?? b.textContent?.trim()
				)
			)
			.toEqual(['Wrap lines', 'Maximize', 'Copy']);

		await userEvent.click(page.getByRole('button', { name: 'Wrap lines' }));
		expect(scrollsSideways(preOf(frame))).toBe(false);

		await userEvent.click(
			page.elementLocator(frame).getByRole('button', { name: 'Maximize' })
		);
		await expect.poll(maximized).toBe(frame);
		await userEvent.keyboard('{Escape}');
		await expect.poll(maximized).toBeNull();
	});

	it('keeps its buttons beside the scrollbar, wrapped or not', async () => {
		// Playwright's headless Chromium hides scrollbars: a border takes the room one would.
		const bar = document.createElement('style');
		bar.textContent = '.code-frame > pre { border-right: 10px solid; }';
		document.head.append(bar);
		onTestFinished(() => bar.remove());
		await page.viewport(900, 800);
		await render(Preview, { value: { name: 'Report', query } });
		await userEvent.click(page.getByRole('button', { name: /SQL/ }));
		await expect.poll(() => frames().length).toBe(1);
		const [frame] = frames();
		/** Measures from the buttons to the block's right edge, the bar's 10px in it. */
		const room = () =>
			Math.round(
				frame.getBoundingClientRect().right
					- frame.querySelector('.code-tools')!.getBoundingClientRect().right
			);
		await expect.poll(room).toBe(16);
		await userEvent.click(page.getByRole('button', { name: 'Wrap lines' }));
		await expect.poll(room).toBe(16);
	});
});
