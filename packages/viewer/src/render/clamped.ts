/**
 * Whether a line-clamped element hides any of its text, told to `onchange` now and whenever its
 * size changes (a column resized, the window narrowed). One observer for every such element.
 */
const listeners = new WeakMap<Element, (clamped: boolean) => void>();

const observer =
	typeof ResizeObserver === 'undefined'
		? undefined
		: new ResizeObserver((entries) => {
				for (const { target } of entries) {
					const el = target as HTMLElement;
					listeners.get(el)?.(el.scrollHeight > el.clientHeight + 1);
				}
			});

/** `{@attach clamped((c) => …)}` on the clamped element. */
export function clamped(onchange: (clamped: boolean) => void) {
	return (el: HTMLElement) => {
		listeners.set(el, onchange);
		observer?.observe(el);
		return () => {
			observer?.unobserve(el);
			listeners.delete(el);
		};
	};
}
