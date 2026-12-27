// Builds what the page draws a chart of groups from, for specs.
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import type { GroupChartInputs } from './render/table/group-charts';
import { aggregatedColumns, groupedRows } from './render/table/table-figures';
import { settingsApart, TableState } from './render/table/table-state.svelte';

/** Gives a chart of `items` in groups by their `part`, under the options of the document they sit in at `path`. */
export function chartInputsOf(
	items: readonly Record<string, unknown>[],
	settings: {
		auiOptions: AuiOptions;
		schemaOptions?: AuiOptions;
		format: FormatOptions;
	},
	path: Path = []
): GroupChartInputs {
	const rows: Row[] = items.map((cells, key) => ({ key, cells }));
	const cm = new TableState({
		rows: () => rows,
		columns: () => Object.keys(items[0]).map(columnKey),
		options: () => undefined,
		path: () => path,
		settings: settingsApart({ ...settings, ids: new Map() })
	}).columns;
	const group = columnKey('part');
	return {
		group,
		rows,
		filtered: rows,
		columns: cm.columns,
		groups: groupedRows(
			rows,
			group,
			aggregatedColumns(cm.columns, cm.aggregateOf),
			undefined,
			settings.format,
			undefined,
			cm.readsOf
		).rows,
		bucket: undefined,
		aggregateOf: cm.aggregateOf,
		labelOf: (x) => x,
		optionsOf: (x) => cm.columnOptions.get(x),
		mixedMoney: () => false,
		format: settings.format,
		count: String
	};
}
