// Tells whether what a CSV reads as holds every piece of its text. What the reader leaves out (a row taken for the
// header of a table without rows, a line of labels) shows nowhere, so no mask covers it and no comparison of two
// readings tells of it: a masked copy that keeps the text as written would hand it out.
import { columnLetter } from '../column-letters';
import { isPlainObject } from '../guards';
import { MISSING_WORDS } from '../missing-words';
import { blocksOf, readsAsOne } from './csv-blocks';
import { bracketedOf, recordNames } from './csv-bracketed';
import { gridOf, readsAsGrid } from './csv-grid';
import { fieldNames, PARTS, sectionsOf } from './csv-sections';
import { delimitedLayout, fieldName, tableText, type LaidRow } from './csv';

interface Range {
	start: number;
	end: number;
}

/** Holds what of a text is accounted for so far. */
interface Placed {
	ranges: Range[];
	delimiters: Set<string>;
	/** Says more than a title or a comment stands above: a header further on may be a row that stands apart. */
	below: boolean;
}

const MISSING: ReadonlySet<string> = new Set(MISSING_WORDS);
const BOM = '\uFEFF';

/**
 * Tells whether each piece of `text`, a CSV that reads as `value`, has its place: a cell in the value, a heading, or
 * a title, a note, a detail or a comment, which go as written.
 */
export function everyPiecePlaced(
	text: string,
	value: unknown,
	header?: boolean
): boolean {
	const placed: Placed = {
		ranges: [],
		delimiters: new Set(['"', BOM]),
		below: false
	};
	if (readsAsGrid(text)) placeGrid(text, value, placed);
	else placeTable(text, 0, value, header, placed);
	return !leftOver(text, placed);
}

/** Tells whether `text` holds more than delimiters, quotes and spaces between the pieces placed. */
function leftOver(text: string, { ranges, delimiters }: Placed): boolean {
	ranges.sort((a, b) => a.start - b.start);
	const holds = (from: number, to: number) => {
		for (let i = from; i < to; i++)
			if (!delimiters.has(text[i]) && text[i].trim()) return true;
		return false;
	};
	let at = 0;
	for (const { start, end } of ranges) {
		if (start > at && holds(at, start)) return true;
		at = Math.max(at, end);
	}
	return holds(at, text.length);
}

function placeGrid(text: string, value: unknown, placed: Placed) {
	const { rows, delimiter } = gridOf(text);
	placed.delimiters.add(delimiter);
	rows.forEach((row, i) =>
		row.fields.forEach((f, c) => {
			if (hasOwn(at(value, i), columnLetter(c))) placed.ranges.push(f);
		})
	);
}

