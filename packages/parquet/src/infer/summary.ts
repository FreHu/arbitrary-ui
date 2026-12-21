// Describes a Parquet file's columns from its footer, without reading its rows: each column's type,
// how many of its values are empty, its lowest and highest value, and a text column's distinct
// values where the writer kept them in dictionaries. Answers what people ask first of a Parquet
// file, at once, however many rows it holds.
import type {
	ColumnMetaData,
	CompressionCodec,
	FileMetaData,
	SchemaElement
} from 'hyparquet';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { keepDigits, numberOf, WideDecimal } from './decimal';
import { dictionaryValues } from './dictionary';

/** Sets how many distinct values a column lists by name; more, and it gives their count alone. */
const LISTED_VALUES = 20;

/** Describes one column of the file: a row of the table the summary shows. */
export interface ColumnSummary {
	column: string;
	/** Names its type as Parquet does: STRING, INT64, TIMESTAMP, DECIMAL(10,2), LIST, STRUCT. */
	type: string;
	/** Counts its empty values, where every row group says. */
	empty?: number;
	min?: unknown;
	max?: unknown;
	/** Counts a text column's distinct values, where its dictionaries hold them all. */
	distinct?: number;
	/** Lists those values, sorted, where there are few. */
	values?: string[];
}

/**
 * Describes each top-level column. `plain` turns a footer's value into what a row shows
 * (table.ts's `plain`, with a wall-clock time's zone left off), `decompress` unpacks a dictionary.
 */
export function columnSummary(
	metadata: FileMetaData,
	bytes: Uint8Array,
	top: SchemaElement[],
	plain: (column: string, value: unknown) => unknown,
	decompress: (
		input: Uint8Array,
		size: number,
		codec: CompressionCodec
	) => Uint8Array
): ColumnSummary[] {
	return top.map((element) => {
		const s: ColumnSummary = { column: element.name, type: typeName(element) };
		if (element.num_children) return s;
		const chunks = metadata.row_groups.flatMap((g) =>
			g.columns.flatMap((c) =>
				c.meta_data?.path_in_schema.join('.') === element.name
					? [c.meta_data]
					: []
			)
		);
		Object.assign(
			s,
			figures(chunks, (v) => plain(element.name, v))
		);
		for (const key of ['min', 'max'] as const)
			if (key in s) asWrittenWhereRowsAre(s, key);
		const values = valuesOrNone(() =>
			dictionaryValues(bytes, metadata, element.name, decompress)
		);
		if (values) {
			s.distinct = values.size;
			if (values.size <= LISTED_VALUES)
				s.values = [...values].sort((a, b) => a.localeCompare(b));
		}
		return s;
	});
}

/**
 * Reads a column's distinct values, or none where its dictionary is damaged: the summary goes
 * without them, and the file still opens, its rows read by hyparquet, which says if they can't be.
 */
function valuesOrNone(read: () => Set<string> | undefined) {
	try {
		return read();
	} catch {
		return undefined;
	}
}

/**
 * Writes a number column's lowest and highest as text where its rows show its numbers as written: an
 * ID or a year reads `1272` in its rows, and the summary's own `min` and `max` columns would group
 * its digits as an amount's (`1,272`). A decimal wider than a double keeps its digits: as its text,
 * or as its double with the digits remembered, as a row's cell does.
 */
function asWrittenWhereRowsAre(s: ColumnSummary, key: 'min' | 'max') {
	const read = s[key];
	const n = numberOf(read);
	if (
		(typeof n === 'number' || typeof n === 'bigint')
		&& formatValue(s.column, n).kind === 'plain'
	)
		s[key] = read instanceof WideDecimal ? read.text : String(n);
	else {
		s[key] = n;
		keepDigits(s, key, read);
	}
}

/** Sums the empty values and finds the lowest and highest over every row group's statistics. */
function figures(
	chunks: ColumnMetaData[],
	plain: (v: unknown) => unknown
): Pick<ColumnSummary, 'empty' | 'min' | 'max'> {
	const out: Pick<ColumnSummary, 'empty' | 'min' | 'max'> = {};
	const stats = chunks.map((c) => c.statistics);
	if (stats.length && stats.every((s) => s?.null_count !== undefined))
		out.empty = stats.reduce((n, s) => n + Number(s!.null_count), 0);
	const lows = stats.map((s) => plain(s?.min_value));
	const highs = stats.map((s) => plain(s?.max_value));
	if (lows.length && lows.every(comparable))
		out.min = lows.reduce((a, b) => (order(b) < order(a) ? b : a));
	if (highs.length && highs.every(comparable))
		out.max = highs.reduce((a, b) => (order(b) > order(a) ? b : a));
	return out;
}

/**
 * Tells whether a value orders with `<` against another of its kind: a number, a BigInt or text,
 * or a decimal wider than a double, by its double.
 */
const comparable = (v: unknown) =>
	typeof v === 'number'
	|| typeof v === 'bigint'
	|| typeof v === 'string'
	|| v instanceof WideDecimal;

const order = (v: unknown) => numberOf(v) as number | bigint | string;

/** Names a column's type as Parquet's own words: the logical type where there is one, else the stored one. */
export function typeName(e: SchemaElement): string {
	const logical = e.logical_type;
	if (e.num_children) {
		const group = logical?.type ?? e.converted_type;
		return group === 'LIST' || group === 'MAP' ? group : 'STRUCT';
	}
	if (logical?.type === 'DECIMAL' || e.converted_type === 'DECIMAL')
		return `DECIMAL(${e.precision ?? '?'},${e.scale ?? 0})`;
	if (logical?.type === 'INTEGER')
		return `${logical.isSigned ? '' : 'U'}INT${logical.bitWidth}`;
	if (logical) return logical.type;
	if (e.converted_type === 'UTF8') return 'STRING';
	if (e.converted_type) return e.converted_type;
	return e.type ?? 'UNKNOWN';
}
