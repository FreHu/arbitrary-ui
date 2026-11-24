import { inBackground } from '@arbitrary-ui/viewer/render/in-background';

/** Names an element for a view transition, or takes the name off (''). */
function name(el: HTMLElement | null, value: string) {
	if (el) el.style.viewTransitionName = value;
}

/**
 * Makes a function that runs a change as a view transition, each element given its name so it glides
 * from its old place to its new one. Where the browser has none, or the reader asks for less motion,
 * the change just happens. A glide started while one runs keeps the names on: only the last takes
 * them off when it ends.
 */
export function glider() {
	let last: ViewTransition | undefined;
	return (
		named: [HTMLElement | null, string][],
		change: () => Promise<void>
	) => {
		if (
			!document.startViewTransition
			|| matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			inBackground(change());
			return;
		}
		for (const [el, n] of named) name(el, n);
		const transition = document.startViewTransition(change);
		last = transition;
		inBackground(
			transition.finished.finally(() => {
				if (last !== transition) return;
				for (const [el] of named) name(el, '');
			})
		);
	};
}