/** Places the pieces of a table's text, or of the tables in it, `by` characters into the file, that reads as `value`. */
function placeTable(
	text: string,
	by: number,
	value: unknown,
	header: boolean | undefined,
	placed: Placed
) {
	const place = (r: Range | undefined) =>
		r && placed.ranges.push({ start: r.start + by, end: r.end + by });
	const sections = sectionsOf(text);
	if (sections) return placeSections(sections, value, place, placed);
	const bracketed = bracketedOf(text);
	if (bracketed) {
		for (const s of bracketed) {
			placed.delimiters.add(s.delimiter);
			place(s.head);
			const own = at(value, s.key);
			if (s.kind === 'table') {
				placeTable(
					text.slice(s.start, s.end),
					by + s.start,
					own,
					header,
					placed
				);
				continue;
			}
			if (s.lines.length) placed.below = true;
			const names = s.kind === 'record' ? recordNames(s) : undefined;
			s.lines.forEach(({ row: { fields } }, i) => {
				if (names) place(fields[0]);
				if (hasOwn(own, names?.[i] ?? i)) place(fields[names ? 1 : 0]);
			});
		}
		return;
	}
	const blocks = blocksOf(text);
	if (blocks) {
		blocks[0].lead?.forEach(place);
		if (blocks[0].lead) placed.below = true;
		for (const b of blocks) {
			place(b.titleRange);
			const own = readsAsOne(blocks) ? value : at(at(value, 'tables'), b.key);
			placeTable(text.slice(b.start, b.end), by + b.start, own, header, placed);
		}
		return;
	}
	const { skipped } = tableText(text);
	place({ start: 0, end: skipped });
	const layout = delimitedLayout(text, {}, header);
	const { rows, names, table, details, delimiter } = layout;
	placed.delimiters.add(delimiter);
	for (const d of details ?? []) if (hasOwn(value, d.name)) place(d);
	if (details && table !== undefined) {
		// The `[Results]` line right above the header names the rows' field.
		const above = text.slice(0, layout.header?.start).trimEnd();
		if (above.endsWith(`[${table}]`))
			place({ start: above.length - table.length - 2, end: above.length });
	}
	layout.notes?.forEach(place);
	const placeRow = (row: LaidRow, own: unknown) =>
		row.fields.forEach((f, i) => {
			if (
				hasOwn(own, fieldName(names, i))
				|| MISSING.has(text.slice(f.start, f.end).trim())
			)
				place(f);
		});
	// A table under a title, or one of several, keeps its rows under `rows`.
	const items =
		table === undefined ? (at(value, 'rows') ?? value) : at(value, table);
	rows.forEach((row, i) => placeRow(row, at(items, i)));
	layout.totals?.forEach((row, i) =>
		placeRow(row, at(at(value, layout.totalsKey!), i))
	);
	if (layout.summary) placeRow(layout.summary, at(value, layout.summaryKey!));
	if (details) placed.below = true;
	// Below others, or without rows of its own, the header may be a row: each name must head a value.
	const filled = placed.below || !rows.length ? keysIn(items) : undefined;
	placed.below = true;
	if (!layout.header) return;
	layout.header.fields.forEach((f, i) => {
		if (!filled || filled.has(names[i])) place(f);
	});
	if (!filled || names.every((n) => filled.has(n)))
		layout.repeated?.forEach(place);
}

/** Places the pieces of a statement keyed by section: each line says itself whether it is a header. */
function placeSections(
	{ delimiter, tables }: NonNullable<ReturnType<typeof sectionsOf>>,
	value: unknown,
	place: (r: Range | undefined) => void,
	placed: Placed
) {
	placed.delimiters.add(delimiter);
	for (const t of tables) {
		place(t.header);
		const own = at(at(value, 'tables'), t.key);
		const names = fieldNames(t);
		for (const part of PARTS)
			t.laid[part].forEach((row, i) => {
				const [first] = row.fields;
				place({ start: row.start, end: first?.start ?? row.end });
				if (names) {
					place(first);
					if (hasOwn(own, names[i])) place(row.fields[1]);
					return;
				}
				const item = at(at(own, part), i);
				row.fields.forEach((f, c) => {
					if (hasOwn(item, fieldName(t.names, c))) place(f);
				});
			});
	}
}

/** Gives the value at `key` of an object or a list; undefined for anything else. */
const at = (value: unknown, key: string | number): unknown =>
	hasOwn(value, key)
		? (value as Record<string | number, unknown>)[key]
		: undefined;

/** Tells whether an object or a list holds a value at `key`. */
const hasOwn = (value: unknown, key: string | number): boolean =>
	(Array.isArray(value) || isPlainObject(value))
	&& Object.hasOwn(value, key)
	&& (value as Record<string | number, unknown>)[key] !== undefined;

/** Lists the names some item of `items` has a value under. */
function keysIn(items: unknown): Set<string> {
	const keys = new Set<string>();
	for (const item of Array.isArray(items) ? (items as unknown[]) : [])
		for (const [k, v] of Object.entries(isPlainObject(item) ? item : {}))
			if (v !== undefined) keys.add(k);
	return keys;
}
