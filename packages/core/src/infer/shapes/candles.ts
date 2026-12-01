import { numberOfText } from '../guards';
import { keyWords } from '../keys';
import type { Row } from '../shape';

/** Holds one bar: prices as numbers, its time and volume as written in the row. */
export interface Candle {
	open: number;
	high: number;
	low: number;
	close: number;
	time?: unknown;
	volume?: number;
}

/** Names the columns a candle table uses: the four prices, and the time and volume when present. */
export interface CandleColumns {
	open: string;
	high: string;
	low: string;
	close: string;
	time?: string;
	volume?: string;
}

export interface Candles {
	columns: CandleColumns;
	candles: Candle[];
}

const TIME_WORDS = new Set(['time', 'timestamp', 'date', 'ts']);

/** Reads a number, or a numeric string, as a venue sends prices; anything else is no bar. */
function numberOf(value: unknown): number | undefined {
	if (typeof value === 'number')
		return Number.isFinite(value) ? value : undefined;
	if (typeof value !== 'string') return undefined;
	const n = numberOfText(value);
	return n === undefined ? undefined : Number(n);
}

/** Finds the column whose key names `word`, preferring the plainest: `open` over `openPrice`, not `openTime`. */
function priceColumn(columns: string[], word: string): string | undefined {
	const found = columns.filter((c) => {
		const words = keyWords(c);
		return words.includes(word) && !words.some((w) => TIME_WORDS.has(w));
	});
	return found.sort((a, b) => keyWords(a).length - keyWords(b).length)[0];
}

/** Finds the column that carries a moment, for the axis: `time`, `timestamp`, `openTime`. */
function timeColumn(columns: string[]): string | undefined {
	const found = columns.filter((c) =>
		keyWords(c).some((w) => TIME_WORDS.has(w))
	);
	const plain = found.filter((c) => keyWords(c).length === 1);
	return plain[0] ?? found[0];
}

/** Finds the base volume column, not quote volume: the bars are quantities of the asset. */
function volumeColumn(columns: string[]): string | undefined {
	return columns.find((c) => {
		const words = keyWords(c);
		return words.includes('volume') && !words.includes('quote');
	});
}

/**
 * Reads a table of OHLC bars, when every price column is there and its rows are numbers. Positional
 * candle arrays are venue-specific and are left to an option. Two bars are the minimum for a chart.
 */
export function candlesOf(rows: Row[], columns: string[]): Candles | undefined {
	const open = priceColumn(columns, 'open');
	const high = priceColumn(columns, 'high');
	const low = priceColumn(columns, 'low');
	const close = priceColumn(columns, 'close');
	if (!open || !high || !low || !close) return undefined;
	const time = timeColumn(columns);
	const volume = volumeColumn(columns);
	const candles: Candle[] = [];
	for (const row of rows) {
		const o = numberOf(row.cells[open]);
		const h = numberOf(row.cells[high]);
		const l = numberOf(row.cells[low]);
		const c = numberOf(row.cells[close]);
		if (
			o === undefined
			|| h === undefined
			|| l === undefined
			|| c === undefined
		)
			continue;
		candles.push({
			open: o,
			high: h,
			low: l,
			close: c,
			time: time ? row.cells[time] : undefined,
			volume: volume ? numberOf(row.cells[volume]) : undefined
		});
	}
	if (candles.length < 2) return undefined;
	return {
		columns: {
			open,
			high,
			low,
			close,
			time,
			volume
		},
		candles
	};
}
