// Reads a Parquet file into its rows, as plain JSON values the viewer's tables show. hyparquet and
// the codecs load when a Parquet file is read: a page that shows none loads none of them.
import type { FileMetaData, ParquetParsers, SchemaElement } from 'hyparquet';
import { decompressor } from './dictionary';
import { columnSummary, type ColumnSummary } from './summary';

const MS_PER_DAY = 86_400_000;

/** Lists the converted types hyparquet refuses: their columns are read as plain bytes. */
const UNREAD = new Set(['INTERVAL', 'BSON']);

/**
 * Holds what a Parquet file opens as: its column names in the file's order, a record per row read,
 * how many rows the file holds, and its columns described from the footer.
 */
export interface ParquetTable {
	columns: string[];
	records: Record<string, unknown>[];
	total: number;
	summary: ColumnSummary[];
}

/** Writes timestamps and dates as ISO text, as the spreadsheets' do: the document stays plain JSON. */
const parsers: Partial<ParquetParsers> = {
	timestampFromMilliseconds: (ms) => instant(ms, 1n),
	timestampFromMicroseconds: (us) => instant(us, 1000n),
	timestampFromNanoseconds: (ns) => instant(ns, 1_000_000n),
	dateFromDays: (days) =>
		isoTime(days * MS_PER_DAY)?.slice(0, 10) ?? String(days)
};

/**
 * Reads the footer's lowest and highest bytes as the rows read their cells: text when they are UTF-8,
 * hex when not. hyparquet decodes every byte statistic as text, so `00 ff` read as a NUL and a �.
 */
const footerParsers: Partial<ParquetParsers> = {
	...parsers,
	stringFromBytes: (bytes) => bytes && (text(bytes) ?? hex(bytes))
};

/**
 * Writes a timestamp counted in units of 1/`perMs` ms as ISO text. A count past what a date holds
 * (about 275,000 years either way) stays its number, as written: one cell, not the whole file, is odd.
 */
function instant(count: unknown, perMs: bigint): string {
	const n = countOf(count);
	return isoTime(Number(n / perMs)) ?? String(n);
}

