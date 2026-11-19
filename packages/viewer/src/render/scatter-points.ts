// Turns a table's rows into a scatter's dots: what TableView hands ScatterChart.
import { MAX_SERIES } from '@arbitrary-ui/core/infer/bars';
import { finiteNumber } from '@arbitrary-ui/core/infer/guards';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';

/** Counts the palette slots before they run out: past them, the rarer values share the neutral "Other". */
export const SCATTER_SERIES = MAX_SERIES - 1;

export interface ScatterPoint {
	x: number;
	y: number;
	/** Holds the colour slot: an index into `series`; 0 without a colour column. */
	series: number;
	/** Names what the row is, for the tooltip. */
	label: string;
}

/**
 * Makes one dot per row with a number in both columns. With `colourOf`, dots are coloured by its text:
 * the commonest values get a slot each, the rest share the last one, named `other`.
 */
export function scatterPoints(
	rows: Row[],
	x: ColumnKey,
	y: ColumnKey,
	opts: {
		labelOf: (r: Row) => string;
		colourOf?: (r: Row) => string;
		other: string;
	}
): { points: ScatterPoint[]; series: string[] } {
	const { colourOf } = opts;
	const counts = new Map<string, number>();
	if (colourOf)
		for (const r of rows) {
			const k = colourOf(r);
			counts.set(k, (counts.get(k) ?? 0) + 1);
		}
	const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([k]) => k);
	const series =
		ranked.length > SCATTER_SERIES
			? [...ranked.slice(0, SCATTER_SERIES - 1), opts.other]
			: ranked;
	const slot = new Map(
		ranked.map((k, i) => [k, Math.min(i, series.length - 1)])
	);
	const points = rows.flatMap((r) => {
		const px = finiteNumber(r.cells[x]);
		const py = finiteNumber(r.cells[y]);
		if (px === undefined || py === undefined) return [];
		return [
			{
				x: px,
				y: py,
				series: colourOf ? (slot.get(colourOf(r)) ?? 0) : 0,
				label: opts.labelOf(r)
			}
		];
	});
	return { points, series: colourOf ? series : [] };
}
