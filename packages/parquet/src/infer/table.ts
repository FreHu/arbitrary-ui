// Reads a Parquet file into its rows, as plain JSON values the viewer's tables show. hyparquet and
// the codecs load when a Parquet file is read: a page that shows none loads none of them.
import type { FileMetaData, ParquetParsers, SchemaElement } from 'hyparquet';
import { bytesToBase64 } from '@arbitrary-ui/core/infer/formats/base64';
import {
	losesDigits,
	rememberWritten
} from '@arbitrary-ui/core/infer/values/written-digits';
import { fileTypes, SNIFF_BYTES } from '@arbitrary-ui/core/plugins';
import { decompressor } from './dictionary';
import { classNames } from './features';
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
	/** Names the values of a column whose file says what they stand for, by the value: class 0 is `healthy`. */
	valueNames: Map<string, Record<string, string>>;
}

/**
 * Writes timestamps and dates as ISO text, as the spreadsheets' do: the document stays plain JSON.
 * Reads a DECIMAL from its unscaled integer, so one wider than a double keeps its digits.
 */
const parsers: Partial<ParquetParsers> = {
	timestampFromMilliseconds: (ms) => instant(ms, 1n),
	timestampFromMicroseconds: (us) => instant(us, 1000n),
	timestampFromNanoseconds: (ns) => instant(ns, 1_000_000n),
	dateFromDays: (days) =>
		isoTime(days * MS_PER_DAY)?.slice(0, 10) ?? String(days),
	decimalFromUnscaled: decimal
};

/**
 * Holds a DECIMAL whose digits a double can't hold: its nearest double, and its digits. plain()
 * makes it the number and remembers the digits on the object holding it (rememberWritten).
 */
class WideDecimal {
	readonly value: number;
	readonly text: string;
	constructor(value: number, text: string) {
		this.value = value;
		this.text = text;
	}
}

/**
 * Reads a DECIMAL from its unscaled integer and scale: a number, a BigInt when it is an integer past
 * 2^53 (as INT64 is), or a WideDecimal when its digits don't fit a double.
 */
