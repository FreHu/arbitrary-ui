// Text formats as their standards write them: CSV, logfmt, and the timestamps of common logs.
import { csvField } from '../../packages/core/src/infer/csv-field.ts';

/** CSV of rows of fields, quoted as RFC 4180 says; lines end in `\n`, which git keeps as is. */
export function csv(rows: (string | number)[][]) {
	const lines = rows.map((row) =>
		row.map((v) => csvField(String(v))).join(',')
	);
	return `${lines.join('\n')}\n`;
}

/** A logfmt line: `key=value` pairs, values quoted when they hold spaces, quotes or `=`. */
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

/** Apache and Nginx Combined Log Format, in UTC: `27/Oct/2026:08:15:02 +0000`. */
export function clfTime(t: number) {
	const d = new Date(t);
	return `${pad(d.getUTCDate())}/${MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}:${clock(d)} +0000`;
}

/** Syslog (RFC 3164), no year or zone: `Oct  7 08:15:02`. */
export function syslogTime(t: number) {
	const d = new Date(t);
	return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${clock(d)}`;
}

/** Logback's and log4j's default, in UTC: `2026-10-27 08:15:02,123`. */
export function logbackTime(t: number) {
	const d = new Date(t);
	return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${clock(d)},${pad(d.getUTCMilliseconds(), 3)}`;
}
