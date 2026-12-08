// F6 and Shift+F6: the keyboard steps between the app's places (each pane shown, the status bar's
// search) as desktop apps' F6 does, back to where it was in each.

/** Remembers what last had focus in each place, so stepping back into it lands there. */
const lastIn = new WeakMap<Element, HTMLElement>();

/** Tells whether `el` shows and Tab reaches it. */
const tabbable = (el: HTMLElement) =>
	el.tabIndex >= 0
	&& !el.matches(':disabled')
	&& el.getClientRects().length > 0;

/** Notes `target` as the place's last focus, for whichever of `places` holds it. */
export function rememberFocus(
	places: readonly Element[],
	target: EventTarget | null
) {
	if (!(target instanceof HTMLElement)) return;
	const place = places.find((p) => p.contains(target));
	if (place && place !== target) lastIn.set(place, target);
}

/** Finds what Tab reaches. */
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';
/** Finds the bars over a table or tiles: their buttons are tools, not where the content starts. */
const TOOLBARS = '.au-table-toolbar, .au-selection';

/**
 * Gives `place` the keyboard: what had it there last, if it still shows; else the first thing Tab
 * reaches past its toolbars, where its content starts; else the first in a toolbar; else the place.
 */
function enter(place: HTMLElement) {
	const last = lastIn.get(place);
	if (
		last?.isConnected
		&& place.contains(last)
		&& last.getClientRects().length
	) {
		last.focus();
		return;
	}
	if (tabbable(place)) {
		place.focus();
		return;
	}
	const stops = [...place.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
		tabbable
	);
	const first = stops.find((el) => !el.closest(TOOLBARS)) ?? stops[0];
	if (first) first.focus();
	else {
		place.tabIndex = -1;
		place.focus();
	}
}

/**
 * Moves the keyboard to the next of `places` (the previous with `back`), round the ends, from the
 * one that has it now; from outside them all, to the first (the last with `back`). Returns whether
 * there was a place to go to.
 */
export function stepPlaces(
	places: readonly HTMLElement[],
	back: boolean
): boolean {
	const n = places.length;
	if (!n) return false;
	const at = places.findIndex((p) => p.contains(document.activeElement));
	const step = back ? n - 1 : 1;
	// From outside them all, as from just before the first (just after the last, going back).
	const from = at >= 0 ? at : (n - step) % n;
	enter(places[(from + step) % n]);
	return true;
}
