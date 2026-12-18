// Recognizes a grid of numbers whose axes are its siblings: { steps: [0, 50, …], rates: [-1, …], counts: [[…], …] }.
import { isFiniteNumber, isPlainObject } from '../guards';
import { recordOf } from '../record';
import { columnKey, type ColumnKey, type Row } from '../shape';

export interface Axis {
	key: string;
	values: (number | string)[];
}

export interface GridAxes {
	/** Holds one value per row of the grid. */
	rows: Axis;
	/** Holds one value per column. */
	columns: Axis;
}

const isNumberGrid = (v: unknown): v is number[][] =>
	Array.isArray(v)
	&& v.length >= 2
	&& Array.isArray(v[0])
	&& v[0].length >= 2
	&& v.every(
		(r) =>
			Array.isArray(r) && r.length === v[0].length && r.every(isFiniteNumber)
	);

/** Tells whether the array is strictly rising or falling: a scale, not a coincidence of length. */
const isMonotonic = (v: unknown): v is number[] => {
	if (!Array.isArray(v) || v.length < 2) return false;
	if (!v.every(isFiniteNumber)) return false;
	const up = v[1] > v[0];
	return v.every((n, i) => i === 0 || (up ? n > v[i - 1] : n < v[i - 1]));
};

/** Tells whether the array is unique, non-empty short labels in order. */
const isLabels = (v: unknown): v is string[] =>
	Array.isArray(v)
	&& v.length >= 2
	&& v.every((s) => typeof s === 'string' && s.length > 0 && s.length <= 40)
	&& new Set(v).size === v.length;

const isAxis = (v: unknown): v is (number | string)[] =>
	isMonotonic(v) || isLabels(v);

/**
 * Finds the sibling arrays that label a number grid's rows and columns: each a scale whose length is the
 * grid's height or width, and the only one of that length. Square grids are left alone, since a
 * pair of same-length scales could go either way.
 */
export function gridAxes(
	value: unknown,
	key: string | undefined,
	parent: unknown
): GridAxes | undefined {
	if (key === undefined || !isPlainObject(parent) || !isNumberGrid(value))
		return undefined;
	const height = value.length;
	const width = value[0].length;
	if (height === width) return undefined;
	const rows = siblingScale(parent, key, height);
	const columns = siblingScale(parent, key, width);
	return rows && columns ? { rows, columns } : undefined;
}

/** Finds the only sibling of `key` that is a scale or label list `length` long. */
function siblingScale(
	parent: Record<string, unknown>,
	key: string,
	length: number
): Axis | undefined {
	const found = Object.entries(parent).filter(
		([k, v]) => k !== key && isAxis(v) && v.length === length
	) as [string, (number | string)[]][];
	return found.length === 1
		? { key: found[0][0], values: found[0][1] }
		: undefined;
}

/**
 * Turns the grid into a table read against its axes: the row axis as the first column, each column
 * headed by its axis value. `format` writes an axis value as a heading.
 */
export function axisTable(
	grid: number[][],
	axes: GridAxes,
	format: (n: number) => string
): { columns: ColumnKey[]; rows: Row[]; labels: Record<string, string> } {
	const lead = columnKey(axes.rows.key);
	const cols = axes.columns.values.map((_, j) => columnKey(String(j)));
	const columns = [lead, ...cols];
	return {
		columns,
		rows: grid.map((r, i) => ({
			key: i,
			cells: recordOf(columns, (j) => (j ? r[j - 1] : axes.rows.values[i]))
		})),
		labels: Object.fromEntries(
			cols.map((c, j) => {
				const v = axes.columns.values[j];
				return [c, typeof v === 'string' ? v : format(v)];
			})
		)
	};
}
