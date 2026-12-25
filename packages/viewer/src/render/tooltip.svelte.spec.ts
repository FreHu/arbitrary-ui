import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { DELAY, addTooltip, cutsText } from './tooltip.svelte.ts';
import { pinched } from './touch-testing';
import './layout.css';

let cleanup: (() => void)[] = [];
afterEach(() => {
	vi.useRealTimers();
	cleanup.forEach((f) => f());
	cleanup = [];
});

/** Builds a field to Tab from, then a button with a tooltip, inside `parent`. */
function setup(text: string, parent: ParentNode = document.body, label = 'Go') {
	const before = document.createElement('input');
	const button = document.createElement('button');
	button.textContent = label;
	button.title = text;
	const away = document.createElement('div');
	away.textContent = 'Away';
	away.style.cssText = 'position: fixed; right: 0; bottom: 0; padding: 8px';
	parent.append(before, button, away);
	const action = addTooltip(button, text);
	cleanup.push(() => {
		action.destroy();
		before.remove();
		button.remove();
		away.remove();
	});
	const root = (parent instanceof ShadowRoot ? parent : document) as ParentNode;
	const tip = () => root.querySelector<HTMLElement>('[role=tooltip]');
	return {
		before,
		button,
		away,
		tip
	};
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Stops the clock for the rest of the test: `vi.advanceTimersByTime` moves it, so a wait takes no time.
 * `performance` stays real: stopped, it starts again at 0, before the last scroll an earlier test made.
 */
const stopClock = () =>
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'Date']
	});

/** Drives the pointer synchronously: a real move is a round trip of unbounded length. */
const enter = (el: Element) =>
	el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
const leave = (el: Element) =>
	el.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
const scroll = () => dispatchEvent(new Event('scroll'));
/** Sends a finger's event to `el`, `dx` px right of where it came down. */
const touch = (el: Element, type: string, dx = 0) =>
	el.dispatchEvent(
		new PointerEvent(type, {
			pointerType: 'touch',
			pointerId: 7,
			clientX: 50 + dx,
			clientY: 50,
			bubbles: true,
			composed: true
		})
	);
/** Polls often: how soon it shows after the delay is part of what these test. */
const SLOW = { interval: 25 };

