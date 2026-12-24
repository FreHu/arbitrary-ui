// First: it sets the order of the layers the component's styles are in.
import '@arbitrary-ui/viewer/render/layout.css';
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Folders, TrailStep } from './folders.svelte.ts';
import HeaderName from './HeaderName.svelte';
import {
	tapSize,
	touchScreen
} from '@arbitrary-ui/viewer/render/touch-testing';

const trail: TrailStep[] = [
	{ name: 'Home', folder: { id: 'home', dir: '' }, home: true },
	{ name: 'research', folder: { id: 'f', dir: '' } },
	{ name: 'backlog', folder: { id: 'f', dir: 'backlog' } },
	{ name: 'views.md' }
];

describe('the path in the top bar', () => {
	it('moves between its folders with Left and Right, round the ends, and to the ends with Home and End', async () => {
		const show = vi.fn();
		// As much of Folders as the path uses.
		const folders = { show } as unknown as Folders;
		await render(HeaderName, { folders, trail });
		const step = (name: string) => page.getByRole('button', { name });
		(step('Home').element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(step('research')).toHaveFocus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(step('backlog')).toHaveFocus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(step('Home')).toHaveFocus();
		await userEvent.keyboard('{ArrowLeft}');
		await expect.element(step('backlog')).toHaveFocus();
		await userEvent.keyboard('{Home}');
		await expect.element(step('Home')).toHaveFocus();
		await userEvent.keyboard('{End}');
		await expect.element(step('backlog')).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(show).toHaveBeenCalledWith('f', 'backlog');
	});

	it('shows Home as an icon that keeps its name, 44px for a finger', async () => {
		await touchScreen();
		const folders = { show: vi.fn() } as unknown as Folders;
		const { container } = await render(HeaderName, { folders, trail });
		const home = page.getByRole('button', { name: 'Home', exact: true });
		const box = home.element().getBoundingClientRect();
		expect(home.element().querySelector('svg')).not.toBeNull();
		expect(box.width).toBeLessThan(24);
		// The page's own edge can cut the area short: moved in, as the bar has it.
		container.style.padding = '30px';
		expect(tapSize(home.element())).toEqual({ width: 44, height: 44 });
	});

	it('names the icon where Home is all of the path', async () => {
		const folders = {} as unknown as Folders;
		const { container } = await render(HeaderName, {
			folders,
			trail: [{ name: 'Home', home: true }]
		});
		const here = container.querySelector('[aria-current="page"]')!;
		expect(here.querySelector('svg')).not.toBeNull();
		expect(here.textContent.trim()).toBe('Home');
	});
});
