// Writing CSV, apart from reading it (csv.ts): a page that only writes stays without the parser.

/** Writes a field as RFC 4180 writes it: quoted when it holds a quote, a comma, a line break or edge spaces. */
export const csvField = (s: string): string => delimitedField(s, ',');

/** Quotes a field the same way, when it holds `delimiter` (a TSV's tab, a European CSV's `;`). */
export function delimitedField(s: string, delimiter: string): string {
	return s.includes(delimiter) || /["\r\n]/.test(s) || /^\s|\s$/.test(s)
		? `"${s.replace(/"/g, '""')}"`
		: s;
}
