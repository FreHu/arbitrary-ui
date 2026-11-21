// Reads a value as the page's table shows it: whether it shows as a table at all, and the columns its
// hints add (pulled-up fields, then converted money), as ColumnModel builds them. What reads a
// document the way the page does (the report, the data copy with added fields) starts here.
import { structureViewOf } from '../plugins';
import {
	addConvertedColumns,
	withConversions,
	type Conversion
} from './convert';
import { rowLists } from './diff';
import {
	EACH,
	layered,
	resolveHint,
	type Hint,
	type Hints,
	type Path
} from './hints';
import { maskValue } from './mask';
import { MarkdownDoc } from './markdown';
import { placeBlockHints } from './markdown-hints';
import { normalize } from './normalize';
import {
	addProjectedColumns,
	hintedProjections,
	withProjections
} from './project';
import { normalizeRefs } from './refs';
import { shapeFor, type ColumnKey, type Row, type Shape } from './shape';

/** Limits how deep nesting is searched for tables: none sits this deep. */
export const MAX_TABLE_DEPTH = 500;

/** Gives each place's hint, the page's over `under`'s. */
export type HintAt = (path: Path) => Hint | undefined;

/**
 * Reads `value` as the viewer does (masks applied, wrappers unwrapped), and gives the hint at each
 * place. `under` is a schema's hints and a YAML file's comments, which `hints` override.
 */
export function readAsShown(
	value: unknown,
	hints: Hints,
	under?: Hints
): { doc: unknown; hintAt: HintAt } {
	// A markdown file's blocks named in the hints (`$.blocks.sales`) are read at their places.
	if (value instanceof MarkdownDoc) hints = placeBlockHints(hints, value);
	return {
		doc: normalizeRefs(normalize(maskValue(value, hints))).value,
		hintAt: (path) =>
			path.length === 0
				? layered(under?.['$'], hints['$'])
				: layered(resolveHint(under, path), resolveHint(hints, path))
	};
}

export interface ShownTable {
	shape: Extract<Shape, { kind: 'table' }>;
	hint: Hint | undefined;
	/** Lists the data's columns with the pulled-up fields among them, before any conversion. */
	ordered: ColumnKey[];
	/** Holds the columns hinted to convert, by column. */
	conversions: Map<string, Conversion>;
	/** Holds every row with the fields pulled up and converted. */
	rows: Row[];
	/** Holds each converted column, by the column it converts. */
	converted: Map<string, ColumnKey>;
	/** Lists every column, in the table's order. */
	columns: ColumnKey[];
}

/**
 * Finds the table `value` shows as at `path`, or undefined when it shows some other way: a plugin's
 * view in its place, a comparison, not a table at all, or a pivot.
 */
export function shownTable(
	value: unknown,
	key: string | undefined,
	parent: unknown,
	path: Path,
	hintAt: HintAt
): ShownTable | undefined {
	const hint = hintAt(path);
	const plugged = structureViewOf(value, {
		key,
		parent,
		hint
	});
	if (plugged && plugged.view.placement !== 'above') return undefined;
	if (hint?.view === 'diff' && rowLists(value)) return undefined;
	const shape = shapeFor(value, key, hint?.view);
	if (shape.kind !== 'table' || shape.pivot) return undefined;

	const projections = hintedProjections(hint, shape.columns);
	const projected = addProjectedColumns(shape.rows, projections);
	const ordered = withProjections(shape.columns, projections);
	const conversions = new Map<string, Conversion>();
	for (const c of ordered) {
		const convert = hintAt([...path, EACH, c])?.convert;
		if (convert) conversions.set(c, convert);
	}
	const converted = addConvertedColumns(projected.rows, conversions);
	return {
		shape,
		hint,
		ordered,
		conversions,
		rows: converted.rows,
		converted: converted.columns,
		columns: withConversions(ordered, converted.columns)
	};
}