const isoTime = (ms: number): string | undefined => {
	const d = new Date(ms);
	return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

/**
 * Reads a timestamp's count: a number or BigInt, or for one stored as FIXED_LEN_BYTE_ARRAY (12 bytes,
 * room for nanoseconds past INT64), its bytes, little-endian two's complement.
 */
function countOf(v: unknown): bigint {
	if (typeof v === 'bigint') return v;
	if (typeof v === 'number') return BigInt(Math.trunc(v));
	if (!(v instanceof Uint8Array) || !v.length) return 0n;
	let n = 0n;
	for (let i = v.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(v[i]);
	return v[v.length - 1] & 0x80 ? n - (1n << BigInt(8 * v.length)) : n;
}

/** Tells whether a file's first bytes are Parquet's magic number, `PAR1`. */
export const isParquet = (head: Uint8Array) =>
	head[0] === 0x50 && head[1] === 0x41 && head[2] === 0x52 && head[3] === 0x31;

/**
 * Reads a Parquet file's rows and describes its columns: every row, or as many as `rowsFor` picks
 * once the footer says how many there are.
 */
export async function readParquet(
	bytes: Uint8Array,
	{ rowsFor }: { rowsFor?: (total: number) => number | undefined } = {}
): Promise<ParquetTable> {
	const [
		{ parquetMetadata, parquetReadObjects, snappyUncompress },
		{ codecs }
	] = await Promise.all([import('hyparquet'), import('./codecs')]);
	const file = bytes.buffer.slice(
		bytes.byteOffset,
		bytes.byteOffset + bytes.byteLength
	) as ArrayBuffer;
	const metadata = parquetMetadata(file, { parsers: footerParsers });
	const total = Number(metadata.num_rows);
	const rowEnd = rowsFor?.(total);
	const rows = await parquetReadObjects({
		file,
		// hyparquet refuses INTERVAL and BSON, and then the whole file: read as their bytes instead,
		// an INTERVAL shown by columnFormats, a BSON document as hex.
		metadata: {
			...metadata,
			schema: metadata.schema.map((e) =>
				UNREAD.has(e.converted_type ?? '') || e.logical_type?.type === 'BSON'
					? { ...e, converted_type: undefined, logical_type: undefined }
					: e
			)
		},
		parsers,
		// Bytes without a text annotation stay bytes; plain() shows them as text when they are.
		utf8: false,
		compressors: codecs,
		...(rowEnd !== undefined && rowEnd < total && { rowEnd })
	});
	const top = topColumns(metadata);
	const columns = top.map((e) => e.name);
	const formats = columnFormats(top);
	const shown = (c: string, v: unknown) =>
		v === null || v === undefined ? v : (formats.get(c) ?? plain)(v);
	return {
		columns,
		total,
		summary: columnSummary(
			metadata,
			bytes,
			top,
			shown,
			decompressor(snappyUncompress, codecs)
		),
		records: rows.map((row) => {
			const record: Record<string, unknown> = {};
			for (const c of columns) {
				const value = shown(c, row[c]);
				if (value !== null && value !== undefined) record[c] = value;
			}
			return record;
		})
	};
}

/** Lists the file's top-level columns; a struct's or list's own fields stay inside its value. */
function topColumns(metadata: FileMetaData): SchemaElement[] {
	const [root, ...rest] = metadata.schema;
	const top: SchemaElement[] = [];
	let i = 0;
	for (let n = 0; n < (root.num_children ?? 0); n++) {
		top.push(rest[i]);
		i += descendants(rest, i) + 1;
	}
	return top;
}

/** Counts the schema elements under the one at `i`, in Parquet's depth-first list. */
function descendants(schema: SchemaElement[], i: number): number {
	let count = 0;
	for (let n = 0; n < (schema[i].num_children ?? 0); n++)
		count += descendants(schema, i + count + 1) + 1;
	return count;
}

/**
 * Says how the top-level columns whose type plain() can't tell show their values, by name:
 * - a timestamp of a wall-clock time rather than an instant (`isAdjustedToUTC: false`): without a
 *   time zone, as written
 * - a time of day: `13:45:30.123`, its fraction as long as the stored unit needs
 * - an INTERVAL: an ISO 8601 duration, `P1M2DT3H`
 */
function columnFormats(
	top: SchemaElement[]
): Map<string, (v: unknown) => unknown> {
	const formats = new Map<string, (v: unknown) => unknown>();
	for (const e of top) {
		if (e.num_children) continue;
		const logical = e.logical_type;
		if (logical?.type === 'TIMESTAMP' && !logical.isAdjustedToUTC)
			formats.set(e.name, (v) => {
				const value = plain(v);
				return typeof value === 'string' ? value.replace(/Z$/, '') : value;
			});
		const unit =
			logical?.type === 'TIME'
				? logical.unit
				: OLD_TIME_UNITS[e.converted_type ?? ''];
		if (unit) formats.set(e.name, (v) => clock(countOf(v), unit));
		if (e.converted_type === 'INTERVAL')
			formats.set(e.name, (v) =>
				v instanceof Uint8Array && v.length === 12 ? duration(v) : plain(v)
			);
	}
	return formats;
}

const DIGITS = { MILLIS: 3, MICROS: 6, NANOS: 9 } as const;

/** Maps the converted types older writers mark a time of day with to its unit. */
const OLD_TIME_UNITS: Partial<Record<string, keyof typeof DIGITS>> = {
	TIME_MILLIS: 'MILLIS',
	TIME_MICROS: 'MICROS'
};

/** Writes a time of day counted in `unit` since midnight: `13:45:30.123`, no fraction when it is 0. */
function clock(count: bigint, unit: keyof typeof DIGITS): string {
	const per = 10n ** BigInt(DIGITS[unit]);
	const seconds = Number(count / per);
	const fraction = String(count % per)
		.padStart(DIGITS[unit], '0')
		.replace(/0+$/, '');
	const two = (n: number) => String(n).padStart(2, '0');
	const hms = `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
	return fraction ? `${hms}.${fraction}` : hms;
}

/** Writes Parquet's INTERVAL (months, days, milliseconds, each a little-endian uint32) as ISO 8601. */
function duration(b: Uint8Array): string {
	const view = new DataView(b.buffer, b.byteOffset, 12);
	const months = view.getUint32(0, true);
	const days = view.getUint32(4, true);
	const ms = view.getUint32(8, true);
	const date = `${months ? `${months}M` : ''}${days ? `${days}D` : ''}`;
	const h = Math.floor(ms / 3_600_000);
	const m = Math.floor(ms / 60_000) % 60;
	const s = (ms % 60_000) / 1000;
	const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`;
	const iso = `P${date}${time ? `T${time}` : ''}`;
	return iso === 'P' ? 'PT0S' : iso;
}

/**
 * Turns a decoded value into plain JSON: an integer that fits a number becomes one (Parquet's
 * INT64 comes as a BigInt), bytes show as text when they are UTF-8 and as hex when not, structs and
 * lists keep their shape.
 */
export function plain(value: unknown): unknown {
	if (typeof value === 'bigint')
		return value >= BigInt(Number.MIN_SAFE_INTEGER)
			&& value <= BigInt(Number.MAX_SAFE_INTEGER)
			? Number(value)
			: value;
	if (value instanceof Uint8Array) return text(value) ?? hex(value);
	if (value instanceof Date) return value.toISOString();
	if (ArrayBuffer.isView(value))
		return Array.from(value as unknown as ArrayLike<unknown>, plain);
	if (Array.isArray(value)) return value.map(plain);
	if (value !== null && typeof value === 'object')
		return Object.fromEntries(
			Object.entries(value).map(([k, v]) => [k, plain(v)])
		);
	if (typeof value === 'number' && !Number.isFinite(value))
		return String(value);
	return value;
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** Reads bytes as UTF-8 text, or returns undefined when they aren't UTF-8 or hold control characters. */
function text(bytes: Uint8Array): string | undefined {
	try {
		const s = utf8.decode(bytes);
		// eslint-disable-next-line no-control-regex -- control characters mark bytes that aren't text
		return /[\u0000-\u0008\u000e-\u001f]/.test(s) ? undefined : s;
	} catch {
		return undefined;
	}
}

const hex = (bytes: Uint8Array) =>
	Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
