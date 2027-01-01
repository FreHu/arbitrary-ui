// Writes a comparison of an exported page's plain copy (plain-page.ts): what differs, before and after, by the
// rules the page compares by. What is the same is counted, not listed.
import {
	type FieldOptions,
	type Path,
	optionsAt
} from '@arbitrary-ui/core/infer/aui';
import { compareRules } from '@arbitrary-ui/core/infer/compare';
import { diffRows, type rowLists } from '@arbitrary-ui/core/infer/diff';
import { ExpectedPlaces } from '@arbitrary-ui/core/infer/expected-places';
import {
	diffLabelOf,
	pivotLabels,
	type NameLabel
} from '../render/table/comparison-labels';
import { listKeys } from '@arbitrary-ui/core/infer/list-keys';
import { diffKeyNotes, pivotKeyNotes } from '@arbitrary-ui/core/infer/patch';
import {
	comparesLanguages,
	isComparedColumn,
	isPrimitive,
	type ColumnKey,
	KEY_COLUMN,
	pivotShape,
	type Shape
} from '@arbitrary-ui/core/infer/shape';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { formatList } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { type RenderSettings } from '../render/context';
import { formatKey, placeInPivot } from '../render/table/cells';
import {
	diffComparison,
	pivotComparison,
	segmentsOf,
	toldApart,
	type Comparison
} from '../render/table/comparison';
import {
	columnChanges,
	diffColumns,
	diffLabels,
	diffOptions,
	diffTableRows,
	listsAsShown,
	STATUS,
	statusCounts,
	statusOptions
} from '../render/table/diff-table';
import {
	aboveTableHtml,
	count,
	plainState,
	plainTable,
	tableHtml
} from './plain-table';
import {
	aside,
	cellHtml,
	missingCell,
	type LeftOut,
	type PlainWriter
} from './plain-writer';

/** Says what a comparison doesn't count as a difference, and which expected changes didn't happen. */
function notesHtml(
	s: RenderSettings,
	comparison: Comparison,
	keyNotes: readonly string[],
	path: Path,
	label: NameLabel
): string {
	const { missed, passedCount, sameText, alike } = comparison;
	return [
		...(missed.length
			? [
					t('compare.missed', {
						count: missed.length,
						n: count(missed.length),
						items: formatList(
							s.format.locale,
							'conjunction',
							missed.map((m) => `${m.key} ${label(m.field)}`)
						)
					})
				]
			: []),
		...(passedCount
			? [t('plain.passed', { count: passedCount, n: count(passedCount) })]
			: []),
		...(s.rulesFrom?.leftOut ?? []),
		...(sameText
			? [t('compare.sameText', { count: sameText, n: count(sameText) })]
			: []),
		...(alike && s.rulesFrom?.textsDiffer && !path.length
			? [t('compare.sameData')]
			: []),
		...keyNotes
	]
		.map(aside)
		.join('');
}

/** Writes two lists compared: the items added, removed and changed. */
export function plainDiff(
	w: PlainWriter,
	s: RenderSettings,
	o: {
		lists: NonNullable<ReturnType<typeof rowLists>>;
		path: Path;
		options: FieldOptions | undefined;
	}
): string {
	const { path, options } = o;
	const [beforeName, before, afterName, after] = listsAsShown(
		o.lists,
		path,
		s.schemaOptions
	);
	const rules = compareRules(s.auiOptions, path, options, 2);
	const diff = diffRows(
		before,
		after,
		undefined,
		rules,
		options?.expected,
		comparesLanguages({ [beforeName]: before, [afterName]: after })
	);
	const comparison = diffComparison(diff, options?.expected);
	const label = diffLabelOf(s, path, diff);
	const keyNotes = diffKeyNotes(
		diff,
		{
			names: [beforeName, afterName],
			values: [before, after],
			at: path,
			auiOptions: s.auiOptions,
			rules,
			optionsAt: (at) => optionsAt(s, [...path, ...at])
		},
		label
	);
	const rows = diffTableRows(diff, false);
	const columns = columnChanges(diff, label);
	const counts = [...statusCounts(diff, count), ...columns].map(
		([, text]) => text
	);
	return (
		aside(
			`${t('diff.comparing', { before: beforeName, after: afterName })} · ${counts.join(' · ')}`
		)
		+ notesHtml(s, comparison, keyNotes, path, label)
		+ (rows.length
			? plainTable(w, s, {
					columns: diffColumns(diff),
					rows,
					path,
					options: diffOptions(options, diff.key),
					labels: diffLabels(diff, label),
					overrides: { [STATUS]: statusOptions() },
					comparison
				})
			: aside(t(columns.length ? 'diff.noOtherChanges' : 'diff.noChanges')))
	);
}

