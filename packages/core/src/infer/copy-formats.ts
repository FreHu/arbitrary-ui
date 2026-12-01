/**
 * Writes a block of a table as the formats a copy offers besides CSV and TSV (table.ts): an HTML table
 * for apps that paste tables (email, documents, spreadsheets) and a Markdown table. Both take each cell
 * as it shows, not its raw value: what is pasted reads as what was copied. A spreadsheet pasting the
 * HTML takes the value under the text, where the cell gives one.
 */
import { stringify } from './json';
import { dateFormat } from '../i18n/intl';

/**
 * Describes a cell as it shows: its text, whether it lines up as a number does, and the value under it
 * when a spreadsheet should get that rather than the text (a number, true or false, a moment).
 */
export interface ShownCell {
	text: string;
	numeric: boolean;
	value?: number | boolean | { ms: number; time: boolean; zone?: string };
	/** Holds the spreadsheet number format that shows a number `value` as `text` does (numberFormatOf). */
	format?: string;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Writes text around a number as a number format's literal: spaces bare, the rest quoted. */
function literal(s: string): string {
	const [, lead, core, trail] = /^(\s*)(.*?)(\s*)$/su.exec(s)!;
	const quoted = core ? `"${core.replace(/"/g, '')}"` : '';
	return `${lead.replace(/\s/g, ' ')}${quoted}${trail.replace(/\s/g, ' ')}`;
}

/**
 * Finds the number format (Excel's and Sheets' syntax) that shows `value` as `text` shows it: its
 * decimals, its grouping, and what stands around the number ("244,55 €" gives `#,##0.00 "€"`).
 * `locale` names the separators the text uses. Undefined unless the number in the text is `value` at
 * the shown precision: a cell that shows something else (25 % for 0.25, 1.2 MB for bytes) gets no
 * format, which would misstate it.
 */
export function numberFormatOf(
	text: string,
	value: number,
	locale?: string
): string | undefined {
	const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
	const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
	const groupChars = [
		...new Set([
			parts.find((p) => p.type === 'group')?.value ?? ',',
			// Spaces group thousands in many locales: no-break, narrow no-break, or a plain one typed.
			' ',
			' ',
			' '
		])
	].filter((g) => g !== decimal);
	const group = `(?:${groupChars.map(escapeRegExp).join('|')})`;
	const number = new RegExp(
		`[-−]?(?:\\d{1,3}(?:${group}\\d{3})+|\\d+)(?:${escapeRegExp(decimal)}(\\d+))?`
	);
	const m = number.exec(text);
	if (!m) return undefined;
	const decimals = m[1]?.length ?? 0;
	const read = Number(
		m[0]
			.replace('−', '-')
			.replace(new RegExp(group, 'g'), '')
			.replace(decimal, '.')
	);
	if (!(Math.abs(read - value) <= 0.5 * 10 ** -decimals + 1e-9))
		return undefined;
	const grouped = new RegExp(group).test(m[0]) || Math.abs(value) < 1000;
	const digits = `${grouped ? '#,##0' : '0'}${decimals ? `.${'0'.repeat(decimals)}` : ''}`;
	return `${literal(text.slice(0, m.index))}${digits}${literal(text.slice(m.index + m[0].length))}`;
}

/** Holds the moment's date and time on the clock of its zone (the reader's own when none), as UTC fields. */
function wallClock(ms: number, zone: string | undefined): number {
	if (!zone) return ms - new Date(ms).getTimezoneOffset() * 60_000;
	const parts = Object.fromEntries(
		dateFormat('en-US', {
			timeZone: zone,
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		})
			.formatToParts(ms)
			.map((p) => [p.type, Number(p.value)])
	);
	return Date.UTC(
		parts.year,
		parts.month - 1,
		parts.day,
		parts.hour,
		parts.minute,
		parts.second,
		ms % 1000
	);
}

/** Counts days since 1899-12-30, as Excel and Sheets store a date: the time of day is the fraction. */
const EPOCH_1899 = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;

/**
 * Writes what Excel and Sheets read in a pasted cell besides its text, so a number sums and a date sorts
 * there: Excel's x:num and x:bool (inside its namespace, see toHtmlTable), Sheets' data-sheets-value
 * (inside its origin tag). Tried in both by pasting: without these, each takes the text as text.
 */
function spreadsheetValue({ value, format }: ShownCell): {
	attrs: string;
	/** Holds Excel's number format as a CSS declaration, written as pasting showed each kind read. */
	css?: string;
} {
	if (typeof value === 'boolean')
		return {
			attrs: ` x:bool="${value ? 'TRUE' : 'FALSE'}" data-sheets-value='{"1":4,"4":${value ? 1 : 0}}'`
		};
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) return { attrs: '' };
		const attrs = ` x:num="${value}" data-sheets-value='{"1":3,"3":${value}}'`;
		if (!format) return { attrs };
		// Excel took a currency's quotes only written plainly in double quotes ('#,##0.00 \"CZK\"' lost
		// the currency); Sheets takes the same pattern as a number format of type 2.
		const sheets = stringify({ 1: 2, 2: format, 3: 1 }).replace(/'/g, '&#39;');
		return {
			attrs: `${attrs} data-sheets-numberformat='${sheets}'`,
			css: `mso-number-format:"${format.replace(/"/g, '\\"')}"`
		};
	}
	if (!value) return { attrs: '' };
	const serial = (wallClock(value.ms, value.zone) - EPOCH_1899) / DAY;
	const pattern = value.time ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd';
	return {
		attrs: ` x:num="${serial}" data-sheets-value='{"1":3,"3":${serial}}' data-sheets-numberformat='{"1":5,"2":"${pattern}","3":1}'`,
		css: `mso-number-format:'${pattern}'`
	};
}

