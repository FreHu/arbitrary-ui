/*
 * Works out what the reader changed in a table against the options, as edits to the aui file: what Save to
 * options writes. Plain functions over what the table holds; the table calls them in one derived
 * value, so they re-run when any of it changes.
 */
import {
	columnValueKeys,
	optionFromFilter,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import {
	EACH,
	matchingKeys,
	pathPattern,
	writtenMeasure,
	type FieldOptions,
	type AuiOptions,
	type ItemNotes,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	columnKey,
	KEY_COLUMN,
	REST,
	VALUE_COLUMN,
	type ColumnKey
} from '@arbitrary-ui/core/infer/shape';
import { GROUP_COUNT, type SortDir } from '@arbitrary-ui/core/infer/table';
import type { ColumnModel } from './table/column-model.svelte';
import { stringify } from '@arbitrary-ui/core/infer/json';

/**
 * Turns a path into an option's pattern, a row's index as every row's (`*`): `$.orders[*].lines`. A markdown
 * file's block keeps its place (`$.blocks[3].value`): the blocks are the file's parts, not rows of one table.
 */
export const everyRowPattern = (path: Path) =>
	pathPattern(
		path.map((p, i) =>
			typeof p === 'number' && !(i === 1 && isBlockPath(path)) ? EACH : p
		)
	);

/** Tells whether a path is in a markdown file's table or data block: `['blocks', 3, 'value', …]`. */
const isBlockPath = (path: Path) =>
	path[0] === 'blocks'
	&& typeof path[1] === 'number'
	&& (path[2] === 'value' || path[2] === 'rows');

/**
 * Compares one option as the reader set it (`undefined` untouched, `null` turned off) against the
 * options': setting it writes it on this exact path, which outranks the file's other keys;
 * turning it off takes it off every key that gives it here.
 */
export function auiEdit(
	auiOptions: AuiOptions,
	at: Path,
	option: keyof FieldOptions,
	mine: unknown,
	fromOptions: unknown
): AuiEdit[] {
	if (mine === undefined) return [];
	const value = mine ?? undefined;
	if (stringify(value) === stringify(fromOptions)) return [];
	// A row's index as every row's (`[]`): the tables opened in a list's rows share one layout.
	if (value !== undefined)
		return [
			{
				pattern: everyRowPattern(at),
				option,
				value
			}
		];
	return matchingKeys(auiOptions, at)
		.filter((k) => auiOptions[k]?.[option] !== undefined)
		.map((pattern) => ({
			pattern,
			option,
			value: undefined
		}));
}

/**
 * Compares a value the reader switched to code or back against the options' view there. Writes it on its
 * exact path, not every row's: a table opened in one row shows as code alone.
 */
export function codeViewEdits(
	auiOptions: AuiOptions,
	path: Path,
	code: boolean,
	fromOptions: FieldOptions['view']
): AuiEdit[] {
	if (code === (fromOptions === 'code')) return [];
	return code
		? [
				{
					pattern: pathPattern(path),
					option: 'view',
					value: 'code'
				}
			]
		: auiEdit(auiOptions, path, 'view', null, 'code');
}

/** Holds what a table's reader set: each `undefined` where they haven't touched it. */
export interface TableChoices {
	sort: { column: ColumnKey; dir: SortDir } | null | undefined;
	groupBy: ColumnKey | undefined;
	/** Holds the period; unset while it is picked from the dates' span. */
	period: FieldOptions['period'];
	chart: FieldOptions['chart'];
	split: ColumnKey | undefined;
	measure: string;
	scatter: FieldOptions['scatter'];
	/** Holds the page size; `null` when it is the table's default. */
	pageSize: number | null;
	/** Holds the cards side by side the reader set; `null` for one, the default. */
	cardsPerRow?: number | null;
	/** Holds the column filters as the reader left them; `null` where they cleared one the options set. */
	filters: ReadonlyMap<ColumnKey, ColumnFilter | null>;
	/** Holds the notes on the table's items as the reader changed them; untouched, undefined. */
	notes?: ItemNotes;
}

/**
 * Writes the `columns` option the table now needs, or undefined where the options' own still say it.
 * An order the reader dragged lists every column in it, then "...", so a column the data brings later
 * still shows, last. Otherwise fields added from the menu go after what the options already list:
 * after "...", each stays beside its source, as it shows.
 */
function columnsOption(
	cm: ColumnModel,
	fieldOptions: FieldOptions | undefined
): ColumnKey[] | undefined {
	if (cm.userOrder) return [...cm.available, REST];
	if (
		!cm.readerAddedColumns.some((p) => !cm.addedColumnsFromOptions.includes(p))
	)
		return undefined;
	return [
		...new Set([
			...(fieldOptions?.columns ?? [REST]),
			...cm.readerAddedColumns.map(columnKey)
		])
	];
}

/** Lists every edit that would make the options say what the table now shows. */
export function tableViewEdits(
	auiOptions: AuiOptions,
	path: Path,
	fieldOptions: FieldOptions | undefined,
	cm: ColumnModel,
	choices: TableChoices
): AuiEdit[] {
	const edit = (
		at: Path,
		option: keyof FieldOptions,
		mine: unknown,
		fromOptions: unknown
	) => auiEdit(auiOptions, at, option, mine, fromOptions);
	const own = cm.available.filter(
		(c) => c !== KEY_COLUMN && c !== VALUE_COLUMN
	);
	const filterOf = (c: ColumnKey) => {
		const f = choices.filters.get(c);
		if (!f) return f;
		return optionFromFilter(f, columnValueKeys(cm.rows, c)) ?? null;
	};
	const { sort, notes } = choices;
	const touched = cm.userDetails.size > 0;
	/** Cards are one option on the table; otherwise each column says, the cards the options set too. */
	const detailOf = (c: ColumnKey) =>
		cm.cards
			? undefined
			: (cm.userDetails.get(c)
				?? (fieldOptions?.cards && touched ? cm.isDetail(c) : undefined));
	return [
		...edit(
			path,
			'notes',
			notes && (Object.keys(notes).length ? notes : null),
			fieldOptions?.notes
		),
		...edit(
			path,
			'cards',
			touched ? cm.cards || null : undefined,
			fieldOptions?.cards
		),
		...edit(
			path,
			'sort',
			sort && { by: sort.column, dir: sort.dir },
			fieldOptions?.sort
		),
		// Derived from the option until the reader picks: matching the option, no edit.
		...edit(path, 'groupBy', choices.groupBy ?? null, fieldOptions?.groupBy),
		...edit(path, 'period', choices.period ?? null, fieldOptions?.period),
		...edit(path, 'chart', choices.chart ?? null, fieldOptions?.chart),
		...edit(path, 'split', choices.split ?? null, fieldOptions?.split),
		...edit(
			path,
			'measure',
			choices.measure === GROUP_COUNT ? null : writtenMeasure(choices.measure),
			fieldOptions?.measure && writtenMeasure(fieldOptions.measure)
		),
		...edit(path, 'scatter', choices.scatter ?? null, fieldOptions?.scatter),
		...edit(path, 'pageSize', choices.pageSize, fieldOptions?.pageSize),
		...edit(
			path,
			'cardsPerRow',
			choices.cardsPerRow,
			fieldOptions?.cardsPerRow
		),
		...edit(
			path,
			'columns',
			columnsOption(cm, fieldOptions),
			fieldOptions?.columns
		),
		// The formulas the table works out, once the reader wrote, changed or removed one.
		...edit(
			path,
			'compute',
			cm.userCompute.size ? (cm.compute ?? null) : undefined,
			fieldOptions?.compute
		),
		...own.flatMap((c) => {
			const at = [...path, EACH, c];
			const h = cm.columnOptions.get(c);
			const date = cm.userDateFormats.get(c);
			const pin = cm.userPins.get(c);
			const detail = detailOf(c);
			const hidden = cm.userHidden.get(c);
			return [
				...edit(at, 'filter', filterOf(c), h?.filter),
				...edit(at, 'aggregate', cm.userAggregates.get(c), h?.aggregate),
				...edit(at, 'scale', cm.userScales.get(c), h?.scale),
				...edit(at, 'dateFormat', date === 'auto' ? null : date, h?.dateFormat),
				...edit(at, 'convert', cm.userConversions.get(c), h?.convert),
				...edit(at, 'width', cm.userWidths.get(c), h?.width),
				// Off is no option at all: unpinned, back in its column.
				...edit(at, 'pinned', pin === false ? null : pin, h?.pinned),
				...edit(
					at,
					'detail',
					// Among cards, a column kept out of them by its option joins them.
					detail === false || (cm.cards && h?.detail === false) ? null : detail,
					cm.cards ? h?.detail : h?.detail || undefined
				),
				// Only what differs from how the column starts (rare, OData's own), which every host applies anyway.
				...edit(
					at,
					'hidden',
					hidden === cm.startsHidden(c) ? null : hidden,
					h?.hidden
				)
			];
		})
	];
}
