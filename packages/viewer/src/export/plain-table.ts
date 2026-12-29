// Writes a table of an exported page's plain copy (plain-page.ts) from the state the page draws it from
// (TableState): its rows as filtered and sorted, its columns, its values and totals as shown.
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import {
	isPrimitive,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { keepWritten } from '@arbitrary-ui/core/infer/values/written-digits';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import { formatValue, type Formatted } from '@arbitrary-ui/core/infer/values';
import { listPathOf } from '@arbitrary-ui/core/infer/added-columns';
import { itemKeyField, noteShown } from '@arbitrary-ui/core/infer/notes';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { listOf, t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import type { RenderSettings } from '../render/context';
import { toldApart, type Comparison } from '../render/table/comparison';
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
 * Says above a table what its cells can't, as far as it changes how they read: what the options keep out of
 * it, which values are worked out rather than the data's own, and what the page marks on them. `kept` are
 * the rows its filters keep, and `shown` its columns. `noted`: its rows are items, which may have notes.
 */
export function aboveTableHtml(
	state: TableState,
	{
		kept,
		shown,
		noted = false
	}: { kept: readonly Row[]; shown: readonly ColumnKey[]; noted?: boolean }
): string {
	const { columns: cm, rows: rv } = state;
	const total = cm.rows.length;
	const left = total - kept.length;
	const hidden = cm.available.filter(
		(c) => cm.isHidden(c) && !shown.includes(c)
	).length;
	const chips = () =>
		[...rv.filters.shown].map(([c, f]) =>
			t('table.filterChip', {
				column: cm.labelOf(c),
				filter: rv.filters.describe(c, f)
			})
		);
	const filled = shown.flatMap((c) => {
		const cells = cm.checked?.checks.get(c)?.filled;
		const n = cells?.size ? kept.filter((r) => cells.has(r.key)).length : 0;
		return n
			? [t('plain.filled', { what: cm.labelOf(c), count: n, n: count(n) })]
			: [];
	});
	// The columns the page's headings mark as calculated.
	const calculated = shown.filter(
		(c) =>
			(cm.isFormula(c) && !cm.brokenFormulas.has(c))
			|| cm.convertedFrom.has(c)
			|| (cm.addedColumns.includes(c) && !!listPathOf(c))
	);
	const { wrongCount } = rv;
	const notes = noted ? state.fieldOptions?.notes : undefined;
	const by = state.fieldOptions?.compare;
	const keyField =
		notes
		&& itemKeyField(
			cm.rows.map((r) => r.cells),
			by ? by.by : undefined
		);
	const hasNotes =
		!!keyField
		&& kept.some((r) =>
			shown.some((c) => noteShown(notes, r.cells, keyField, String(c)))
		);
	const said = (text: string | false | 0) => (text ? aside(text) : '');
	return [
		said(
			left
				&& t('plain.filtered', {
					filters: chips().join(' · '),
					count: left,
					n: count(left),
					total: count(total)
				})
		),
		said(
			hidden && t('plain.hiddenColumns', { count: hidden, n: count(hidden) })
		),
		// What the page's chips say is wrong, in their words: a value that differs from its formula.
		...rv.formulaProblems.map((p) => `<p class="w">${escapeHtml(p.text)}</p>`),
		...filled.map(aside),
		said(
			!!calculated.length
				&& t('plain.calculated', {
					columns: listOf(
						calculated.map((c) => cm.labelOf(c)),
						'conjunction'
					)
				})
		),
		said(
			wrongCount
				&& t('plain.wrongPlaceholders', {
					count: wrongCount,
					n: count(wrongCount)
				})
		),
		said(hasNotes && t('plain.notes'))
	].join('');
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
		const { columns: drawn, itemColumns: columns, columnOptions } = cm;
		const headers = columns.map(cm.labelOf);
		const numeric = columns.map(cm.isNumeric);
		const { sorted, totals, stated } = rv;
		const out = new Set<LeftOut>();
		const groups = shownGroups(state, s.format);
		const { chart, scatter } = state.fieldOptions ?? {};
		const before =
			aboveTableHtml(state, {
				kept: sorted,
				shown: columns,
				noted: !p.pivot
			})
			+ (chart || scatter ? aside(t('plain.charted')) : '')
			// Groups of one item each say what the rows under them do.
			+ (groups?.list.some((g) => g.items > 1) ? groupsHtml(w, groups) : '');
		const items = tableHtml(w, {
			headers,
			numeric,
			total: sorted.length,
			row: (r) => {
				const { key, cells } = sorted[r];
				// Its changed cells as they were, over those that stayed.
				const was = p.comparison?.before(key);
				const before = { ...cells, ...was };
				if (was) keepWritten(was, before);
				/** Formats column `c` as an item says that holds `of`. */
				const as = (c: string, of: unknown) => (v: unknown) =>
					formatValue(c, v, of, s.format, columnOptions.get(c));
				/** Formats a changed cell as `as` does, told apart from its `other` side where the two look alike. */
				const apart =
					(c: string, of: Row['cells'], other: Row['cells']) =>
					(v: unknown): Formatted => {
						const f = as(c, of)(v);
						const o = other[c];
						return isPrimitive(o)
							? {
									...f,
									text: toldApart(
										v,
										f,
										[{ value: o, text: as(c, other)(o).text }],
										s.format.locale
									)
								}
							: f;
					};
				return columns
					.map((c, i) =>
						cellHtml(w, s, {
							value: cells[c],
							formatted: p.comparison?.changed(key, c)
								? apart(c, cells, before)
								: as(c, cells),
							key: c,
							was: p.comparison?.changed(key, c)
								? { value: before[c], formatted: apart(c, before, cells) }
								: undefined,
							numeric: !!numeric[i],
							compared: !!p.comparison && !p.pivot,
							out
						})
					)
					.join('');
			},
			foot: [
				...(totals
					? [
							columns.map((c) => {
								const total = totals[drawn.indexOf(c)];
								return totalLine(total, total ? cm.aggLabel(total.fn, c) : '');
							})
						]
					: []),
				...(stated ?? []).map((line) =>
					columns.map((c) => line[drawn.indexOf(c)]?.text ?? '')
				)
			],
			out
		});
		return before + items;
	} finally {
		state.rows.dispose();
	}
}
