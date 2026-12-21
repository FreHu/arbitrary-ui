import { addTooltip } from '../tooltip.svelte.ts';

/**
 * Shows a table cell's value with an ellipsis where it doesn't fit: its first child holds the whole
 * value, wrapping anywhere but clamped to one line that ends in "…"; while lines are hidden
 * (`data-overflowing`), its `data-end` shows after it (`.au-ellipsis` in hooks.css), so the "…"
 * sits in the middle. The whole value stays one piece of text, so double-clicking, copying and
 * finding in the page get all of it. One observer for every such cell: a column resized or the
 * window narrowed sets them again.
 */
const tips = new WeakMap<HTMLElement, ReturnType<typeof addTooltip>>();

const observer =
	typeof ResizeObserver === 'undefined'
		? undefined
		: new ResizeObserver((entries) => {
				const found = entries.map(({ target }) => {
					const whole = target.firstElementChild as HTMLElement;
					return [
						target as HTMLElement,
						whole.scrollHeight > whole.clientHeight + 1
					] as const;
				});
				// Showing the end resizes the element: done in the next frame, it's a resize to
				// observe then, not one the browser reports as a loop.
				requestAnimationFrame(() => {
					for (const [el, overflowing] of found) {
						el.toggleAttribute('data-overflowing', overflowing);
						// The whole value as the tooltip while it doesn't show, unless it has its own.
						if (!el.hasAttribute('data-titled')) {
							const whole = overflowing
								? el.firstElementChild?.textContent?.trim()
								: undefined;
							const tip = tips.get(el);
							if (tip) tip.update(whole);
							else if (whole) tips.set(el, addTooltip(el, whole));
						}
					}
				});
			});

/** Attaches as `{@attach ellipsis}` on the value's element. */
export function ellipsis(el: HTMLElement) {
	observer?.observe(el);
	return () => {
		observer?.unobserve(el);
		tips.get(el)?.destroy();
		tips.delete(el);
	};
}
