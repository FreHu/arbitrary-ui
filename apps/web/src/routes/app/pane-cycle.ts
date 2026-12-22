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
/** Finds the bars over a table or tiles, a panel's strip and the editor's tabs: tools, not where the content starts. */
const TOOLBARS =
	'.au-table-toolbar, .au-selection, .panel-strip, .editor-tabs > .bar';

/**
 * Gives `place` the keyboard: what had it there last, if it still shows; else the text it edits (the
 * editor's open tab); else the first thing Tab reaches past its toolbars, where its content starts;
 * else the first in a toolbar; else the place.
 */
export function enter(place: HTMLElement) {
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
	// A code editor's text takes no Tab stop of its own (tabindex -1), yet it is what the pane is for: locked too.
	const text = [
		...place.querySelectorAll<HTMLElement>(
			'[contenteditable=true], [contenteditable][aria-readonly=true]'
		)
	].find((el) => el.getClientRects().length > 0);
	if (text) {
		text.focus();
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

/** Remembers whether the last thing the reader pressed was a key, not a pointer. */
let byKeys = false;

/**
 * Notes whether the reader works by keys or by pointer, for refocusAfterRedraw: a click leaves focus
 * where the browser puts it. Returns what stops it.
 */
export function watchInput(): () => void {
	const key = () => (byKeys = true);
	const pointer = () => (byKeys = false);
	addEventListener('keydown', key, true);
	addEventListener('pointerdown', pointer, true);
	return () => {
		removeEventListener('keydown', key, true);
		removeEventListener('pointerdown', pointer, true);
	};
}

/** Tells whether nothing has the keyboard: what had it went from the page with a redraw. */
const nothingFocused = () =>
	document.activeElement === null || document.activeElement === document.body;

/**
 * Gives `place` the keyboard back once it draws again, where what had it there went with the redraw
 * (a folder opened in Files) and nothing else took it: to the link or button reading `name`, else
 * where its content starts. Only after a key (watchInput): a click leaves focus as the browser does.
 * Does nothing where `place` never had the keyboard, as on opening the page.
 */
export async function refocusAfterRedraw(place: HTMLElement, name?: string) {
	const last = lastIn.get(place);
	if (!byKeys || !last || last.isConnected) return;
	const content = () =>
		[...place.querySelectorAll<HTMLElement>(FOCUSABLE)].some(
			(el) => tabbable(el) && !el.closest(TOOLBARS)
		);
	// The listing draws over a few frames: its toolbar first, then its rows.
	for (let i = 0; i < 30 && !content(); i++)
		await new Promise(requestAnimationFrame);
	if (!nothingFocused()) return;
	const named = name
		? [...place.querySelectorAll<HTMLElement>('a[href], button')].find(
				(el) => el.textContent.trim() === name && el.getClientRects().length
			)
		: undefined;
	if (named) named.focus();
	else enter(place);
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
