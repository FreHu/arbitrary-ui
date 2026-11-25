// Lists the ways a value can be shown, the one a preview picks first, so any view can ask what a value
// could be drawn as without drawing it.
import {
	pluginViewsOf,
	type PluginView,
	type PluginViewContext
} from '../plugins';
import { gridAxes, type GridAxes } from './axes';
import { rowLists } from './diff';
import { graphOf, type Graph } from './graph';
import { shapeFor, type ViewShape } from './shape';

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
	| { kind: 'heatmap'; axes: GridAxes; data: 'below' }
	| {
			kind: 'shape';
			shape: ViewShape;
			/** Holds the grid's labelled axes, which its table pins as a first column. */
			axes?: GridAxes;
	  };

export type ShapeView = Extract<ValueView, { kind: 'shape' }>;

/**
 * Lists every way to show the value, most specific first: the plugins' views that recognise it, a
 * network, a comparison the hints ask for, a heatmap of a labelled grid, and last its shape. A
 * `view` hint narrows the list to what it asks for; `"view": "code"` leaves out the plugins.
 */
export function viewsOf(value: unknown, c: PluginViewContext): ValueView[] {
	const { key, parent, hint } = c;
	const asked = hint?.view;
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
	const axes = asIs ? gridAxes(value, key, parent) : undefined;
	if (
		axes
		&& axes.rows.values.length * axes.columns.values.length <= HEATMAP_MAX_CELLS
	)
		out.push({ kind: 'heatmap', axes, data: 'below' });
	out.push({ kind: 'shape', shape: shapeFor(value, key, asked), axes });
	return out;
}

/** Picks the shape view, which ends every list `viewsOf` returns. */
export const shapeView = (views: ValueView[]) => views.at(-1) as ShapeView;
