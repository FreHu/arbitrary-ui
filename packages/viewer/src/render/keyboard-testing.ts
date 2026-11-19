// Reaches controls from the keyboard alone, for the render specs.
import { expect } from 'vitest';
import { userEvent } from 'vitest/browser';

/** Returns what has the keyboard. */
export const focused = () => document.activeElement;

/** Tabs forward until `target` has focus: the keyboard reaches it, in at most `most` steps. */
export async function tabTo(target: () => Element | null, most = 80) {
	for (let i = 0; i < most && focused() !== target(); i++)
		await userEvent.keyboard('{Tab}');
	expect(focused()).toBe(target());
}
