// How a list under a field is walked while the field keeps the keyboard: the arrows move the chosen line,
// round the ends, and the list scrolls with it. Every combobox takes both from here (a check in
// scripts/repo holds them to it); what Enter, Tab and Esc do there is each one's own.
import { wrapIndex } from './clamp';
import { plainKey } from './typing';

/**
 * Finds the line an arrow moves to from `active`, in a list of `count`, and takes the key. Gives
 * undefined for any other key, leaving it to the field.
 */
export function arrowedLine(
	e: KeyboardEvent,
	active: number,
	count: number
): number | undefined {
	if (!plainKey(e) || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
	e.preventDefault();
	return count
		? wrapIndex(active + (e.key === 'ArrowDown' ? 1 : -1), count)
		: active;
}

/**
 * Keeps the chosen line of a list, the one with aria-selected, in the list's view: in its middle as the
 * list opens, by the nearer edge after. Scrolls the list alone, never the boxes or the page around it,
 * which would take the field off a phone's screen.
 */
export function keepChosenInView(list: HTMLElement) {
	let opening = true;
	const show = () => {
		const line = list.querySelector('[aria-selected="true"]');
		if (!line) return;
		const frame = list.getBoundingClientRect();
		const { top, bottom } = line.getBoundingClientRect();
		if (opening)
			list.scrollTop += (top + bottom - frame.top - frame.bottom) / 2;
		else if (top < frame.top) list.scrollTop += top - frame.top;
		else if (bottom > frame.bottom) list.scrollTop += bottom - frame.bottom;
		opening = false;
	};
	// Once what's around the list is placed too: a popup not shown yet has nothing to scroll.
	$effect(show);
	const changes = new MutationObserver(show);
	changes.observe(list, {
		subtree: true,
		childList: true,
		attributeFilter: ['aria-selected']
	});
	return () => changes.disconnect();
}
