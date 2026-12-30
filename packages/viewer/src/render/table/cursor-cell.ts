// The cell under a table's keyboard cursor, for what a click on a cell does from the keys: its menu
// (Shift+F10, the menu key) and the jump to its text (Alt+Enter).

/**
 * Finds the cell a table's keyboard cursor is on: the cursor's cell, else the first value of the
 * cursor's row. Null where `grid` has no cursor (it isn't focused, or isn't a table's grid).
 */
export function cursorCell(grid: Element): HTMLElement | null {
	const id = grid.getAttribute('aria-activedescendant');
	if (!id) return null;
	const root = grid.getRootNode() as Document | ShadowRoot;
	const row = root.getElementById(id);
	if (!row || !grid.contains(row)) return null;
	return (
		row.querySelector<HTMLElement>(':scope > .au-active-cell')
		?? row.querySelector<HTMLElement>(':scope > .au-td[data-path]')
	);
}

/**
 * Opens the menu a right-click on the cell under `grid`'s cursor opens, where the menu key or
 * Shift+F10 asked for the grid's own (the browser's `contextmenu` event from the keys lands on what
 * has focus). The menu opens under the cell. Leaves any other `contextmenu` alone.
 */
export function cellMenuFromKeys(e: MouseEvent, grid: Element) {
	if (e.target !== grid) return;
	const cell = cursorCell(grid);
	if (!cell) return;
	e.preventDefault();
	const r = cell.getBoundingClientRect();
	cell.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: r.left,
			clientY: r.bottom
		})
	);
}
