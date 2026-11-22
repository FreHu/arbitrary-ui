/*
 * Works out what the reader changed in a table against the hints, as edits to the hints file: what Save to
 * hints writes. Plain functions over what the table holds; the table calls them in one derived
 * value, so they re-run when any of it changes.
 */
import {
	columnValueKeys,
	hintFromFilter,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import {
	EACH,
	matchingKeys,
	pathPattern,
	type Hint,
	type Hints,
	type Path
} from '@arbitrary-ui/core/infer/hints';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import {
	KEY_COLUMN,
	VALUE_COLUMN,
	type ColumnKey
} from '@arbitrary-ui/core/infer/shape';
import { GROUP_COUNT, type SortDir } from '@arbitrary-ui/core/infer/table';
import type { ColumnModel } from './column-model.svelte';
import { stringify } from '@arbitrary-ui/core/infer/json';

/**
 * Turns a path into a hint's pattern, a row's index as every row's (`*`): `$.orders[*].lines`. A markdown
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
 * hints': setting it writes it on this exact path, which outranks the file's other keys;
 * turning it off takes it off every key that gives it here.
 */
export function hintEdit(
	hints: Hints,
	at: Path,
	option: keyof Hint,
	mine: unknown,
	hinted: unknown
): HintEdit[] {
	if (mine === undefined) return [];
	const value = mine ?? undefined;
	if (stringify(value) === stringify(hinted)) return [];
	// A row's index as every row's (`[]`): the tables opened in a list's rows share one layout.
	if (value !== undefined)
		return [
			{
				pattern: everyRowPattern(at),
				option,
				value
			}
		];
	return matchingKeys(hints, at)
		.filter((k) => hints[k]?.[option] !== undefined)
		.map((pattern) => ({
			pattern,
			option,
			value: undefined
		}));
}

/**
 * Compares a value the reader switched to code or back against the hints' view there. Writes it on its
 * exact path, not every row's: a table opened in one row shows as code alone.
 */
export function codeViewEdits(
	hints: Hints,
	path: Path,
	code: boolean,
	hinted: Hint['view']
): HintEdit[] {
	if (code === (hinted === 'code')) return [];
	return code
		? [
				{
					pattern: pathPattern(path),
					option: 'view',
					value: 'code'
				}
			]
		: hintEdit(hints, path, 'view', null, 'code');
}

/** Holds what a table's reader set: each `undefined` where they haven't touched it. */
export interface TableChoices {
	sort: { column: ColumnKey; dir: SortDir } | null | undefined;
	groupBy: ColumnKey | undefined;
	/** Holds the period; unset while it is picked from the dates' span. */
	period: Hint['period'];
	chart: Hint['chart'];
	split: ColumnKey | undefined;
	measure: string;
	scatter: Hint['scatter'];
	/** Holds the page size; `null` when it is the table's default. */
	pageSize: number | null;
	/** Holds the cards side by side the reader set; `null` for one, the default. */
	cardsPerRow?: number | null;
	/** Holds the column filters as the reader left them; `null` where they cleared a hinted one. */
	filters: ReadonlyMap<ColumnKey, ColumnFilter | null>;
}

/** Lists every edit that would make the hints say what the table now shows. */
export function tableViewEdits(
	hints: Hints,
	path: Path,
	hint: Hint | undefined,
	cm: ColumnModel,
	choices: TableChoices
): HintEdit[] {
	const edit = (at: Path, option: keyof Hint, mine: unknown, hinted: unknown) =>
		hintEdit(hints, at, option, mine, hinted);
	const own = cm.available.filter(
		(c) => c !== KEY_COLUMN && c !== VALUE_COLUMN
	);
	const filterOf = (c: ColumnKey) => {
		const f = choices.filters.get(c);
		if (!f) return f;
		return hintFromFilter(f, columnValueKeys(cm.rows, c)) ?? null;
	};
	const { sort } = choices;
	const touched = cm.userDetails.size > 0;
	/** Cards are one hint on the table; otherwise each column says, the hinted cards' too. */
	const detailOf = (c: ColumnKey) =>
		cm.cards
			? undefined
			: (cm.userDetails.get(c)
				?? (hint?.cards && touched ? cm.isDetail(c) : undefined));
	return [
		...edit(path, 'cards', touched ? cm.cards || null : undefined, hint?.cards),
		...edit(
			path,
			'sort',
			sort && { by: sort.column, dir: sort.dir },
			hint?.sort
		),
		// Derived from the hint until the reader picks: as the hint has it, no edit.
		...edit(path, 'groupBy', choices.groupBy ?? null, hint?.groupBy),
		...edit(path, 'period', choices.period ?? null, hint?.period),
		...edit(path, 'chart', choices.chart ?? null, hint?.chart),
		...edit(path, 'split', choices.split ?? null, hint?.split),
		...edit(
			path,
			'measure',
			choices.measure === GROUP_COUNT ? null : choices.measure,
			hint?.measure
		),
		...edit(path, 'scatter', choices.scatter ?? null, hint?.scatter),
		...edit(path, 'pageSize', choices.pageSize, hint?.pageSize),
		...edit(path, 'cardsPerRow', choices.cardsPerRow, hint?.cardsPerRow),
		// Fields pulled up from the menu, beside what the hints already add.
		...edit(
			path,
			'add',
			cm.userProjections.some((p) => !cm.hintedProjections.includes(p))
				? [...new Set([...(hint?.add ?? []), ...cm.userProjections])]
				: undefined,
			hint?.add
		),
		...own.flatMap((c) => {
			const at = [...path, EACH, c];
			const h = cm.columnHints.get(c);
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
				// Off is no hint at all: unpinned, back in its column.
				...edit(
					at,
					'pinned',
					pin === false ? null : pin,
					h?.pinned === true ? 'left' : h?.pinned || undefined
				),
				...edit(
					at,
					'detail',
					// Among cards, a column kept out of them by its hint joins them.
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
