// Holds fixtures and helpers shared by the infer specs.
import { asLabel } from './keys';
import { columnKey, type Shape } from './shape';
import { valueText } from './table';
import type { FormatOptions } from './values';

/** Pins formatting to one locale and zone, so expected text doesn't depend on the machine. */
export const EN_UTC: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

export const at = (iso: string) => new Date(iso);

/** Writes YAML whose aliases expand to 9^9 entries, as the "billion laughs" attack does. */
export const aliasBomb = [
	'a: &a ["lol","lol","lol","lol","lol","lol","lol","lol","lol"]',
	...Array.from({ length: 8 }, (_, i) => {
		const [name, prev] = [
			String.fromCharCode(98 + i),
			String.fromCharCode(97 + i)
		];
		return `${name}: &${name} [${Array(9).fill(`*${prev}`).join(',')}]`;
	})
].join('\n');

export const cols = (...keys: string[]) => keys.map(columnKey);
export const labels = (...texts: string[]) => texts.map(asLabel);
export const raws = (...values: unknown[]) => values.map(valueText);

/** Builds table rows keyed by position. */
export const rowsOf = <C extends Record<string, unknown>>(cells: C[]) =>
	cells.map((c, key) => ({ key, cells: c }));

export const keysOf = (rows: { key: number | string }[]) =>
	rows.map((r) => r.key);

/** Returns the shape as a table, failing the test when it is something else. */
export function asTable(s: Shape): Extract<Shape, { kind: 'table' }> {
	if (s.kind !== 'table') throw new Error(`expected a table, got ${s.kind}`);
	return s;
}

/** Makes numbers from 0 to 1 that repeat from run to run (mulberry32). */
export function random(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
