// Reads a Parquet file into its rows, as plain JSON values the viewer's tables show. hyparquet and
// the codecs load when a Parquet file is read: a page that shows none loads none of them.
import type { FileMetaData, ParquetParsers, SchemaElement } from 'hyparquet';
import { decompressor } from './dictionary';
import { columnSummary, type ColumnSummary } from './summary';

const MS_PER_DAY = 86_400_000;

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
	timestampFromMilliseconds: (ms) => isoTime(Number(ms)),
	timestampFromMicroseconds: (us) => isoTime(Number(us / 1000n)),
	timestampFromNanoseconds: (ns) => isoTime(Number(ns / 1_000_000n)),
	dateFromDays: (days) => isoTime(days * MS_PER_DAY).slice(0, 10)
};

const isoTime = (ms: number) => new Date(ms).toISOString();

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
	const metadata = parquetMetadata(file, { parsers });
	const total = Number(metadata.num_rows);
	const rowEnd = rowsFor?.(total);
	const rows = await parquetReadObjects({
		file,
		metadata,
		parsers,
		// Bytes without a text annotation stay bytes; plain() shows them as text when they are.
		utf8: false,
		compressors: codecs,
		...(rowEnd !== undefined && rowEnd < total && { rowEnd })
	});
	const top = topColumns(metadata);
	const columns = top.map((e) => e.name);
	const local = new Set(localTimestamps(metadata));
	const shown = (c: string, v: unknown) => {
		const value = plain(v);
		return local.has(c) && typeof value === 'string'
			? value.replace(/Z$/, '')
			: value;
	};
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
 * Names the top-level timestamp columns that hold a wall-clock time rather than an instant
 * (`isAdjustedToUTC: false`): they show without a time zone, as written.
 */
function localTimestamps(metadata: FileMetaData): string[] {
	return metadata.schema
		.slice(1)
		.filter(
			(e) =>
				e.num_children === undefined
				&& e.logical_type?.type === 'TIMESTAMP'
				&& !e.logical_type.isAdjustedToUTC
		)
		.map((e) => e.name);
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
