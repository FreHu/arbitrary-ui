// Writes text formats as their standards do: CSV, logfmt, and the timestamps of common logs.
import { escapeHtml } from '../../packages/core/src/infer/values/escape-html.ts';
import { csvField } from '../../packages/core/src/infer/formats/csv-field.ts';

/** Writes CSV of rows of fields, quoted as RFC 4180 says; lines end in `\n`, which git keeps as is. */
export function csv(rows: (string | number)[][]) {
	const lines = rows.map((row) =>
		row.map((v) => csvField(String(v))).join(',')
	);
	return `${lines.join('\n')}\n`;
}

/** Writes a logfmt line: `key=value` pairs, values quoted when they hold spaces, quotes or `=`. */
export const logfmt = (fields: [string, string | number][]) =>
	fields
		.map(
			([k, v]) =>
				`${k}=${typeof v === 'string' && /[\s"=]/.test(v) ? JSON.stringify(v) : v}`
		)
		.join(' ');

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const clock = (d: Date) =>
	`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;

/** Formats a time in Apache and Nginx Combined Log Format, in UTC: `27/Oct/2026:08:15:02 +0000`. */
export function clfTime(t: number) {
	const d = new Date(t);
	return `${pad(d.getUTCDate())}/${MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}:${clock(d)} +0000`;
}

/** Formats a time as Syslog (RFC 3164), with no year or zone: `Oct  7 08:15:02`. */
export function syslogTime(t: number) {
	const d = new Date(t);
	return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${clock(d)}`;
}

/** Turns text into lower-case letters and digits joined by hyphens, as an address or file name: "Tables & grids" → "tables-grids". */
export const slug = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Escapes text or an attribute's value for XML. */
export const xmlText = (s: string | number) => escapeHtml(String(s));

/**
 * Builds an XML element: attributes from `attrs` (undefined left out), then `body`, already XML; none
 * makes it self-closing. A body of children is indented under it, their tags only: a line of
 * text inside one (a stack trace) stays as written.
 */
export function xmlElement(
	name: string,
	attrs: Record<string, string | number | undefined>,
	body?: string | string[]
): string {
	const a = Object.entries(attrs)
		.filter(([, v]) => v !== undefined)
		.map(([k, v]) => ` ${k}="${xmlText(v!)}"`)
		.join('');
	if (body === undefined) return `<${name}${a}/>`;
	if (typeof body === 'string') return `<${name}${a}>${body}</${name}>`;
	const inner = body
		.map((c) => `  ${c.replace(/\n(\s*<)/g, '\n  $1')}`)
		.join('\n');
	return `<${name}${a}>\n${inner}\n</${name}>`;
}

/** Formats a time as Logback's and log4j's default, in UTC: `2026-10-27 08:15:02,123`. */
export function logbackTime(t: number) {
	const d = new Date(t);
	return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${clock(d)},${pad(d.getUTCMilliseconds(), 3)}`;
}
