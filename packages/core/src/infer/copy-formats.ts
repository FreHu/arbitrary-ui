/**
 * Writes a block of a table as the formats a copy offers besides CSV and TSV (table.ts): an HTML table
 * for apps that paste tables (email, documents, spreadsheets) and a Markdown table. Both take each cell
 * as it shows, not its raw value: what is pasted reads as what was copied.
 */

/** Describes a cell as it shows: its text, and whether it lines up as a number does. */
export interface ShownCell {
	text: string;
	numeric: boolean;
}

const HTML_ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;'
};

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => HTML_ESCAPES[c]);

/** Lines up a cell: numbers right, the rest left, as the table shows them. */
const cellStyle = (numeric: boolean) =>
	`border:1px solid #c8c8c8;padding:4px 8px;text-align:${numeric ? 'right' : 'left'};vertical-align:top`;

/**
 * Writes an HTML table with inline styles only: a pasted table takes no stylesheet along, and no
 * theme colour either, so it reads on whatever page it lands on. Line breaks in a cell stay breaks.
 */
export function toHtmlTable(
	headers: readonly string[],
	rows: readonly (readonly ShownCell[])[]
): string {
	const numericColumn = headers.map(
		(_, i) => rows.length > 0 && rows.every((r) => r[i]?.numeric || !r[i]?.text)
	);
	const text = (s: string) => escapeHtml(s).replace(/\r?\n/g, '<br>');
	const head = headers
		.map(
			(h, i) =>
				`<th style="${cellStyle(numericColumn[i])};font-weight:bold;background:#f2f2f2">${text(h)}</th>`
		)
		.join('');
	const body = rows
		.map(
			(r) =>
				`<tr>${r.map((c) => `<td style="${cellStyle(c.numeric)}">${text(c.text)}</td>`).join('')}</tr>`
		)
		.join('');
	return `<table style="border-collapse:collapse"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/** Keeps a cell on one line of a Markdown table: pipes escaped, breaks as `<br>`, as GitHub reads them. */
const markdownCell = (s: string) =>
	s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

/** Writes a GitHub-flavoured Markdown table; a column of numbers lines up right. */
export function toMarkdownTable(
	headers: readonly string[],
	rows: readonly (readonly ShownCell[])[]
): string {
	const numericColumn = headers.map(
		(_, i) => rows.length > 0 && rows.every((r) => r[i]?.numeric || !r[i]?.text)
	);
	const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
	return [
		line(headers.map(markdownCell)),
		line(numericColumn.map((n) => (n ? '---:' : '---'))),
		...rows.map((r) => line(r.map((c) => markdownCell(c.text))))
	]
		.map((l) => `${l}\n`)
		.join('');
}
