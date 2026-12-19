// Names columns as spreadsheets do: by letters, A to Z, then AA.

/** Gives the letters a spreadsheet names a column by, from its index: 0 → A, 26 → AA. */
export function columnLetter(index: number): string {
	let out = '';
	for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
		out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
	return out;
}

/** Gives a column's index from its letters: A → 0, AA → 26; -1 for anything else. */
export function letterIndex(letters: string): number {
	if (!/^[A-Z]+$/.test(letters)) return -1;
	let n = 0;
	for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
	return n - 1;
}

/** Names the column of a grid's row numbers, as a spreadsheet numbers its rows. */
export const GRID_ROW = 'Row';