function decimal(
	unscaled: bigint,
	scale: number
): number | bigint | WideDecimal {
	if (scale <= 0) {
		const whole = unscaled * 10n ** BigInt(-scale);
		return BigInt(Number(whole)) === whole ? Number(whole) : whole;
	}
	const negative = unscaled < 0n;
	const digits = String(negative ? -unscaled : unscaled).padStart(
		scale + 1,
		'0'
	);
	const text = `${negative ? '-' : ''}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
	const value = Number(text);
	return losesDigits(text, value) ? new WideDecimal(value, text) : value;
}

/**
 * Tells whether a column is a DECIMAL stored as bytes. hyparquet reads the footer's lowest and highest
 * value of such a column as bytes, where it reads those of the other decimals as numbers.
 */
const isByteDecimal = (e: SchemaElement) =>
	e.type === 'BYTE_ARRAY'
	&& (e.converted_type === 'DECIMAL' || e.logical_type?.type === 'DECIMAL');

/** Reads a DECIMAL's scale, from the old field or else the logical type, as hyparquet does. */
const scaleOf = (e: SchemaElement) =>
	e.scale ?? (e.logical_type?.type === 'DECIMAL' ? e.logical_type.scale : 0);

/** Reads a DECIMAL's unscaled integer from its bytes: big-endian two's complement. */
function unscaledOf(bytes: Uint8Array): bigint {
	if (!bytes.length) return 0n;
	let n = 0n;
	for (const b of bytes) n = (n << 8n) | BigInt(b);
	return bytes[0] & 0x80 ? n - (1n << BigInt(8 * bytes.length)) : n;
}

/** Remembers a WideDecimal's digits on the object that now holds its number under `key`. */
function keepDigits(holder: object, key: string | number, read: unknown) {
	if (read instanceof WideDecimal) rememberWritten(holder, key, read.text);
}

/**
 * Keeps the footer's lowest and highest bytes as bytes, for the summary to read as their column's
 * cells read. hyparquet decodes every byte statistic as text, so `00 ff` read as a NUL and a �.
 */
const footerParsers: Partial<ParquetParsers> = {
	...parsers,
	stringFromBytes: (bytes) => bytes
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
	const byteDecimals = new Set(top.filter(isByteDecimal).map((e) => e.name));
	for (const e of top)
		if (
			e.type === 'BYTE_ARRAY'
			&& !e.num_children
			&& !formats.has(e.name)
			// The footer's lowest and highest count too: a file opened with few or no rows read.
			&& readsAsHex([
				...rows.map((r) => (r as Record<string, unknown>)[e.name]),
				...footerBytes(metadata, e.name)
			])
		)
			formats.set(e.name, hexOrPlain);
	const shown = (c: string, v: unknown) =>
		v === null || v === undefined ? v : (formats.get(c) ?? plain)(v);
	// The footer's lowest and highest bytes read as their column's cells do, but a picture or sound
	// there may be cut short, so it shows as hex rather than as a broken picture.
	const footer = (c: string, v: unknown) => {
		if (!(v instanceof Uint8Array) || byteDecimals.has(c)) return shown(c, v);
		return formats.get(c) === hexOrPlain ? hex(v) : (text(v) ?? hex(v));
	};
	return {
		columns,
		total,
		summary: columnSummary(
			metadata,
			bytes,
			top,
			footer,
			decompressor(snappyUncompress, codecs)
		),
		records: rows.map((row) => {
			const record: Record<string, unknown> = {};
			for (const c of columns) {
				const value = shown(c, row[c]);
				if (value !== null && value !== undefined) {
					record[c] = value;
					keepDigits(record, c, row[c]);
				}
			}
			return record;
		}),
		valueNames: classNames(metadata)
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
		if (isByteDecimal(e))
			formats.set(e.name, (v) =>
				plain(v instanceof Uint8Array ? decimal(unscaledOf(v), scaleOf(e)) : v)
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
 * INT64 comes as a BigInt), bytes show as text when they are UTF-8, as base64 when they are a picture
 * or a sound (which the viewer then shows as one), and as hex when neither; structs and lists keep
 * their shape, but a picture or sound in Hugging Face's struct of `bytes` and `path` is the picture.
 */
export function plain(value: unknown): unknown {
	if (typeof value === 'bigint')
		return value >= BigInt(Number.MIN_SAFE_INTEGER)
			&& value <= BigInt(Number.MAX_SAFE_INTEGER)
			? Number(value)
			: value;
	if (value instanceof Uint8Array)
		return text(value) ?? (isMedia(value) ? bytesToBase64(value) : hex(value));
	if (value instanceof Date) return value.toISOString();
	if (ArrayBuffer.isView(value))
		return Array.from(value as unknown as ArrayLike<unknown>, plain);
	if (value instanceof WideDecimal) return value.value;
	if (Array.isArray(value)) {
		const out = value.map(plain);
		value.forEach((v, i) => keepDigits(out, i, v));
		return out;
	}
	const media = mediaFeature(value);
	if (media) return bytesToBase64(media);
	if (value !== null && typeof value === 'object') {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value)) {
			out[k] = plain(v);
			keepDigits(out, k, v);
		}
		return out;
	}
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

/**
 * Tells whether bytes are a picture or a sound, by asking the file types the build has that know
 * one by its first bytes (the images and music plugins). Their base64 is what the viewer shows as
 * a picture or a player; a workbook or a video in a cell stays hex.
 */
function isMedia(bytes: Uint8Array): boolean {
	const head = bytes.subarray(0, SNIFF_BYTES);
	return fileTypes().some(
		(t) =>
			(t.mime?.startsWith('image/') || t.mime?.startsWith('audio/'))
			&& t.sniff?.(head)
	);
}

/**
 * Finds the picture or sound in the struct Hugging Face's `datasets` writes for an Image or Audio
 * feature: `bytes` and `path`, nothing else. The path is the name the file was loaded from, often
 * empty once the bytes are in the dataset; the cell shows the picture instead of a record of the two.
 */
function mediaFeature(value: unknown): Uint8Array | undefined {
	if (value === null || typeof value !== 'object') return undefined;
	const keys = Object.keys(value);
	if (keys.length !== 2 || !keys.includes('bytes') || !keys.includes('path'))
		return undefined;
	const { bytes } = value as { bytes: unknown };
	return bytes instanceof Uint8Array && isMedia(bytes) ? bytes : undefined;
}

/**
 * Tells whether a column of bytes with no text annotation reads as hex in every cell, so a column of
 * hashes doesn't show one cell as hex and the next as text because its bytes happen to be printable.
 * It reads as text only when every cell is text, as pictures or sounds only when every cell is one.
 */
function readsAsHex(values: readonly unknown[]): boolean {
	const bytes = values.filter((v) => v instanceof Uint8Array);
	return !bytes.every((b) => text(b) !== undefined) && !bytes.every(isMedia);
}

/** Lists the lowest and highest bytes the footer records for a top-level column, in every row group. */
function footerBytes(metadata: FileMetaData, column: string): unknown[] {
	return metadata.row_groups.flatMap((g) =>
		g.columns
			.filter((c) => c.meta_data?.path_in_schema[0] === column)
			.flatMap((c) => [
				c.meta_data?.statistics?.min_value,
				c.meta_data?.statistics?.max_value
			])
	);
}

const hexOrPlain = (v: unknown) =>
	v instanceof Uint8Array ? hex(v) : plain(v);
