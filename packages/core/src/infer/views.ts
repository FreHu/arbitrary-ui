// Lists the ways a value can be shown, the one a preview picks first, so any view can ask what a value
// could be drawn as without drawing it.
import {
	pluginViewsOf,
	type PluginView,
	type PluginViewContext
} from '../plugins';
import { gridAxes, type GridAxes } from './shapes/axes';
import { rowLists, textPair } from './diff';
import { graphOf, type Graph } from './shapes/graph';
import { isBranch } from './find';
import { isPlainObject } from './guards';
import type { FieldOptions, Path } from './aui';
import { columnKey, shapeFor, type ViewShape } from './shape';
import { headerColumns } from './header-columns';
import { splitTable, type Unnested } from './unnest';

/** Limits a heatmap: past this many cells it costs more to draw than it shows. */
export const HEATMAP_MAX_CELLS = 20_000;

/**
 * Says how the data itself shows with a view drawn from it: below it, folded under a toggle, or not
 * at all.
 */
export type DataBeside = 'below' | 'folded' | 'none';

/** Describes one way to show a value. Every list ends with its shape, which always applies. */
export type ValueView =
	| { kind: 'plugin'; view: PluginView; model: unknown; data: DataBeside }
	| { kind: 'graph'; graph: Graph; data: 'folded' }
	| {
			kind: 'diff';
			lists: NonNullable<ReturnType<typeof rowLists>>;
			data: 'none';
	  }
	| {
			kind: 'textDiff';
			/** Holds the first text compared, by its key: its file's. */
			before: [string, string];
			after: [string, string];
			/** Names the texts' language, to color them: `md`. */
			language?: string;
			data: 'none';
	  }
	| { kind: 'heatmap'; axes: GridAxes; data: 'below' }
	| {
			kind: 'shape';
			shape: ViewShape;
			/** Holds the grid's labeled axes, which its table pins as a first column. */
			axes?: GridAxes;
			/** Holds the rows an `unnest` option split the table into, with where each came from. */
			split?: Unnested;
	  };

export type ShapeView = Extract<ValueView, { kind: 'shape' }>;

/** Says where a value sits, beside what a plugin is told: what an `unnest` option's rows are named by. */
export interface ViewContext extends PluginViewContext {
	/** Holds where the value sits in the document. */
	at?: Path;
	/** Gives the field a `title` option names for a list's items, by the list's pattern. */
	titleAt?: (list: Path) => string | undefined;
}

/**
 * Lists every way to show the value, most specific first: the plugins' views that recognize it, a
 * network, a comparison the options ask for, a heatmap of a labeled grid, and last its shape. A
 * `view` option narrows the list to what it asks for; `"view": "code"` leaves out the plugins. An
 * `unnest` option asks for the table of its lists' objects alone.
 */
export function viewsOf(value: unknown, c: ViewContext): ValueView[] {
	const { key, parent, fieldOptions } = c;
	if (fieldOptions?.unnest && fieldOptions.view !== 'code' && isBranch(value)) {
		const split = splitTable(value, fieldOptions.unnest, c.at ?? [], c.titleAt);
		const shape = shapeFor(split.rows, key, fieldOptions.view);
		return [
			{
				kind: 'shape',
				shape:
					shape.kind === 'table'
						? { ...shape, labels: { ...shape.labels, ...split.labels } }
						: shape,
				split
			}
		];
	}
	const asked = fieldOptions?.view;
	const asIs = !asked || asked === 'auto';
	const out: ValueView[] = [];
	if (asked !== 'code')
		for (const { view, model } of pluginViewsOf(value, c))
			out.push({
				kind: 'plugin',
				view,
				model,
				data: view.placement === 'above' ? 'below' : 'none'
			});
	const graph = asIs ? graphOf(value) : undefined;
	if (graph) out.push({ kind: 'graph', graph, data: 'folded' });
	const lists = asked === 'diff' ? rowLists(value) : undefined;
	if (lists) out.push({ kind: 'diff', lists, data: 'none' });
	const texts = asked === 'diff' && !lists ? textPair(value) : undefined;
	if (texts)
		out.push({
			kind: 'textDiff',
			...texts,
			language: fieldOptions?.language,
			data: 'none'
		});
	const axes = asIs ? gridAxes(value, key, parent) : undefined;
	if (
		axes
		&& axes.rows.values.length * axes.columns.values.length <= HEATMAP_MAX_CELLS
	)
		out.push({ kind: 'heatmap', axes, data: 'below' });
	out.push({
		kind: 'shape',
		shape:
			emptyTable(value, fieldOptions)
			?? withHeaderColumns(
				shapeFor(
					value,
					key,
					asIs && wantsTable(value, fieldOptions) ? 'table' : asked
				),
				value
			),
		axes
	});
	return out;
}

/**
 * Tells whether options only a table uses (`columns`, `cards`, `compute`) are set on a list of objects: it
 * shows as a table however few its items, so one with a single item gets the same columns as its
 * siblings with several, rather than a field list of every field.
 */
function wantsTable(value: unknown, fieldOptions: FieldOptions | undefined) {
	return (
		!!(
			fieldOptions?.columns?.length
			|| fieldOptions?.cards
			|| fieldOptions?.compute
		)
		&& Array.isArray(value)
		&& value.length > 0
		&& value.every(isPlainObject)
	);
}

/**
 * Gives an empty list a table of no rows when the options name its columns, or compute some beside a CSV's
 * header: its headings show, not `[]`.
 */
function emptyTable(
	value: unknown,
	fieldOptions: FieldOptions | undefined
): ViewShape | undefined {
	const view = fieldOptions?.view ?? 'auto';
	if (
		!Array.isArray(value)
		|| value.length
		|| (view !== 'auto' && view !== 'table')
	)
		return undefined;
	const columns = fieldOptions?.columns?.length
		? fieldOptions.columns
		: fieldOptions?.compute && headerColumns(value)?.map(columnKey);
	return columns && { kind: 'table', columns: [...columns], rows: [] };
}

/**
 * Gives a table read from a table's text the columns its header names (headerColumns), in its order, where the
 * rows alone don't tell them: a column just added shows, empty, and one empty in the first rows keeps its place.
 */
function withHeaderColumns(shape: ViewShape, value: unknown): ViewShape {
	const names = headerColumns(value);
	if (!names || shape.kind !== 'table' || shape.pivot) return shape;
	const header = names.map(columnKey);
	// Every column the rows show is one of the header's: the header's order is the table's.
	if (!shape.columns.every((c) => header.includes(c))) return shape;
	return { ...shape, columns: header };
}

/** Picks the shape view, which ends every list `viewsOf` returns. */
export const shapeView = (views: ValueView[]) => views.at(-1) as ShapeView;
