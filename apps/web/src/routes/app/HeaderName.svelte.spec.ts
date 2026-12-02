import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Folders, TrailStep } from './folders.svelte.ts';
import HeaderName from './HeaderName.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const trail: TrailStep[] = [
	{ name: 'Home', folder: { id: 'home', dir: '' } },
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
});
