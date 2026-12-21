// Reads files from the writers people's Parquet files come from (writers/write.py): DuckDB, Polars,
// delta-rs, pyarrow as Spark writes, data page v2 and every encoding. Each must read as pyarrow reads
// it (its `.expected.json`), cell by cell.
import { describe, expect, it } from 'vitest';
import { readParquet } from './table';

const files = import.meta.glob<string>('./writers/*.parquet', {
	query: '?inline',
	import: 'default',
	eager: true
});
const expected = import.meta.glob<Record<string, unknown>[]>(
	'./writers/*.expected.json',
	{ import: 'default', eager: true }
);

const bytes = async (url: string) =>
	new Uint8Array(await (await fetch(url)).arrayBuffer());

/**
 * Writes a value as expected.json does: an integer past 2^53 as its digits and `n`, a number
 * rounded to 12 significant digits (a float32 widened, a decimal through a double).
 */
function comparable(v: unknown): unknown {
	if (typeof v === 'bigint') return `${v}n`;
	if (typeof v === 'number') return Number(v.toPrecision(12));
	if (Array.isArray(v)) return v.map(comparable);
	if (v !== null && typeof v === 'object')
		return Object.fromEntries(
			Object.entries(v)
				.filter(([, x]) => x !== null && x !== undefined)
				.map(([k, x]) => [k, comparable(x)] as const)
				// By name: a VARIANT object's fields come in its writer's order, which says nothing.
				.sort(([a], [b]) => a.localeCompare(b))
		);
	return v;
}

/** Lists the cells where `ours` and `theirs` differ: row, column, both values. */
function differences(
	ours: Record<string, unknown>[],
	theirs: Record<string, unknown>[]
) {
	const out: string[] = [];
	theirs.forEach((row, i) => {
		const keys = new Set([...Object.keys(row), ...Object.keys(ours[i] ?? {})]);
		for (const k of keys) {
			const a = JSON.stringify(comparable(ours[i]?.[k]));
			const b = JSON.stringify(comparable(row[k]));
			if (a !== b) out.push(`row ${i} ${k}: ours ${a} / pyarrow ${b}`);
		}
	});
	return out;
}

describe('files from other writers', () => {
	it.each(Object.keys(files).map((f) => f.replace('./writers/', '')))(
		'%s reads as pyarrow reads it',
		async (name) => {
			const { records } = await readParquet(
				await bytes(files[`./writers/${name}`])
			);
			const theirs = expected[`./writers/${name}.expected.json`];
			expect(records).toHaveLength(theirs.length);
			expect(differences(records, theirs)).toEqual([]);
		}
	);
});

describe('the column summary from other writers', () => {
	const summary = async (name: string, column: string) =>
		(await readParquet(await bytes(files[`./writers/${name}`]))).summary.find(
			(s) => s.column === column
		);

	it('gives a FLOAT column its lowest and highest from the footer', async () => {
		expect(await summary('polars.parquet', 'f32')).toMatchObject({
			type: 'FLOAT',
			// Plain JSON has no infinity: written as text, as the rows write it.
			min: '-Infinity',
			max: 1.5
		});
		expect(await summary('duckdb.parquet', 'f64')).toMatchObject({
			min: -0,
			max: 'Infinity'
		});
	});

	// DuckDB leaves a float column's min and max out of the footer when the chunk holds a NaN, as
	// this one does: there is nothing to show, not a value lost.
	it('shows none where the writer left them out', async () => {
		const f32 = await summary('duckdb.parquet', 'f32');
		expect(f32).toMatchObject({ type: 'FLOAT', empty: 1 });
		expect(f32).not.toHaveProperty('min');
		expect(f32).not.toHaveProperty('max');
	});
});
