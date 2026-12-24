// Writes a table of an exported page's plain copy (plain-page.ts) from the state the page draws it from
// (TableState): its rows as filtered and sorted, its columns, its values and totals as shown.
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { ColumnKey, PivotKind, Row } from '@arbitrary-ui/core/infer/shape';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import type { RenderSettings } from '../render/context';
import type { Comparison } from '../render/table/comparison';
import { shownGroups } from '../report';
import { TableState } from '../render/table/table-state.svelte';
import {
	aggregateLabel,
	countedOf,
	type Total
} from '../render/table/table-view';
import {
	aside,
	cellHtml,
	said,
	type LeftOut,
	type PlainWriter
} from './plain-writer';

/** Limits the rows of a table: without search and sorting, few read further. */
export const PLAIN_ROWS = 100;

/** Holds what a table is written from, as TableView takes it. */
export interface PlainTable {
	columns: ColumnKey[];
	rows: Row[];
	path: Path;
	options: FieldOptions | undefined;
	labels?: Record<string, string>;
	overrides?: Record<string, FieldOptions>;
	pivot?: PivotKind;
	segments?: Map<string, string[]>;
	comparison?: Comparison;
}

/** Builds the state the page draws the table from. */
export const plainState = (s: RenderSettings, p: PlainTable) =>
	new TableState({
		rows: () => p.rows,
		columns: () => p.columns,
		options: () => p.options,
		path: () => p.path,
		settings: s,
		overrides: () => p.overrides,
		pivot: () => p.pivot ?? false,
		labels: () => p.labels,
		segments: () => p.segments,
		comparison: () => p.comparison
	});

export const count = (n: number) => formatCount(n, uiLanguage());

/** Writes a heading or a cell of the footer, lined up with its column. */
const cell = (tag: 'th' | 'td', text: string, numeric: boolean) =>
	`<${tag}${tag === 'th' ? ' scope="col"' : ''}${numeric ? ' class="n"' : ''}>${escapeHtml(text)}</${tag}>`;

/** Writes rows, already cells of HTML, under their headings as far as there is room, then says what is left out. */
export function tableHtml(
	w: PlainWriter,
	o: {
		headers: readonly string[];
		numeric: readonly boolean[];
		/** Counts the rows there are. */
		total: number;
		/** Gives the cells of a row; asked in turn, as far as they are written. */
		row: (i: number) => string;
		foot?: readonly (readonly string[])[];
		out: ReadonlySet<LeftOut>;
	}
): string {
	const head = o.headers.map((h, i) => cell('th', h, !!o.numeric[i])).join('');
	const foot = (o.foot ?? [])
		.map(
			(line) =>
				`<tr>${line.map((x, i) => cell('td', x, !!o.numeric[i])).join('')}</tr>`
		)
		.join('');
	const open = w.take(
		`<div class="t"><table><thead><tr>${head}</tr></thead><tbody>`
	);
	if (!open) return '';
	const footer = foot && w.take(`<tfoot>${foot}</tfoot>`);
	const rows: string[] = [];
	while (rows.length < Math.min(PLAIN_ROWS, o.total)) {
		const row = w.take(`<tr>${o.row(rows.length)}</tr>`);
		if (!row) break;
		rows.push(row);
	}
	const table = `${open}${rows.join('')}</tbody>${footer}</table></div>`;
	// Said whatever the room: a table cut short without a word reads as whole.
	const short =
		rows.length < o.total
			? aside(
					t('app.partShown', {
						count: rows.length,
						n: count(rows.length),
						total: count(o.total)
					})
				)
			: '';
	// Before the table for who starts to read, and after it for who comes to its end.
	return short + table + short + said(o.out);
}

/** Writes a column's total as the page's footer says it. */
function totalLine(total: Total | undefined, label: string): string {
	if (!total) return '';
	const counted = total.leftOut ? ` ${countedOf(total.leftOut, count)}` : '';
	return `${label} ${total.text}${counted}`;
}