const HTML_ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;'
};

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => HTML_ESCAPES[c]);

/** Lines up a cell: numbers right, the rest left, as in the table. */
const cellStyle = (numeric: boolean) =>
	`border:1px solid #c8c8c8;padding:4px 8px;text-align:${numeric ? 'right' : 'left'};vertical-align:top`;

/** Says, per column, whether it holds numbers only, empty cells aside: such a column lines up right. */
function numericColumns(
	headers: readonly string[],
	rows: readonly (readonly ShownCell[])[]
): boolean[] {
	return headers.map(
		(_, i) => rows.length > 0 && rows.every((r) => r[i]?.numeric || !r[i]?.text)
	);
}

/**
 * Writes an HTML table with inline styles only: a pasted table takes no stylesheet along, and no
 * theme color either, so it reads on whatever page it lands on. Line breaks in a cell stay breaks.
 *
 * Email and documents show each cell's text. Excel and Sheets take a cell's value instead, where it
 * has one: Excel reads its marks only inside its own namespace, Sheets only inside its origin tag, so
 * the table sits in both. A page ignores both.
 */
export function toHtmlTable(
	headers: readonly string[],
	rows: readonly (readonly ShownCell[])[]
): string {
	const numericColumn = numericColumns(headers, rows);
	const text = (s: string) => escapeHtml(s).replace(/\r?\n/g, '<br>');
	const head = headers
		.map(
			(h, i) =>
				`<th style="${cellStyle(numericColumn[i])};font-weight:bold;background:#f2f2f2">${text(h)}</th>`
		)
		.join('');
	const td = (c: ShownCell) => {
		const { attrs, css } = spreadsheetValue(c);
		const style = css ? `${cellStyle(c.numeric)};${css}` : cellStyle(c.numeric);
		// A style holding double quotes (a number format's literal) sits in single quotes.
		const quoted = style.includes('"')
			? `'${style.replace(/'/g, '&#39;')}'`
			: `"${style}"`;
		return `<td style=${quoted}${attrs}>${text(c.text)}</td>`;
	};
	const body = rows.map((r) => `<tr>${r.map(td).join('')}</tr>`).join('');
	const table = `<table style="border-collapse:collapse"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
	return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><body><google-sheets-html-origin>${table}</google-sheets-html-origin></body></html>`;
}

/** Keeps a cell on one line of a Markdown table: pipes escaped, breaks as `<br>`, as GitHub reads them. */
const markdownCell = (s: string) =>
	s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

/** Writes a GitHub-flavoured Markdown table; a column of numbers lines up right. */
export function toMarkdownTable(
	headers: readonly string[],
	rows: readonly (readonly ShownCell[])[]
): string {
	const numericColumn = numericColumns(headers, rows);
	const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
	return [
		line(headers.map(markdownCell)),
		line(numericColumn.map((n) => (n ? '---:' : '---'))),
		...rows.map((r) => line(r.map((c) => markdownCell(c.text))))
	]
		.map((l) => `${l}\n`)
		.join('');
}
