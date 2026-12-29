// Finds the columns a table's options name that the table doesn't have. The option then does nothing, or
// falls back to something else (a chart counts), so every place that shows or reports a table says them from here.
import {
	matches,
	parsePattern,
	type AuiFile,
	type FieldOptions,
	type Path
} from './aui';
import { setOwn } from './record';
import { measureParts } from './aui-options';
import { addedKeys, addedColumnSource, listPathOf } from './added-columns';
import { unknownNames, type UnknownName } from './closest-name';
import { itemsIn, unknownAt } from './formula/fields-read';
import { EACH } from './guards';
import type { MarkdownDoc } from './markdown';
import { placeBlockOptions } from './markdown/markdown-options';
import { REST, type ColumnKey, type Row } from './shape';
import { GROUP_COUNT } from './table';

/** Holds a column an option names that isn't there: `sort`, `scatter.x`. */
export interface UnknownColumn extends UnknownName {
	option: string;
}

/** Stands for a count in the `measure` option, as `report` writes it. */
const COUNT = 'count';

/** Tells whether a `measure` option asks for a count: none given, or the word where no column has that name. */
export const measuresCount = (
	measure: string | undefined,
	has: (column: string) => boolean
) =>
	measure === undefined
	|| measure === GROUP_COUNT
	|| (measure === COUNT && !has(COUNT));

/** Lists the options that name a column of their table, each with the name. */
function columnsNamed(o: FieldOptions): [option: string, name: string][] {
	const { scatter } = o;
	const named: [string, string | undefined][] = [
		['groupBy', o.groupBy],
		['measure', o.measure && measureParts(o.measure).column],
		['split', o.split],
		...(o.sort ?? []).map(({ by }): [string, string] => ['sort', by]),
		['tree', o.tree],
		['weekHours', o.weekHours],
		['scatter.x', scatter?.x],
		['scatter.y', scatter?.y],
		['scatter.color', scatter?.color],
		['from', o.from],
		['to', o.to],
		['title', o.title],
		['badge', o.badge],
		...(o.columns ?? [])
			.filter((c) => c !== REST)
			.map((c): [string, string] => ['columns', c])
	];
	return named.filter((n): n is [string, string] => n[1] !== undefined);
}

/** Tells whether options name a column of their table. */
export const namesColumns = (o: FieldOptions | undefined) =>
	!!o && columnsNamed(o).length > 0;

/** Lists the columns the options name, once each. */
export const namedColumns = (o: FieldOptions) => [
	...new Set(columnsNamed(o).map(([, name]) => name))
];

/** Holds what the names in a table's options are looked for in. */
export interface NamedTable {
	/** Holds its items as the file has them, looked through only for a column read from inside another. */
	rows: readonly Row[];
	/** Lists the columns the file has. */
	own: readonly ColumnKey[];
	/** Lists every column, those the options add and hidden ones too. */
	columns: readonly ColumnKey[];
}

/** Gives the keys that lead to a column read from inside another, `customer.name`; undefined for any other column. */
function pathInside(
	name: string,
	{ rows, own }: NamedTable
): string[] | undefined {
	const list = listPathOf(name);
	if (list) return [...list.list, EACH, ...list.field];
	const source = addedColumnSource(name, own);
	return source === undefined
		? undefined
		: [source, ...addedKeys(rows, source, name)];
}

/**
 * Lists the columns a table's options name that nothing in it has, each with the closest one. A table with no
 * items says nothing.
 */
export function unknownColumns(
	options: FieldOptions | undefined,
	table: NamedTable
): UnknownColumn[] {
	const { rows } = table;
	if (!options || !rows.length) return [];
	const own = new Set<string>(table.own);
	const known = new Set<string>([...own, ...table.columns]);
	const has = (c: string) => known.has(c);
	return columnsNamed(options).flatMap(([option, name]) => {
		if (option === 'measure' && measuresCount(name, has)) return [];
		if (!has(name))
			return unknownNames([name], known).map((u) => ({ option, ...u }));
		const path = own.has(name) ? undefined : pathInside(name, table);
		return path
			? unknownAt(itemsIn(rows), path).map((u) => ({ option, ...u }))
			: [];
	});
}

/** Tells whether the table at `path` is in an item of a list, so its options are for the other items' too. */
export const oneOfSeveral = (path: Path) =>
	// A markdown file's block is one, whatever its number.
	path.some(
		(k, i) => typeof k === 'number' && !(i === 1 && path[0] === 'blocks')
	);

/** Holds the options a document's own aui file sets, by key. A folder's may be meant for its other files. */
export type OwnKeys = Readonly<Record<string, readonly string[]>>;

/** Lists the options aui files set, by key. */
export function keysSet(files: readonly AuiFile[]): OwnKeys {
	const out: Record<string, string[]> = {};
	for (const file of files)
		for (const [key, options] of Object.entries(file))
			setOwn(out, key, [...(out[key] ?? []), ...Object.keys(options)]);
	return out;
}

/** Turns the keys that name a markdown file's block into those at its place, as placeBlockOptions does for options. */
export const keysPlaced = (own: OwnKeys, doc: MarkdownDoc): OwnKeys =>
	Object.fromEntries(
		Object.entries(own).flatMap(([key, options]) =>
			Object.keys(placeBlockOptions({ [key]: {} }, doc)).map((k) => [
				k,
				options
			])
		)
	);

/**
 * Gives the options `own` sets for the one table at `path`. A key for several tables (`$.shops[].orders`) is
 * left out: a column one of them lacks another may have.
 */
export function setHere(own: OwnKeys, path: Path): Set<string> {
	const last = path.at(-1);
	return new Set(
		Object.entries(own).flatMap(([key, options]) => {
			if (key === '$') return path.length ? [] : options;
			const segments = parsePattern(key);
			const here = segments
				? !segments.includes('*') && matches(segments, path)
				: !oneOfSeveral(path) && key.trim() === last;
			return here ? options : [];
		})
	);
}
