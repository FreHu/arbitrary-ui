import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page } from 'vitest/browser';
import '@arbitrary-ui/shipped/layout.css';
import { openFloating } from './floating';
import { pinched } from './touch-testing';
import { touchScreen } from './touch-testing';

/** Builds a popup and its anchor, both inside a shadow root, as the `<arbitrary-ui>` tag has them. */
function inShadow() {
	const host = document.createElement('div');
	document.body.append(host);
	const root = host.attachShadow({ mode: 'open' });
	const anchor = document.createElement('button');
	const menu = document.createElement('div');
	menu.innerHTML = '<button type="button">Group</button>';
	root.append(anchor, menu);
	return {
		host,
		root,
		anchor,
		menu
	};
}

const pointerdown = (target: EventTarget) =>
	target.dispatchEvent(
		new PointerEvent('pointerdown', {
			bubbles: true,
			composed: true
		})
	);

describe('a popup in a shadow root', () => {
	it('stays open when a pointer goes down inside it', () => {
		const { anchor, menu } = inShadow();
		const onclose = vi.fn();
		const action = openFloating(menu, {
			x: 10,
			y: 10,
			onclose,
			anchor
		});

		pointerdown(menu.querySelector('button')!);
		expect(onclose).not.toHaveBeenCalled();

		pointerdown(document.body);
		expect(onclose).toHaveBeenCalledOnce();

		action.destroy();
	});
});

/** Opens a popup with a text field and a button, as a column's filter is, and says when it closes. */
async function openForm() {
	const menu = document.createElement('div');
	menu.className = 'popup popup-form';
	menu.innerHTML =
		'<input type="search" aria-label="Search"><button type="button">Done</button>';
	document.body.append(menu);
	const onclose = vi.fn();
	const action = openFloating(menu, { x: 10, y: 10, onclose, focus: 'input' });
	onTestFinished(() => {
		action.destroy();
		menu.remove();
	});
	await expect.poll(() => document.activeElement?.tagName).toBe('INPUT');
	return { menu, onclose };
}

/** Gives the spec a window `width` by `height` until it finishes. */
async function sized(width: number, height: number) {
	const was = [innerWidth, innerHeight] as const;
	await page.viewport(width, height);
	onTestFinished(() => page.viewport(...was));
}

/** Covers the window's foot as an on-screen keyboard does: less shows, the window stays as it was. */
function keyboardUp(px: number) {
	const height = innerHeight - px;
	const shows = vi
		.spyOn(visualViewport!, 'height', 'get')
		.mockReturnValue(height);
	onTestFinished(() => shows.mockRestore());
	visualViewport!.dispatchEvent(new Event('resize'));
	dispatchEvent(new Event('resize'));
}

describe('a popup on a phone, as the keyboard comes up', () => {
	it('stays open on a resize that leaves the window as it was, above the keyboard', async () => {
		await sized(390, 800);
		await touchScreen();
		const { menu, onclose } = await openForm();
		expect(menu.getBoundingClientRect().bottom).toBe(800);

		keyboardUp(380);
		expect(onclose).not.toHaveBeenCalled();
		expect(menu.getBoundingClientRect().bottom).toBe(420);
		expect(menu.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
	});

	it('scrolls within what shows where it is taller', async () => {
		await sized(800, 390);
		await touchScreen();
		const { menu } = await openForm();
		menu.style.height = '200px';

		keyboardUp(270);
		const r = menu.getBoundingClientRect();
		expect(r.top).toBeGreaterThanOrEqual(0);
		expect(r.bottom).toBeLessThanOrEqual(120);
		expect(getComputedStyle(menu).overflowY).toBe('auto');
	});

	it('stays through a turn of the screen, placed anew: a sheet upright, a popup sideways', async () => {
		await sized(432, 842);
		await touchScreen();
		const { menu, onclose } = await openForm();
		const field = menu.querySelector('input')!;
		field.value = 'half a word';
		expect(menu.getBoundingClientRect().width).toBe(432);

		await page.viewport(842, 432);
		await expect
			.poll(() => menu.getBoundingClientRect().width)
			.toBeLessThan(842);
		const r = menu.getBoundingClientRect();
		expect(r.left).toBeGreaterThanOrEqual(0);
		expect(r.right).toBeLessThanOrEqual(842);
		expect(r.bottom).toBeLessThanOrEqual(432);
		expect(onclose).not.toHaveBeenCalled();
		expect(document.activeElement).toBe(field);
		expect(field.value).toBe('half a word');

		await page.viewport(432, 842);
		await expect.poll(() => menu.getBoundingClientRect().width).toBe(432);
		expect(menu.getBoundingClientRect().bottom).toBe(842);
	});

	// An app on an iPhone's home screen shrinks the window too, and scrolls the page to the field.
	it('takes a change of height, and a scroll, for the keyboard while a finger types in it', async () => {
		await sized(390, 800);
		await touchScreen();
		const { menu, onclose } = await openForm();
		await page.viewport(390, 420);
		document.dispatchEvent(new Event('scroll'));
		expect(onclose).not.toHaveBeenCalled();

		menu.querySelector('button')!.focus();
		document.dispatchEvent(new Event('scroll'));
		expect(onclose).toHaveBeenCalledOnce();
	});
});

describe('a popup on a computer', () => {
	it.each([
		['a popup', 1600, 2],
		['a sheet, with little of the page on screen', 1200, 3]
	])('opens on the part a pinch zoomed in to: %s', async (_, width, scale) => {
		await sized(width, 800);
		const seen = { left: width - width / scale, width: width / scale };
		pinched(seen);
		const menu = document.createElement('div');
		menu.className = 'popup';
		menu.style.width = '300px';
		document.body.append(menu);
		const action = openFloating(menu, {
			x: width - 60,
			y: 10,
			onclose: () => {}
		});
		onTestFinished(() => {
			action.destroy();
			menu.remove();
		});
		const r = menu.getBoundingClientRect();
		expect(r.left).toBeGreaterThanOrEqual(seen.left);
		expect(r.right).toBeLessThanOrEqual(width);
	});

	it('with a field stays through a resize and another window, pulled back into it', async () => {
		await sized(1200, 700);
		const { menu, onclose } = await openForm();
		menu.style.width = '20rem';
		menu.style.left = '860px';
		await page.viewport(700, 500);
		await expect
			.poll(() => menu.getBoundingClientRect().right)
			.toBeLessThanOrEqual(700);
		dispatchEvent(new Event('blur'));
		expect(onclose).not.toHaveBeenCalled();
	});

	it('without one closes on either', async () => {
		await sized(800, 600);
		for (const happens of [
			() => page.viewport(800, 500),
			() => void dispatchEvent(new Event('blur'))
		]) {
			const menu = document.createElement('div');
			menu.innerHTML = '<button type="button">Group</button>';
			document.body.append(menu);
			const onclose = vi.fn();
			const action = openFloating(menu, { x: 10, y: 10, onclose });
			await happens();
			await expect.poll(() => onclose.mock.calls.length).toBe(1);
			action.destroy();
			menu.remove();
		}
	});
});