describe('a tooltip', () => {
	it('shows on hover after a moment, and goes when the pointer leaves', async () => {
		const { button, tip } = setup('Fill the window with this table');
		expect(button.hasAttribute('title'), 'no native one beside it').toBe(false);
		expect(button.getAttribute('aria-description')).toBe(
			'Fill the window with this table'
		);
		enter(button);
		expect(tip(), 'not at once').toBeNull();
		await expect.poll(tip, SLOW).not.toBeNull();
		expect(tip()!.textContent).toBe('Fill the window with this table');
		expect(tip()!.matches(':popover-open')).toBe(true);
		leave(button);
		expect(tip(), 'goes with the pointer').toBeNull();
	});

	it('never takes the pointer: what is under it stays reachable', async () => {
		const { button, tip } = setup('A longer explanation');
		await userEvent.hover(button);
		await expect.poll(tip, SLOW).not.toBeNull();
		const r = tip()!.getBoundingClientRect();
		expect(
			document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
		).not.toBe(tip());
	});

	it('shows none while the page scrolls under a still pointer, then the one it rests on', async () => {
		const { button, away, tip } = setup('Under the pointer');
		// The real pointer away from it first: one an earlier test left over that spot sends the new
		// button a real leave a frame later, which ends the hover this test drives itself.
		await userEvent.hover(away);
		// The pointer is over it as the page starts to scroll.
		scroll();
		enter(button);
		expect(tip(), 'not as it passes under').toBeNull();
		for (let i = 0; i < 12; i++) {
			scroll();
			const at = performance.now();
			await pause(50);
			// A loaded machine can pause longer than the delay, and then one is due.
			if (performance.now() - at < DELAY)
				expect(tip(), 'none while scrolling').toBeNull();
		}
		scroll();
		await expect.poll(tip, SLOW).not.toBeNull();
	});

	it('shows when the keyboard reaches it; Esc hides it and still does what it does there', async () => {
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
		expect(escapes, 'a menu it is in still closes').toBe(1);
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		expect(tip()).toBeNull();
	});

	it('a click shows none: the button acts, it needs no explaining', async () => {
		const { button, away, tip } = setup('Explained');
		// The pointer off the button first: resting there already, its delay would run on the real clock.
		await userEvent.hover(away);
		stopClock();
		await userEvent.click(button);
		vi.advanceTimersByTime(DELAY_AND_MORE);
		expect(tip()).toBeNull();
	});

	it('a tap on what does nothing else shows it; the next touch anywhere hides it', async () => {
		const mark = document.body.appendChild(document.createElement('span'));
		mark.textContent = '!';
		const action = addTooltip(mark, 'Not there');
		cleanup.push(() => {
			action.destroy();
			mark.remove();
		});
		const tip = () => document.querySelector('[role=tooltip]');
		stopClock();
		touch(mark, 'pointerdown');
		touch(mark, 'pointerup');
		expect(tip()?.textContent, 'at once').toBe('Not there');
		vi.advanceTimersByTime(2000);
		expect(tip(), 'stays to be read').not.toBeNull();
		// A tap on it again hides it.
		touch(mark, 'pointerdown');
		touch(mark, 'pointerup');
		expect(tip()).toBeNull();
		touch(mark, 'pointerdown');
		touch(mark, 'pointerup');
		touch(document.body, 'pointerdown');
		expect(tip(), 'a touch elsewhere').toBeNull();
		// A finger that slid away before lifting was scrolling, not tapping.
		touch(mark, 'pointerdown');
		touch(mark, 'pointerup', 40);
		expect(tip()).toBeNull();
	});

	it('a tap on a button acts and shows none; a long press shows it', async () => {
		const { button, away, tip } = setup('Explained');
		// The real pointer off the button: resting on it, it would show the tooltip by hovering.
		await userEvent.hover(away);
		stopClock();
		touch(button, 'pointerdown');
		touch(button, 'pointerup');
		vi.advanceTimersByTime(DELAY_AND_MORE);
		expect(tip()).toBeNull();
		vi.useRealTimers();
		touch(button, 'pointerdown');
		await expect.poll(tip, SLOW).not.toBeNull();
		touch(button, 'pointerup');
		expect(tip(), 'stays a moment after').not.toBeNull();
	});

	it('shows none where the long press opens a menu, whichever comes first', async () => {
		const { button, away, tip } = setup('Explained');
		await userEvent.hover(away);
		const menu = (e: Event) => e.preventDefault();
		const press = () => {
			touch(button, 'pointerdown');
			return () =>
				button.dispatchEvent(
					new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
				);
		};
		// The page's own menu opens on the press, before the tooltip would show.
		button.addEventListener('contextmenu', menu);
		stopClock();
		press()();
		vi.advanceTimersByTime(DELAY_AND_MORE);
		expect(tip()).toBeNull();
		touch(button, 'pointerup');
		vi.useRealTimers();
		// Or after it has: it goes at once.
		const opens = press();
		await expect.poll(tip, SLOW).not.toBeNull();
		opens();
		expect(tip()).toBeNull();
		touch(button, 'pointerup');
		// Or as the finger lifts, as Windows does.
		const late = press();
		await expect.poll(tip, SLOW).not.toBeNull();
		touch(button, 'pointerup');
		late();
		expect(tip()).toBeNull();
		// A menu nothing took, the browser's own on a link, leaves it.
		button.removeEventListener('contextmenu', menu);
		const native = press();
		await expect.poll(tip, SLOW).not.toBeNull();
		native();
		expect(tip()).not.toBeNull();
	});

	it('goes when the finger lifts elsewhere, as in a view that takes the finger to pan', async () => {
		const { button, away, tip } = setup('Explained');
		touch(button, 'pointerdown');
		await expect.poll(tip, SLOW).not.toBeNull();
		// The view captured the finger: its lift reaches the view, not the button.
		touch(away, 'pointerup');
		await expect.poll(tip, { timeout: 3000 }).toBeNull();
		// Moving the finger pans: no long press shows one.
		stopClock();
		touch(button, 'pointerdown');
		touch(away, 'pointermove', 40);
		vi.advanceTimersByTime(DELAY_AND_MORE);
		expect(tip()).toBeNull();
		touch(away, 'pointerup', 40);
	});

	it('a select’s opens above it, clear of the list that opens below', async () => {
		const select = document.body.appendChild(document.createElement('select'));
		select.append(new Option('10'), new Option('15'));
		const action = addTooltip(select, 'Items per page');
		cleanup.push(() => {
			action.destroy();
			select.remove();
		});
		// Room above it, as on a page.
		select.style.cssText = 'position: fixed; top: 200px; left: 20px';
		await userEvent.click(select);
		await expect
			.poll(() => document.querySelector('[role=tooltip]'), SLOW)
			.not.toBeNull();
		const tip = document.querySelector('[role=tooltip]')!;
		expect(tip.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			select.getBoundingClientRect().top
		);
		await userEvent.keyboard('{Escape}');
	});

	it('opens on the part of the page a pinch zoomed in to', () => {
		const seen = { left: innerWidth / 2, width: innerWidth / 2 };
		pinched(seen);
		stopClock();
		const { button, tip } = setup('Groups the items by this column.');
		button.style.cssText = `position: fixed; top: 9px; left: ${innerWidth - 40}px`;
		enter(button);
		vi.advanceTimersByTime(DELAY);
		const r = tip()!.getBoundingClientRect();
		expect(r.left).toBeGreaterThanOrEqual(seen.left);
		expect(r.right).toBeLessThanOrEqual(innerWidth);
	});

	it('says nothing more to a screen reader when it only repeats the name', () => {
		const { button } = setup('Export as…', document.body, '');
		button.setAttribute('aria-label', 'Export as…');
		const again = addTooltip(button, 'Export as…');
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

const DELAY_AND_MORE = DELAY + 500;

describe('a tooltip only for text that is cut', () => {
	/** Puts a line of text `style`d on the page, with the tooltip. */
	function line(style: string, text = 'unitPrice text, 9–20 chars · 6 unique') {
		const scaled = document.createElement('div');
		const el = document.createElement('div');
		el.textContent = text;
		el.tabIndex = 0;
		el.style.cssText = `font: 16px/1.5 monospace; overflow: hidden; ${style}`;
		scaled.append(el);
		document.body.append(scaled);
		const tip = addTooltip(el, undefined, { whenCut: true });
		cleanup.push(() => {
			tip.destroy();
			scaled.remove();
		});
		return { el, scaled };
	}
	const ONE = 'white-space: nowrap; text-overflow: ellipsis;';
	const shown = () => document.querySelector('[role=tooltip]')?.textContent;
	function hover(el: Element) {
		scrollTo(0, 0);
		enter(el);
		vi.advanceTimersByTime(DELAY * 3);
		const text = shown();
		leave(el);
		return text;
	}

	it('shows the whole while it is cut, measured anew each time', async () => {
		await pause(DELAY);
		stopClock();
		const { el } = line(`${ONE} width: 120px`);
		expect(hover(el)).toBe(el.textContent);
		el.style.width = '600px';
		expect(hover(el)).toBeUndefined();
		// Nothing for a screen reader: it hears the text whole.
		expect(el.hasAttribute('aria-description')).toBe(false);
	});

	it('shows on keyboard focus and on a long press', async () => {
		await pause(DELAY);
		const { el } = line(`${ONE} width: 120px`);
		const before = document.createElement('input');
		el.before(before);
		before.focus();
		await userEvent.keyboard('{Tab}');
		expect(shown()).toBe(el.textContent);
		el.blur();
		expect(shown()).toBeUndefined();
		stopClock();
		touch(el, 'pointerdown');
		vi.advanceTimersByTime(600);
		expect(shown()).toBe(el.textContent);
	});

	it('counts lines hidden by a clamp, not letters that reach past a tight line', () => {
		const clamp = (lines: number) =>
			line(
				`width: 120px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${lines}`
			).el;
		expect(cutsText(clamp(2))).toBe(true);
		expect(cutsText(clamp(9))).toBe(false);
		expect(
			cutsText(line('width: max-content; line-height: 0.9', 'gjpqy').el)
		).toBe(false);
	});

	it('is right to a fraction of a pixel, at any zoom and scale', () => {
		const { el, scaled } = line(`${ONE} padding: 0 4px; border: 1px solid`);
		el.style.boxSizing = 'border-box';
		for (const how of [
			'',
			'transform: scale(0.37)',
			'transform: scale(2.3)',
			'zoom: 0.9',
			'zoom: 1.25'
		]) {
			scaled.style.cssText = `width: 900px; transform-origin: 0 0; ${how}`;
			// Letters take their own widths at each zoom.
			el.style.width = 'max-content';
			const whole = parseFloat(getComputedStyle(el).width);
			for (const [by, cut] of [
				[-20, true],
				[-0.4, true],
				[0, false],
				[0.4, false],
				[30, false]
			] as const) {
				el.style.width = `${whole + by}px`;
				expect(cutsText(el), `${how} ${by}`).toBe(cut);
			}
		}
	});
});