/** Writes the groups the options put a table's items in, with what each adds up to. */
function groupsHtml(
	w: PlainWriter,
	groups: NonNullable<ReturnType<typeof shownGroups>>
): string {
	const { list } = groups;
	// What the chart draws has a column of its own unless a total says it already.
	const measured = groups.measure !== 'count';
	const column =
		typeof groups.measure === 'string' ? groups.measure : groups.measure.column;
	const totals = list[0]?.totals ?? [];
	const own =
		measured
		&& !totals.some((x) => x.column === column && x.aggregate === 'sum');
	const headers = [
		groups.label,
		t('common.items'),
		...totals.map((x) => `${aggregateLabel(x.aggregate, false)} ${x.label}`),
		...(own ? [`${aggregateLabel('sum', false)} ${groups.measureLabel}`] : [])
	];
	return tableHtml(w, {
		headers,
		numeric: headers.map((_, i) => i > 0),
		total: list.length,
		row: (i) => {
			const g = list[i];
			const figures = [
				count(g.items),
				...totals.map(
					(x) => g.totals.find((y) => y.column === x.column)?.text ?? ''
				),
				...(own ? [g.measure.text] : [])
			];
			return `<td>${escapeHtml(g.label)}</td>${figures.map((x) => `<td class="n">${escapeHtml(x)}</td>`).join('')}`;
		},
		out: new Set()
	});
}

/**
 * Says what the options keep out of a table that changes how its numbers read: the items its filters leave
 * out, `kept` of them staying, under the filters as the page's chips word them, and the columns hidden.
 */
export function narrowedHtml(state: TableState, kept: number): string {
	const { columns: cm, rows: rv } = state;
	const total = cm.rows.length;
	const left = total - kept;
	const hidden = cm.hiddenCount;
	const chips = () =>
		[...rv.filters.shown].map(([c, f]) =>
			t('table.filterChip', {
				column: cm.labelOf(c),
				filter: rv.filters.describe(c, f)
			})
		);
	return [
		left
			&& t('plain.filtered', {
				filters: chips().join(' · '),
				count: left,
				n: count(left),
				total: count(total)
			}),
		hidden
			&& t('plain.hiddenColumns', { count: hidden, n: count(hidden) })
	]
		.map((said) => (said ? aside(said) : ''))
		.join('');
}

/** Writes a table: its groups, its first rows, and its totals over those the filters keep. */
export function plainTable(
	w: PlainWriter,
	s: RenderSettings,
	p: PlainTable
): string {
	const state = plainState(s, p);
	try {
		const { columns: cm, rows: rv } = state;
		// Each read once: outside a page, a derived value is worked out again on every read.
		const { columns, numeric, headers, columnOptions } = cm;
		const { sorted, totals, stated } = rv;
		const out = new Set<LeftOut>();
		const groups = shownGroups(state, s.format);
		const { chart, scatter } = state.fieldOptions ?? {};
		const before =
			narrowedHtml(state, sorted.length)
			+ (chart || scatter ? aside(t('plain.charted')) : '')
			// Groups of one item each say what the rows under them do.
			+ (groups?.list.some((g) => g.items > 1) ? groupsHtml(w, groups) : '');
		const items = tableHtml(w, {
			headers,
			numeric,
			total: sorted.length,
			row: (r) =>
				columns
					.map((c, i) =>
						cellHtml(w, s, {
							value: sorted[r].cells[c],
							formatted: (v) =>
								formatValue(
									c,
									v,
									sorted[r].cells,
									s.format,
									columnOptions.get(c)
								),
							key: c,
							was: p.comparison?.changed(sorted[r].key, c)
								? { value: p.comparison.before(sorted[r].key)?.[c] }
								: undefined,
							numeric: !!numeric[i],
							out
						})
					)
					.join(''),
			foot: [
				...(totals
					? [
							columns.map((c, i) => {
								const total = totals[i];
								return totalLine(total, total ? cm.aggLabel(total.fn, c) : '');
							})
						]
					: []),
				...(stated ?? []).map((line) => line.map((x) => x?.text ?? ''))
			],
			out
		});
		return before + items;
	} finally {
		state.rows.dispose();
	}
}
