import { wrapIndex } from './clamp';
import { plainKey } from './typing';

/**
 * Finds the tab a key moves to in a row of `count` tabs from the one at `at`, as a tab list's keys
 * do: arrows to the next or previous (round the ends), Home and End to the first or last.
 * Returns undefined for any other key, and for one with Alt, Ctrl or Cmd held.
 */
export function tabAfterKey(
	e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>,
	at: number,
	count: number
): number | undefined {
	if (!plainKey(e)) return undefined;
	return {
		ArrowRight: wrapIndex(at + 1, count),
		ArrowLeft: wrapIndex(at - 1, count),
		Home: 0,
		End: count - 1
	}[e.key];
}

/**
 * Shows the tab a key moves to from the one at `at` (tabAfterKey) and focuses its button, as a tab
 * list whose tabs show as they are reached does. Any other key is left alone.
 */
export function showTabAfterKey(
	e: KeyboardEvent,
	at: number,
	buttons: readonly (HTMLElement | undefined)[],
	show: (i: number) => void
) {
	const to = tabAfterKey(e, at, buttons.length);
	if (to === undefined) return;
	e.preventDefault();
	show(to);
	buttons[to]?.focus();
}

/** Lists the buttons in `bar` the keyboard can reach, in order: shown and not disabled. */
const buttonsIn = (bar: Element) =>
	[...bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter(
		(b) => b.getClientRects().length > 0
	);

/**
 * Moves focus between a toolbar's buttons as a toolbar's keys do: Left and Right to the previous or
 * next (round the ends), Home and End to the first or last. A key typed into a field stays there.
 * An attachment: `{@attach arrowsBetweenButtons}`.
 */
export function arrowsBetweenButtons(bar: HTMLElement) {
	function onkeydown(e: KeyboardEvent) {
		if (!plainKey(e) || e.shiftKey || e.defaultPrevented) return;
		const from = e.target as HTMLElement;
		if (from.tagName !== 'BUTTON') return;
		const buttons = buttonsIn(bar);
		const at = buttons.indexOf(from as HTMLButtonElement);
		if (at < 0) return;
		const to = tabAfterKey(e, at, buttons.length);
		if (to === undefined) return;
		e.preventDefault();
		buttons[to].focus();
	}
	bar.addEventListener('keydown', onkeydown);
	return () => bar.removeEventListener('keydown', onkeydown);
}

/**
 * Leaves one Tab stop among the leads of a container's rows, found by `rows` and `lead`: the lead
 * focused last, else the first. The arrows move between them (treeKey, tileKey), so Tab passes a
 * table or a grid of tiles in one step, however many it shows. Rows drawn later (a page, a scroll,
 * a group opened) join as they come. An attachment: `{@attach oneStopIn…}`.
 */
function oneStopAmong(
	rows: string,
	lead: (row: Element) => HTMLElement | null
) {
	return (container: HTMLElement) => {
		let current: HTMLElement | null = null;
		let queued = false;
		const sync = () => {
			queued = false;
			const leads = [...container.querySelectorAll(`:scope > ${rows}`)]
				.map(lead)
				.filter((l) => l !== null);
			if (!current || !leads.includes(current)) current = leads[0] ?? null;
			for (const l of leads) l.tabIndex = l === current ? 0 : -1;
		};
		const queue = () => {
			if (queued) return;
			queued = true;
			queueMicrotask(sync);
		};
		const onfocusin = (e: FocusEvent) => {
			const row = (e.target as Element).closest(rows);
			if (row?.parentElement === container && lead(row) === e.target) {
				current = e.target as HTMLElement;
				queue();
			}
		};
		sync();
		const watch = new MutationObserver(queue);
		watch.observe(container, { childList: true, subtree: true });
		container.addEventListener('focusin', onfocusin);
		return () => {
			watch.disconnect();
			container.removeEventListener('focusin', onfocusin);
		};
	};
}

/** Finds what the keyboard lands on in a tile: its first link or button. */
const tileLead = (tile: Element) =>
	tile.querySelector<HTMLElement>('a[href], button');

/** Leaves one Tab stop among a grid's tiles, the arrows moving between them (tileKey). */
export const oneStopInTiles = oneStopAmong('[data-row]', tileLead);

/**
 * Moves between a grid's tiles from a tile's link, as a file manager's icons do: Left and Right to
 * the one before or after, Up and Down a line of `perLine` tiles up or down, Home and End to the
 * first or last. Tiles are the grid's children that carry `data-row`; returns whether it took the key.
 */
export function tileKey(
	e: KeyboardEvent,
	grid: HTMLElement,
	perLine: number
): boolean {
	if (!plainKey(e) || e.shiftKey) return false;
	const from = e.target as HTMLElement;
	const tile = from.closest('[data-row]');
	if (!tile || !grid.contains(tile) || tileLead(tile) !== from) return false;
	const tiles = [
		...grid.querySelectorAll<HTMLElement>(':scope > [data-row]')
	].filter((t) => tileLead(t));
	const at = tiles.indexOf(tile as HTMLElement);
	const to = {
		ArrowLeft: at - 1,
		ArrowRight: at + 1,
		ArrowUp: at - perLine,
		ArrowDown: at + perLine,
		Home: 0,
		End: tiles.length - 1
	}[e.key];
	if (to === undefined) return false;
	e.preventDefault();
	if (to >= 0 && to < tiles.length) tileLead(tiles[to])?.focus();
	return true;
}

/** Finds what the keyboard lands on in a tree's line: its group's toggle, else its first link or button. */
const leadOf = (row: Element) =>
	row.querySelector<HTMLElement>('.group-toggle, a[href], button');

/** Leaves one Tab stop among a table body's lines, the arrows moving between them (treeKey). */
export const oneStopInTree = oneStopAmong('tr[data-depth]', leadOf);

/**
 * Moves through a table's lines as a file tree's keys do, from a line's toggle or first link: Up and
 * Down to the line above or below, Home and End to the first or last. In a tree, Right opens a
 * closed group or steps into an open one, Left closes an open group or steps up to the group a line
 * is in. Lines are the body's rows that carry `data-depth` (0 outside a tree); returns whether it
 * took the key.
 */
export function treeKey(e: KeyboardEvent, body: HTMLElement): boolean {
	if (!plainKey(e) || e.shiftKey) return false;
	const from = e.target as HTMLElement;
	const row = from.closest('tr[data-depth]');
	if (!row || !body.contains(row) || leadOf(row) !== from) return false;
	const rows = [
		...body.querySelectorAll<HTMLElement>(':scope > tr[data-depth]')
	].filter((r) => leadOf(r));
	const at = rows.indexOf(row as HTMLElement);
	const depth = Number(row.getAttribute('data-depth'));
	const open = from.getAttribute('aria-expanded');
	const go = (r: Element | undefined) => {
		if (r) leadOf(r)?.focus();
	};
	switch (e.key) {
		case 'ArrowDown':
			go(rows[at + 1]);
			break;
		case 'ArrowUp':
			go(rows[at - 1]);
			break;
		case 'Home':
			go(rows[0]);
			break;
		case 'End':
			go(rows.at(-1));
			break;
		case 'ArrowRight':
			if (open === 'false') from.click();
			else if (open === 'true') go(rows[at + 1]);
			else return false;
			break;
		case 'ArrowLeft':
			if (open === 'true') from.click();
			else
				go(
					rows
						.slice(0, at)
						.reverse()
						.find((r) => Number(r.getAttribute('data-depth')) < depth)
				);
			break;
		default:
			return false;
	}
	e.preventDefault();
	return true;
}
