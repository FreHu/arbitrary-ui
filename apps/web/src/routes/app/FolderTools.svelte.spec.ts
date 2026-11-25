import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Folders } from './folders.svelte.ts';
import FolderTools from './FolderTools.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

/** Builds a folder `docs` shown as details, changeable or not: as much of Folders as the tools use. */
function folder(changeable: boolean) {
	const used = {
		onShow: { id: 'f', dir: 'docs', mode: 'details' },
		togetherOn: undefined,
		togetherTypes: [],
		changeable,
		show: vi.fn(),
		create: vi.fn(() => Promise.resolve())
	};
	return used as unknown as Folders & typeof used;
}

describe("a folder table's tools", () => {
	it('marks how the folder shows and shows it another way on a click', async () => {
		const f = folder(false);
		await render(FolderTools, { folders: f });
		await expect
			.element(page.getByRole('button', { name: 'Details' }))
			.toHaveAttribute('aria-pressed', 'true');
		await page.getByRole('button', { name: 'Tree' }).click();
		expect(f.show).toHaveBeenCalledWith('f', 'docs', 'tree');
		await expect
			.element(page.getByRole('button', { name: 'New file…' }))
			.not.toBeInTheDocument();
	});

	it('makes a file or a folder where the folder can be changed', async () => {
		const f = folder(true);
		await render(FolderTools, { folders: f });
		(
			page.getByRole('button', { name: 'New folder…' }).element() as HTMLElement
		).click();
		expect(f.create).toHaveBeenCalledWith('folder');
	});
});
