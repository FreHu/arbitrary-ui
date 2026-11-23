import { afterAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { flushSync, mount, unmount } from 'svelte';
import ExportChoices from './ExportChoices.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

/** Mounts the menu once for the whole file: vitest-browser-svelte's render is gone after each test. */
function setup() {
	const chosen: string[] = [];
	const props = {
		choices: [
			{
				id: 'page',
				label: 'Page',
				hint: 'One HTML file'
			},
			{
				id: 'pdf',
				label: 'PDF',
				hint: 'Through the print dialog'
			},
			{
				id: 'fields',
				label: 'Data',
				hint: 'With added fields',
				disabled: true
			}
		],
		value: 'page',
		onchoose: (id: string) => chosen.push(id),
		label: 'Ways to export'
	};
	const target = document.body.appendChild(document.createElement('div'));
	const menu = mount(ExportChoices, { props, target });
	flushSync();
	afterAll(() => {
		unmount(menu);
		target.remove();
	});
	return {
		chosen,
		trigger: page.getByRole('button', { name: 'Ways to export' })
	};
}

const menu = () => page.getByRole('menu', { name: 'Ways to export' });
const item = (name: RegExp) => page.getByRole('menuitemradio', { name });

describe('the ways to export', () => {
	// Each test leaves the menu closed.
	const { chosen, trigger } = setup();

	it('opens from the keyboard on the current choice; arrows skip the one that is off; Enter exports', async () => {
		trigger.element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(menu()).toBeVisible();
		await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect.element(item(/^Page/)).toHaveAttribute('aria-checked', 'true');
		await expect.element(item(/^Page/)).toHaveFocus();

		await userEvent.keyboard('{ArrowDown}');
		await expect.element(item(/^PDF/)).toHaveFocus();
		// Past the last choice that's on, back to the first.
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(item(/^Page/)).toHaveFocus();
		await userEvent.keyboard('{ArrowUp}');
		await expect.element(item(/^PDF/)).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(chosen).toEqual(['pdf']);
		await expect.element(menu()).not.toBeInTheDocument();
		await expect.element(trigger).toHaveFocus();
	});

	it('up from the menu itself starts at the last choice that is on', async () => {
		await userEvent.click(trigger);
		menu().element().focus();
		await userEvent.keyboard('{ArrowUp}');
		await expect.element(item(/^PDF/)).toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect.element(menu()).not.toBeInTheDocument();
	});

	it('picking the current choice exports again', async () => {
		const before = chosen.length;
		await userEvent.click(trigger);
		await userEvent.click(item(/^Page/));
		expect(chosen.slice(before)).toEqual(['page']);
	});

	it('Esc closes it; a click elsewhere closes it and still reaches what it clicked', async () => {
		await userEvent.click(trigger);
		await userEvent.keyboard('{Escape}');
		await expect.element(menu()).not.toBeInTheDocument();
		await expect.element(trigger).toHaveFocus();

		let clicked = 0;
		const other = document.body.appendChild(document.createElement('button'));
		other.textContent = 'Elsewhere';
		// Clear of the menu: below the button, or a sheet along the bottom on a narrow screen.
		other.style.cssText = 'position: fixed; right: 8px; top: 8px';
		other.onclick = () => clicked++;
		await userEvent.click(trigger);
		await expect.element(menu()).toBeVisible();
		await userEvent.click(other);
		await expect.element(menu()).not.toBeInTheDocument();
		expect(clicked).toBe(1);
		other.remove();
	});
});
