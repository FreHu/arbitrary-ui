import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { tooltip } from './tooltip';
import './layout.css';

let cleanup: (() => void)[] = [];
afterEach(() => {
	cleanup.forEach((f) => f());
	cleanup = [];
});

/** A field to Tab from, then a button with a tooltip, inside `parent`. */
function setup(text: string, parent: ParentNode = document.body, label = 'Go') {
	const before = document.createElement('input');
	const button = document.createElement('button');
	button.textContent = label;
	button.title = text;
	const away = document.createElement('div');
	away.textContent = 'Away';
	away.style.cssText = 'position: fixed; right: 0; bottom: 0; padding: 8px';
	parent.append(before, button, away);
	const action = tooltip(button, text);
	cleanup.push(() => {
		action.destroy();
		before.remove();
		button.remove();
		away.remove();
	});
	const root = (parent instanceof ShadowRoot ? parent : document) as ParentNode;
	const tip = () => root.querySelector<HTMLElement>('[role=tooltip]');
	return { before, button, away, tip };
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('a tooltip', () => {
	it('shows on hover after a moment, and goes when the pointer leaves', async () => {
		const { button, away, tip } = setup('Fill the window with this table');
		expect(button.hasAttribute('title'), 'no native one beside it').toBe(false);
		expect(button.getAttribute('aria-description')).toBe(
			'Fill the window with this table'
		);
		await userEvent.hover(button);
		expect(tip(), 'not at once').toBeNull();
		await expect.poll(tip).not.toBeNull();
		expect(tip()!.textContent).toBe('Fill the window with this table');
		expect(tip()!.matches(':popover-open')).toBe(true);
		await userEvent.hover(away);
		await expect.poll(tip).toBeNull();
	});

	it('stays while the pointer moves onto it, so it can be read and selected', async () => {
		const { button, tip } = setup('A longer explanation');
		await userEvent.hover(button);
		await expect.poll(tip).not.toBeNull();
		await userEvent.hover(tip()!);
		await pause(300);
		expect(tip()).not.toBeNull();
	});

	it('shows when the keyboard reaches it; Esc hides it and nothing else', async () => {
		const { before, button, tip } = setup(
			'Saves your version over the one on disk'
		);
		let escapes = 0;
		const count = (e: KeyboardEvent) => e.key === 'Escape' && escapes++;
		document.addEventListener('keydown', count);
		cleanup.push(() => document.removeEventListener('keydown', count));

		before.focus();
		await userEvent.keyboard('{Tab}');
		expect(document.activeElement).toBe(button);
		expect(tip(), 'at once').not.toBeNull();
		await userEvent.keyboard('{Escape}');
		expect(tip()).toBeNull();
		expect(document.activeElement).toBe(button);
		expect(escapes).toBe(0);
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		expect(tip()).toBeNull();
	});

	it('a click shows none: the button acts, it needs no explaining', async () => {
		const { button, tip } = setup('Explained');
		await userEvent.click(button);
		await pause(DELAY_AND_MORE);
		expect(tip()).toBeNull();
	});

	it('says nothing more to a screen reader when it only repeats the name', () => {
		const { button } = setup('Export as…', document.body, '');
		button.setAttribute('aria-label', 'Export as…');
		const again = tooltip(button, 'Export as…');
		expect(button.hasAttribute('aria-description')).toBe(false);
		again.destroy();
	});

	it('takes the theme of the viewer it is in, and stays in its shadow root', async () => {
		const root = document.body.appendChild(document.createElement('div'));
		root.className = 'au-root';
		cleanup.push(() => root.remove());
		const inRoot = setup('Themed', root);
		inRoot.before.focus();
		await userEvent.keyboard('{Tab}');
		expect(inRoot.tip()?.parentElement).toBe(root);

		const host = document.body.appendChild(document.createElement('div'));
		cleanup.push(() => host.remove());
		const shadow = host.attachShadow({ mode: 'open' });
		const inShadow = setup('Shadowed', shadow);
		inShadow.before.focus();
		await userEvent.keyboard('{Tab}');
		expect(inShadow.tip()?.getRootNode()).toBe(shadow);
	});
});

const DELAY_AND_MORE = 800;
