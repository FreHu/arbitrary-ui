import { onTestFinished, vi } from 'vitest';
import { cdp } from 'vitest/browser';

/**
 * Gives the test a finger for its pointer, as a phone has (`(pointer: coarse)`, no hover), until it
 * finishes. What a component read of the pointer as it mounted stays.
 */
export async function touchScreen(): Promise<void> {
	// Chromium's session: its methods are typed by the provider, whose types bring in Node's.
	const session = cdp() as unknown as {
		send(method: string, params: object): Promise<unknown>;
	};
	const touch = (enabled: boolean) =>
		session.send('Emulation.setTouchEmulationEnabled', { enabled });
	await touch(true);
	onTestFinished(async () => void (await touch(false)));
}

/** Shows only the part `seen` of the page until the test finishes, as a pinch zoomed in to it does. */
export function pinched(seen: { left: number; width: number }): void {
	const spies = [
		vi.spyOn(visualViewport!, 'offsetLeft', 'get').mockReturnValue(seen.left),
		vi.spyOn(visualViewport!, 'width', 'get').mockReturnValue(seen.width)
	];
	onTestFinished(() => {
		for (const spy of spies) spy.mockRestore();
	});
}

/**
 * Measures what a finger can hit of `el`: how far a tap still reaches it, going out from its middle
 * each way. A neighbor that takes some of its room, or a box that clips it, shortens it.
 */
export function tapSize(el: Element): { width: number; height: number } {
	const r = el.getBoundingClientRect();
	const x = r.x + r.width / 2;
	const y = r.y + r.height / 2;
	const reach = (dx: number, dy: number) => {
		let n = 0;
		while (n < 200) {
			const at = document.elementFromPoint(x + dx * (n + 1), y + dy * (n + 1));
			if (!at || !el.contains(at)) break;
			n++;
		}
		return n;
	};
	return {
		width: reach(-1, 0) + reach(1, 0) + 1,
		height: reach(0, -1) + reach(0, 1) + 1
	};
}

/**
 * Lists what a finger can reach past the screen's side edges from a button that is on it: the room
 * its `::after` gives around it (controls.css), which would also make the page scroll sideways.
 */
export function pastScreenEdges(): string[] {
	return [...document.querySelectorAll<HTMLElement>('body *')].flatMap((el) => {
		const box = el.getBoundingClientRect();
		// Off the screen already: scrolled out of a wide table.
		if (!box.width || box.left < 0 || box.right > innerWidth) return [];
		const after = getComputedStyle(el, '::after');
		if (after.content === 'none' || after.position !== 'absolute') return [];
		if (!el.checkVisibility()) return [];
		const left = box.left + parseFloat(after.left);
		const right = box.right - parseFloat(after.right);
		if (left >= -0.5 && right <= innerWidth + 0.5) return [];
		const name = el.getAttribute('aria-label') ?? el.textContent?.trim();
		return [`${el.className} "${name}": ${left.toFixed()}..${right.toFixed()}`];
	});
}

/** Sets how much of the runner's page a keyboard leaves, in px. */
const KEYBOARD_LEAVES = 180;

/**
 * Leaves the screen only a small window onto the spec's page, as a phone's keyboard does: the visual
 * viewport smaller than the page, which `scrollIntoView` moves over it. A pinch zoom does that, to 180
 * pixels high whatever the runner's page is (Vitest draws its own around the spec's, but not on CI), and
 * `visualViewport` tells the page of it as a phone's would. Returns a check of whether an element shows
 * in it, up and down: a keyboard takes no width.
 */
export async function keyboardShows(): Promise<(el: Element) => boolean> {
	const session = cdp() as unknown as {
		send(method: string, params: object): Promise<unknown>;
	};
	const scale = (pageScaleFactor: number) =>
		session.send('Emulation.setPageScaleFactor', { pageScaleFactor });
	// The spec runs in a frame the runner shrinks into a corner of its own page, whose visual viewport
	// this is: laid over that page, as large as fits it.
	const top = window.top!;
	const frame = window.frameElement as HTMLElement;
	const style = frame.getAttribute('style');
	const shrunk = Math.min(1, top.innerHeight / innerHeight);
	Object.assign(frame.style, {
		position: 'fixed',
		left: '0',
		top: '0',
		transform: `scale(${shrunk})`,
		zIndex: '2147483647'
	});
	await scale(top.innerHeight / KEYBOARD_LEAVES);
	const seen = top.visualViewport!;
	// The frame's own visual viewport knows nothing of the zoom of the page it is in.
	const told = [
		vi
			.spyOn(visualViewport!, 'offsetTop', 'get')
			.mockImplementation(() => seen.offsetTop / shrunk),
		vi
			.spyOn(visualViewport!, 'height', 'get')
			.mockImplementation(() => seen.height / shrunk)
	];
	onTestFinished(async () => {
		for (const spy of told) spy.mockRestore();
		await scale(1);
		if (style === null) frame.removeAttribute('style');
		else frame.setAttribute('style', style);
	});
	return (el) => {
		const r = el.getBoundingClientRect();
		return (
			r.top * shrunk >= seen.offsetTop - 1
			&& r.bottom * shrunk <= seen.offsetTop + seen.height + 1
		);
	};
}
