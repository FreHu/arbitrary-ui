// Words treated as missing values in table columns.

/**
 * Lists the words exporters write for a missing value: `NULL` (SQL Server Management Studio), `\N`
 * (MySQL, PostgreSQL's text format), `NA` (R), `#N/A` and `N/A` (Excel, people), `NaN`, `None` and
 * `<NA>` (pandas, Python). A subset of what pandas reads as missing by default.
 */
export const MISSING_WORDS: readonly string[] = [
	'NULL',
	'null',
	'\\N',
	'NA',
	'N/A',
	'n/a',
	'#N/A',
	'NaN',
	'nan',
	'None',
	'<NA>'
];

/** Holds MISSING_WORDS, to look a word up in. */
export const MISSING: ReadonlySet<string> = new Set(MISSING_WORDS);

/** Tells whether a cell holds a value: not blank, nor a word for none (MISSING_WORDS). */
export const isFilled = (cell: string | undefined) => {
	const t = cell?.trim();
	if (!t) return false;
	// Looked up only when short and not a number: hashing every cell cost more than the rest.
	const first = t.charCodeAt(0);
	return t.length > 4 || (first >= 48 && first <= 57) || !MISSING.has(t);
};
