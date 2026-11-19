// Holds fixtures and helpers shared by the infer specs.
import { asLabel } from './keys';
import { columnKey, type Shape } from './shape';
import { rawText } from './table';
import type { FormatOptions } from './values';

/** Pins formatting to one locale and zone, so expected text doesn't depend on the machine. */
export const EN_UTC: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

export const at = (iso: string) => new Date(iso);

export const cols = (...keys: string[]) => keys.map(columnKey);
export const labels = (...texts: string[]) => texts.map(asLabel);
export const raws = (...values: unknown[]) => values.map(rawText);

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
