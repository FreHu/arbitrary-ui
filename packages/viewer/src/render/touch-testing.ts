import { onTestFinished } from 'vitest';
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
