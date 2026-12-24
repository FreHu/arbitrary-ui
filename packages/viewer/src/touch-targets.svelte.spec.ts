import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import ValueViewer from './ValueViewer.svelte';
import { tapSize, touchScreen } from './render/touch-testing';

const orders = Array.from({ length: 40 }, (_, i) => ({
	id: i + 1,
	customer: ['Novak Trade', 'Morava Tools'][i % 2],
	status: ['paid', 'open', 'overdue'][i % 3],
	total: i * 137.3
}));

/** Shows a table of orders, as an exported page does, on a phone's screen or a desktop's window. */
async function opened(touch: boolean, auiOptions: AuiOptions = {}) {
	if (touch) await touchScreen();
	await page.viewport(390, 844);
	await render(ValueViewer, {
		value: orders,
		settings: {
			auiOptions,
			format: { locale: 'en-US' },
			theme: '',
			css: '',
			language: 'en'
		}
	});
	await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
}

const all = (selector: string) => [
	...document.querySelectorAll<HTMLElement>(selector)
];

/**
 * Checks that each of `selector` takes a tap `width` by `height`, give or take the pixel it starts on,
 * once scrolled to.
 */
function expectTargets(selector: string, width: number, height: number) {
	const found = all(selector).filter((el) => el.getBoundingClientRect().width);
	expect(found.length, selector).toBeGreaterThan(0);
	for (const el of found) {
		el.scrollIntoView({ block: 'center', inline: 'center' });
		const size = tapSize(el);
		const name = `${selector} ${el.getAttribute('aria-label') ?? el.textContent}`;
		expect(size.width, `${name}: width`).toBeGreaterThanOrEqual(width - 1);
		expect(size.height, `${name}: height`).toBeGreaterThanOrEqual(height - 1);
	}
}

const sideways = () => document.documentElement.scrollWidth - innerWidth;

describe('buttons under a finger', () => {
	it('are large in the toolbar, the headings, the pager and the corner, with nothing wider than the screen', async () => {
		await opened(true);
		expectTargets('.au-table-toolbar button', 44, 44);
		expectTargets('.au-th-sort', 40, 44);
		expectTargets('.au-th-filter', 36, 44);
		expectTargets('.corner-tools > button', 32, 44);
		expectTargets('.pager-row button', 44, 44);
		expect(sideways()).toBeLessThanOrEqual(0);
	});

	it('paint nothing over the line under the headings', async () => {
		// No bars under the names: the heading ends right under its line of text.
		await opened(true, { $: { valueDistribution: false } });
		for (const th of all('.au-th')) {
			const cell = th.getBoundingClientRect();
			const filter = th.querySelector('.au-th-filter')!.getBoundingClientRect();
			// The line is the cell's own lower border.
			expect(filter.bottom).toBeLessThanOrEqual(cell.bottom - 1);
			expect(filter.top).toBeGreaterThanOrEqual(cell.top);
		}
	});

	it('keep room between a heading’s sort and its filter', async () => {
		await opened(true);
		for (const th of all('.au-th')) {
			const sort = th.querySelector('.au-th-sort')!.getBoundingClientRect();
			const filter = th.querySelector('.au-th-filter')!.getBoundingClientRect();
			expect(filter.left - sort.right).toBeGreaterThanOrEqual(8);
		}
	});

	it('are large in a column’s menu and filter, both within the screen', async () => {
		await opened(true);
		document
			.querySelector('.au-th')!
			.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
		await expect.poll(() => document.querySelector('.au-menu')).toBeTruthy();
		expectTargets('.au-menu .menu-item', 44, 44);
		expectTargets('.au-menu .choice:not(:disabled)', 36, 44);
		expect(sideways()).toBeLessThanOrEqual(0);

		document.body.dispatchEvent(new PointerEvent('pointerdown'));
		await expect.poll(() => document.querySelector('.au-menu')).toBeNull();
		all('.au-th-filter')[1].click();
		await expect.poll(() => document.querySelector('.au-filter')).toBeTruthy();
		expectTargets('.au-filter .check-label.value', 44, 44);
		expectTargets('.au-filter .link', 44, 44);
		expect(sideways()).toBeLessThanOrEqual(0);
	});

	it('are as they were with a mouse', async () => {
		await opened(false);
		const filter = tapSize(document.querySelector('.au-th-filter')!);
		expect(filter.width).toBeLessThanOrEqual(25);
		expect(filter.height).toBeLessThanOrEqual(25);
		const tool = document.querySelector('.au-table-toolbar button')!;
		expect(tapSize(tool).height).toBeLessThanOrEqual(27);
	});
});

describe('the keys under a finger', () => {
	const maximize = () =>
		document.querySelector<HTMLElement>('.corner-tools > button')!;
	/** Opens the toolbar's … menu, and gives the key caps on its lines. */
	async function keyCaps() {
		await page.getByRole('button', { name: 'More', exact: true }).click();
		await expect.poll(() => document.querySelector('.au-menu')).toBeTruthy();
		return all('.au-menu kbd');
	}

	it('are named by no tooltip and no menu line', async () => {
		await opened(true);
		expect(maximize().dataset.tooltip).toBe('Maximize this part');
		const caps = await keyCaps();
		expect(caps.length).toBeGreaterThan(0);
		for (const cap of caps) expect(cap.checkVisibility()).toBe(false);
	});

	it('are named by both with a mouse', async () => {
		await opened(false);
		expect(maximize().dataset.tooltip).toBe('Maximize this part (Shift+F11)');
		const caps = await keyCaps();
		expect(caps.some((cap) => cap.checkVisibility())).toBe(true);
	});
});
