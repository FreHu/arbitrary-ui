// Names the fields a comparison speaks of in its menus and notes, as its table heads them. The view and the
// exported page both ask here.
import { EACH, optionsAt, type Path } from '@arbitrary-ui/core/infer/aui';
import type { TableDiff } from '@arbitrary-ui/core/infer/diff';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import type { Label } from '@arbitrary-ui/core/infer/keys';
import type { ColumnKey, Row, RowKey } from '@arbitrary-ui/core/infer/shape';
import { fieldLabel, fieldLabels, type LabelSettings } from '../field-label';
import { placeInPivot } from './cells';
import { lineAt } from './comparison';

/** Names a field of the compared values by its name alone, as a rule does: wherever it is. */
export type NameLabel = (field: string) => Label;

/** Makes the lookup of the headings of a diff's fields: those of its table, at `path`. */
export function diffLabelOf(
	s: LabelSettings,
	path: Path,
	diff: TableDiff
): NameLabel {
	const labels = fieldLabels(
		s,
		diff.columns.map((c) => c.name)
	);
	return (field) => labels([...path, EACH, field]);
}

/**
 * Makes the lookup of what a rule on a field's name is called in a diff: as its column, or as no path names it where a
 * field inside the values has the name too (`nested`), which the rule covers as well.
 */
export function diffRuleLabelOf(
	s: LabelSettings,
	path: Path,
	diff: TableDiff,
	nested: ReadonlySet<string>
): NameLabel {
	const column = diffLabelOf(s, path, diff);
	const anywhere = fieldLabels(s, [
		...diff.columns.map((c) => c.name),
		...nested
	]);
	return (field) =>
		nested.has(field) ? anywhere([...path, field]) : column(field);
}

/** Holds a pivot's lines and where they are, as pivotShape gives them. */
interface PivotLines {
	columns: readonly ColumnKey[];
	rows: readonly Row[];
	segments?: Map<string, string[]>;
	placed?: Map<string, Path>;
	places?: Parameters<typeof placeInPivot>[0];
}

/** Makes the lookups of the headings of a pivot's fields. `value` holds its sides, `path` is where it is. */
export function pivotLabels(
	s: LabelSettings,
	path: Path,
	value: unknown,
	shape: PivotLines
) {
	const placeOf = placeInPivot(shape.places, []);
	/** Lists where the line is in each side that has it. */
	const placesOf = (line: RowKey) =>
		shape.columns.flatMap((c) => {
			const at = placeOf(line, c);
			return at ? [at] : [];
		});
	/** Names the field at `places`, one a side: as the first side that an option names it in, for the sides may hold it apart. */
	function named(places: readonly Path[]): Label {
		const at =
			places.find((p) => optionsAt(s, [...path, ...p])?.label !== undefined)
			?? places[0];
		return fieldLabel(s, [...path, ...at], valueAt(value, at.slice(0, -1)));
	}
	let lines: Map<string, RowKey[]> | undefined;
	/** Holds the lines each field name is at. */
	const linesOf = (field: string) => {
		lines ??= Map.groupBy(
			shape.rows.map((r) => r.key),
			(key) => String(lineAt(shape, key).path.at(-1))
		);
		return lines.get(field) ?? [];
	};
	return {
		/** Names the field a line is of; that of the list or object `up` steps above it. */
		lineLabel: (line: RowKey, up = 0): Label =>
			named(placesOf(line).map((p) => p.slice(0, p.length - up))),
		/** Names the field `field` of the list item or object `up` steps above a line. */
		besideLabel: (line: RowKey, up: number, field: string): Label =>
			named(placesOf(line).map((p) => [...p.slice(0, p.length - up), field])),
		/** Names a field by its name alone: by its lines' heading where they share one, else as no path names it. */
		nameLabel(field: string): Label {
			let shared: Label | undefined;
			for (const line of linesOf(field)) {
				const label = named(placesOf(line));
				if (shared !== undefined && label !== shared)
					return fieldLabel(s, [...path, field], undefined);
				shared = label;
			}
			return shared ?? fieldLabel(s, [...path, field], undefined);
		}
	};
}
