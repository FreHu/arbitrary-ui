// A menu that opens from a split button ends where the button does.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { ViewStatus } from '../document/view-status.svelte.ts';
import { pageStorage } from '../settings.svelte.ts';
import ExportMenu from './ExportMenu.svelte';
import ViewMenu from './ViewMenu.svelte';
import './layout.css';

/** Renders Export or View with `gap` px between its button and the window's right edge. */
async function shown(which: 'Export' | 'View', gap: number) {
	await page.viewport(1000, 700);
	const { container } =
		which === 'Export'
			? await render(ExportMenu, {
					store: pageStorage,
					can: { files: true, fields: true, schema: true },
					disabled: false,
					onexport: vi.fn()
				})
			: await render(ViewMenu, {
					status: Object.assign(new ViewStatus(), {
						fileLocale: { current: undefined, set: vi.fn() }
					})
				});
	container.style.cssText = `display: flex; justify-content: flex-end; padding-right: ${gap}px`;
	onTestFinished(() => localStorage.clear());
	return page
		.getByRole('button', {
			name: t(which === 'Export' ? 'app.exportChoices' : 'app.viewMenu')
		})
		.element() as HTMLElement;
}

const popup = () => document.querySelector<HTMLElement>(':popover-open')!;
const right = (el: Element) => el.getBoundingClientRect().right;
const lined = async (arrow: Element) => {
	await expect.poll(() => popup()?.matches('.menu')).toBe(true);
	expect(right(popup())).toBeCloseTo(right(arrow), 0);
};

describe.each(['Export', 'View'] as const)('the menu of %s', (which) => {
	it('ends where its button does, opened by mouse or by keyboard', async () => {
		const arrow = await shown(which, 100);
		await userEvent.click(arrow);
		await lined(arrow);
		await userEvent.keyboard('{Escape}');
		arrow.focus();
		await userEvent.keyboard('{Enter}');
		await lined(arrow);
		await userEvent.keyboard('{Escape}');
	});

	it('stays on the screen where the button leaves it no room', async () => {
		const arrow = await shown(which, 1000 - 90);
		await userEvent.click(arrow);
		await expect.poll(() => popup()?.matches('.menu')).toBe(true);
		const box = popup().getBoundingClientRect();
		expect(box.left).toBeGreaterThanOrEqual(0);
		expect(box.right).toBeLessThanOrEqual(1000);
		await userEvent.keyboard('{Escape}');
	});
});

describe('the locale picker View opens in its menu’s place', () => {
	it('ends where the button does', async () => {
		const arrow = await shown('View', 100);
		await userEvent.click(arrow);
		await page.getByRole('menuitem', { name: t('app.fileLocale') }).click();
		await expect.poll(() => popup()?.matches('.picker')).toBe(true);
		expect(right(popup())).toBeCloseTo(right(arrow), 0);
		await userEvent.keyboard('{Escape}');
	});
});
