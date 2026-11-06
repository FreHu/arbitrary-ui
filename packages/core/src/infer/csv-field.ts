// Writing CSV, apart from reading it (csv.ts): a page that only writes stays without the parser.

/** A field as RFC 4180 writes it: quoted when it holds a quote, a comma, a line break or edge spaces. */
export function csvField(s: string): string {
	return /[",\r\n]/.test(s) || /^\s|\s$/.test(s)
		? `"${s.replace(/"/g, '""')}"`
		: s;
}