/**
 * Writes objects side by side, a line per field: those whose sides differ, where they are meant to agree;
 * every one where they are meant to differ, as translations do.
 */
export function plainPivot(
	w: PlainWriter,
	s: RenderSettings,
	o: {
		value: Record<string, unknown>;
		shape: Extract<Shape, { kind: 'table' }>;
		path: Path;
		options: FieldOptions | undefined;
	}
): string {
	const { value, path, options } = o;
	const kind = o.shape.pivot ?? 'differs';
	const differs = kind === 'differs';
	const rules = differs
		? compareRules(s.auiOptions, path, options, 1)
		: undefined;
	const again = rules && pivotShape(value, kind, rules);
	const shape = again?.kind === 'table' ? again : o.shape;
	const sides = shape.columns.filter(isComparedColumn);
	const keys = listKeys(
		() => [sides.map((c) => value[c])],
		rules,
		comparesLanguages(value)
	);
	const comparison = differs
		? pivotComparison({
				rows: shape.rows,
				sides,
				kind,
				segments: shape.segments,
				placed: shape.placed,
				rules,
				expected:
					options?.expected
					&& new ExpectedPlaces(
						options.expected,
						[value[sides[0]], value[sides[1]]],
						rules,
						keys
					),
				keys
			})
		: undefined;
	const state = plainState(s, { ...shape, path, options, comparison });
	try {
		const { columns: cm, rows: rv } = state;
		const { columns, headers, columnOptions } = cm;
		const { sorted, diffs } = rv;
		const lines = differs
			? sorted.filter((r) => diffs?.get(r.key)?.size)
			: sorted;
		const same = sorted.length - lines.length;
		const placeOf = placeInPivot(shape.places, path);
		const out = new Set<LeftOut>();
		const said = [
			...(differs
				? [
						t('diff.count.changed', {
							count: lines.length,
							n: count(lines.length)
						})
					]
				: []),
			...(same ? [t('diff.count.same', { count: same, n: count(same) })] : [])
		];
		const label = pivotLabels(s, path, value, shape).nameLabel;
		const notes = comparison
			? notesHtml(
					s,
					comparison,
					pivotKeyNotes(
						value,
						{ at: path, auiOptions: s.auiOptions, rules },
						label
					),
					path,
					label
				)
			: '';
		return (
			aboveTableHtml(state, { kept: sorted, shown: columns })
			+ (said.length ? aside(said.join(' · ')) : '')
			+ notes
			+ (lines.length
				? tableHtml(w, {
						headers,
						numeric: columns.map(() => false),
						total: lines.length,
						row: (i) =>
							columns
								.map((c) => {
									const { key, cells } = lines[i];
									const show = (of: ColumnKey, x: unknown) => {
										const at = placeOf(key, of);
										return formatValue(
											isComparedColumn(of)
												? formatKey(kind, key, of)
												: undefined,
											x,
											cells,
											s.format,
											(at && optionsAt(s, at)) || columnOptions.get(of),
											of
										);
									};
									const v: unknown =
										c === KEY_COLUMN && shape.segments
											? segmentsOf(shape.segments, key).join(' › ')
											: cells[c];
									if (v === undefined && isComparedColumn(c))
										return missingCell();
									const named = isComparedColumn(c)
										? formatKey(kind, key, c)
										: undefined;
									return cellHtml(w, s, {
										value: v,
										formatted: (x) => {
											const f = show(c, x);
											if (!diffs?.get(key)?.has(c)) return f;
											const others = sides
												.filter((o) => o !== c && isPrimitive(cells[o]))
												.map((o) => ({
													value: cells[o],
													text: show(o, cells[o]).text
												}));
											return {
												...f,
												text: toldApart(x, f, others, s.format.locale)
											};
										},
										key: named ?? c,
										numeric: false,
										out
									});
								})
								.join(''),
						out
					})
				: aside(t('diff.noChanges')))
		);
	} finally {
		state.rows.dispose();
	}
}
