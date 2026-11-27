import { afterAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import EditorTabs from './EditorTabs.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const panel = createRawSnippet((id: () => string) => ({
	render: () => `<textarea aria-label="${id()} editor"></textarea>`
}));

/** Mounts the tabs once for the whole file: vitest-browser-svelte's render is gone after each test. */
function setup() {
	const props = $state({
		tabs: [
			{ id: 'data', label: 'Data' },
			{
				id: 'aui',
				label: 'orders.aui.json',
				badge: '2'
			},
			{ id: 'css', label: 'CSS' }
		],
		value: 'data',
		panel
	});
	// As in the page: a pane of fixed height the panels fill.
	const pane = document.body.appendChild(document.createElement('div'));
	pane.style.cssText = 'display: flex; flex-direction: column; height: 300px';
	const tabs = mount(EditorTabs, { props, target: pane });
	flushSync();
	afterAll(() => {
		unmount(tabs);
		pane.remove();
	});
	return props;
}

describe('the editor tabs', () => {
	const props = setup();

	it('arrows move between tabs and open them; Tab leaves the list for the open editor', async () => {
		const tab = (name: string) => page.getByRole('tab', { name });
		await expect.element(tab('Data')).toHaveAttribute('aria-selected', 'true');
		await expect.element(tab('Data')).toHaveAttribute('tabindex', '0');
		await expect
			.element(tab('orders.aui.json 2'))
			.toHaveAttribute('tabindex', '-1');

		tab('Data').element().focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(tab('orders.aui.json 2')).toHaveFocus();
		expect(props.value).toBe('aui');
		await userEvent.keyboard('{End}');
		expect(props.value).toBe('css');
		await userEvent.keyboard('{ArrowRight}');
		expect(props.value).toBe('data');

		await userEvent.keyboard('{Tab}');
		await expect
			.element(page.getByRole('textbox', { name: 'data editor' }))
			.toHaveFocus();
	});

	// After the test above, which leaves Data open.
	it('names each panel by its tab; the closed ones stay laid out, out of sight and reach', async () => {
		const panels = [
			...document.querySelectorAll<HTMLElement>('[role=tabpanel]')
		];
		expect(panels).toHaveLength(3);
		const open = page.getByRole('tabpanel', { name: 'Data' });
		await expect.element(open).toBeVisible();
		const closed = panels[1];
		// Laid out, so its editor keeps its size and scroll position while hidden.
		expect(closed.getBoundingClientRect().height).toBeGreaterThan(0);
		expect(getComputedStyle(closed).visibility).toBe('hidden');
		expect(closed.querySelector('textarea')).not.toBeNull();

		await userEvent.click(page.getByRole('tab', { name: 'orders.aui.json 2' }));
		await expect
			.element(page.getByRole('tabpanel', { name: 'orders.aui.json 2' }))
			.toBeVisible();
		expect(getComputedStyle(panels[0]).visibility).toBe('hidden');
	});
});
