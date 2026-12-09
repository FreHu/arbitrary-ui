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
