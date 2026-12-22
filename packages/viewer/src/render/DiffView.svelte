<script lang="ts">
	import { tooltip } from './tooltip.svelte.ts';
	import IconArrowLeftRight from '~icons/lucide/arrow-left-right';
	import {
		BY_VALUES,
		diffRows,
		keyChoices,
		type RowStatus
	} from '@arbitrary-ui/core/infer/diff';
	import { internalKey } from '@arbitrary-ui/core/infer/guards';
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import {
		columnKey,
		comparesLanguages,
		type ColumnKey,
		type Row
	} from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, optionsAt, settings } from './context';
	import { BUTTON, SELECT } from './table/table-view';
	import TableView from './table/TableView.svelte';
	import CompareMenu from './table/CompareMenu.svelte';
	import CopyDifferences from './table/CopyDifferences.svelte';
	import {
		diffKeyNotes,
		comparedColumns,
		expectedSeen,
		leftOutByRules,
		rowChanges,
		sharedField,
		withNames
	} from '@arbitrary-ui/core/infer/patch';
	import { ComparisonRules } from './table/comparison-rules.svelte';
	import {
		compareFieldItems,
		namesInside,
		sidePattern
	} from './table/compare-field-items';
	import ExpectedChangeEditor from './table/ExpectedChangeEditor.svelte';
	import { expectItem, type ExpectTarget } from './table/expected-items';
	import type { MenuItem } from './menu';
	import { EACH } from '@arbitrary-ui/core/infer/aui';
	import ComparisonNotes from './table/ComparisonNotes.svelte';
	import { diffComparison, fieldsAlwaysDiffering } from './table/comparison';
	import type { ComparedPlace } from '@arbitrary-ui/core/infer/compare-suggest';
	import { areObjectLists } from '@arbitrary-ui/core/infer/list-keys';
	import { ruleOptions } from '@arbitrary-ui/core/infer/compare';

	/**
	 * Compares two lists of rows: rows matched by a key column, each marked added, removed,
	 * changed or the same, changed cells showing what they held before. The rows are an ordinary
	 * table, so they sort, filter, group and page like any other.
	 */
	let {
		lists,
		path = [],
		fieldOptions,
		depth = 0
	}: {
		/** Holds the two lists by name, before first: as two files opened together are keyed. */
		lists: [
			string,
			Record<string, unknown>[],
			string,
			Record<string, unknown>[]
		];
		path?: Path;
		/** Holds the comparison's own option: its `compare` rules. */
		fieldOptions?: FieldOptions;
		depth?: number;
	} = $props();

	const s = settings();
	const count = countFormatter();
	/** The reader turned it round: the second list is before, the first after. */
	let reversed = $state(false);
	const [beforeName, before, afterName, after] = $derived(
		reversed ? [lists[2], lists[3], lists[0], lists[1]] : lists
	);

	const rules = new ComparisonRules({
		settings: s,
		path: () => path,
		fieldOptions: () => fieldOptions,
		sides: 2,
		values: () => [...lists[1], ...lists[3]]
	});
	/** The lists are one in two languages: a title is another in each. */
	const languages = $derived(
		comparesLanguages({ [lists[0]]: lists[1], [lists[2]]: lists[3] })
	);
	const candidates = $derived(keyChoices(before, after, languages));
	/** Names the picker's choices that are no column. */
	const POSITION = internalKey('position');
	const VALUES = internalKey('values');
	/**
	 * Holds the way to match that is no key, as the reader picked it: no option says that. A key picked
	 * is the comparison's `compare.by`, a choice Save view writes; without either, the best key matches.
	 */
	let without = $state<typeof POSITION | typeof VALUES>();
	const how = $derived.by(() => {
		if (without === POSITION) return null;
		return without === VALUES ? BY_VALUES : undefined;
	});
	const diff = $derived(
		diffRows(before, after, how, rules.rules, rules.expected, languages)
	);
	/** Holds what the rows are matched by, as the picker names it. */
	const matchedBy = $derived(
		diff.key ?? (diff.matchedBy === 'position' ? POSITION : VALUES)
	);
	/** Matches the rows by the field `by`, or by what they hold or their position. */
	function matchBy(by: string) {
		without = by === POSITION || by === VALUES ? by : undefined;
		if (!without) rules.set('by', by);
	}
	/** Says why a stated key can't be used, here or on a list inside the items. */
	const keyNotes = $derived(
		diffKeyNotes(diff, {
			names: { before: beforeName, after: afterName },
			auiOptions: rules.auiOptions,
			at: path,
			rules: rules.rules,
			lists: [before, after]
		})
	);
	/** Unchanged rows are hidden until asked for: the changes are the point. */
	let showSame = $state(false);

	const STATUS = columnKey(internalKey('change'));
	const columns = $derived<ColumnKey[]>([
		STATUS,
		...diff.columns.map((c) => columnKey(c.name))
	]);
	const shown = $derived(
		diff.rows.filter((r) => showSame || r.status !== 'same')
	);
	const rows = $derived<Row[]>(
		shown.map((r) => ({
			key: r.key,
			cells: { [STATUS]: r.status, ...(r.after ?? r.before) }
		}))
	);
	/**
	 * Holds the options of the table of items: the comparison's own, where the reader's choices on the table (its
	 * sort, its cards) are kept too. A `columns` list names fields, so the Change column stays before them. A
	 * `compute` is worked out on each file's items, then compared as the rest are (ColumnModel.computedBefore).
	 */
	const tableOptions = $derived<FieldOptions>({
		...fieldOptions,
		...(fieldOptions?.columns && {
			columns: [STATUS, ...fieldOptions.columns.filter((c) => c !== STATUS)]
		}),
		compare: diff.key === undefined ? undefined : { by: diff.key }
	});
	/** Holds what the diff says of each item and cell, for the table to mark. */
	const comparison = $derived(diffComparison(diff, rules.expected));

	/** Remembers where the last menu opened, for the box an expected change is written in. */
	let menuAt = $state({ x: 0, y: 0 });
	/** Holds the expected change being written: on which item and field, from what to what. */
	let expecting = $state<ExpectTarget>();

	/** Lists a changed value's line that marks its change as expected, or edits the one that is. */
	function expectItems(field: string, row: Row['key'] | undefined): MenuItem[] {
		const r =
			row === undefined ? undefined : diff.rows.find((x) => x.key === row);
		if (!r?.before || !r.after) return [];
		if (!r.expected.includes(field) && !r.changed.includes(field)) return [];
		return expectItem(
			rules,
			{ key: String(r.key), field, label: keyLabel(field, s.format) },
			r.before[field],
			r.after[field],
			(target) => (expecting = target)
		);
	}

	const STATUSES: RowStatus[] = [
		'added',
		'removed',
		'changed',
		'expected',
		'same'
	];
	const statusOptions = $derived<FieldOptions>({
		format: 'chip',
		tones: {
			added: 'good',
			removed: 'bad',
			changed: 'warn',
			expected: 'good',
			same: 'neutral'
		},
		values: Object.fromEntries(
			STATUSES.map((st) => [st, t(`diff.${st}` as const)])
		)
	});
	/**
	 * Lists the Compare section for a column: the field it shows, the values its changed items hold
	 * before and after, the right-clicked item's first.
	 */
	function compareItems(column: ColumnKey, row: Row['key'] | undefined) {
		if (column === STATUS) return [];
		const field = String(column);
		const pairOf = (r: (typeof diff.rows)[number]) =>
			[r.before?.[field], r.after?.[field]] as const;
		const changed = diff.rows.filter(
			(r) => r.status === 'changed' && r.changed.includes(field)
		);
		const at =
			row === undefined ? undefined : changed.find((r) => r.key === row);
		return [
			...compareFieldItems({
				rules,
				field,
				here: nestedNames.has(field)
					? sidePattern(path, [EACH, field])
					: undefined,
				label: keyLabel(field, s.format),
				pairs: changed.map(pairOf),
				focus: at && pairOf(at),
				list: holdsLists(field)
					? { path: [field], key: field, keys: diff.listKeys }
					: undefined,
				fieldLabel: (f) => keyLabel(f, s.format),
				under: ruleOptions(rules.rules?.([field])),
				locale: s.format.locale
			}),
			...expectItems(field, row)
		];
	}

	/** Tells whether a column holds lists of objects, whose items are matched too. */
	const holdsLists = (field: string) =>
		areObjectLists(
			[...before, ...after].flatMap((r) => {
				const v = r[field];
				return v === undefined || v === null
					? []
					: [Array.isArray(v) ? (v as unknown[]) : [v]];
			})
		) && [...before, ...after].some((r) => Array.isArray(r[field]));

	/** Lists the columns that changed in every item both lists hold, that have no rule of their own yet. */
	const alwaysDiffer = $derived.by(() => {
		const matched = diff.rows.filter(
			(r) => r.status === 'changed' || r.status === 'same'
		);
		const places: ComparedPlace[] = diff.columns
			.filter((c) => c.side === 'both')
			.flatMap((c) =>
				matched.map((r) => ({
					field: c.name,
					differs: r.changed.includes(c.name),
					values: [r.before?.[c.name], r.after?.[c.name]] as const
				}))
			);
		return fieldsAlwaysDiffering(places, rules);
	});

	/** Holds the field names found inside the items' values: a rule on such a name reaches there too. */
	const nestedNames = $derived(
		namesInside([...before, ...after].flatMap((r) => Object.values(r)))
	);

	/** Lists the differences, for Copy differences. */
	const compared = () => {
		const leftOut: string[] = [];
		return withNames(
			{
				before: beforeName,
				after: afterName,
				changes: rowChanges(diff, rules.rules, leftOut),
				columns: comparedColumns(diff),
				expected: expectedSeen(diff, rules.expected),
				missed: diff.missed,
				leftOut: leftOutByRules(leftOut)
			},
			(_, at) => optionsAt(s, [...path, ...sharedField(at)])
		);
	};

	/** Columns only one side has, or not compared, say so in their heading. */
	const labels = $derived({
		[STATUS]: t('diff.status'),
		...Object.fromEntries(
			diff.columns
				.filter((c) => c.side !== 'both')
				.map((c) => [
					c.name,
					t(c.side === 'added' ? 'diff.columnAdded' : 'diff.columnRemoved', {
						column: keyLabel(c.name, s.format)
					})
				])
		),
		...Object.fromEntries(
			diff.notCompared.map((c) => [
				c,
				t('compare.columnNotCompared', { column: keyLabel(c, s.format) })
			])
		)
	});
</script>

<div
	class="au-diff-view diff"
	oncontextmenucapture={(e) => (menuAt = { x: e.clientX, y: e.clientY })}
>
	<div class="tool-row tools">
		<span>
			{t('diff.comparing', { before: beforeName, after: afterName })}
		</span>
		<button
			class="swap {BUTTON}"
			{@attach tooltip(() => t('diff.swapTitle'))}
			aria-pressed={reversed}
			onclick={() => (reversed = !reversed)}
		>
			<IconArrowLeftRight
				class="icon"
				aria-hidden="true"
			/>
			{t('diff.swap')}
		</button>
		<label class="field">
			{t('diff.matchedBy')}
			<select
				class={SELECT}
				value={matchedBy}
				onchange={(e) => matchBy(e.currentTarget.value)}
			>
				{#each diff.key === undefined || candidates.includes(diff.key) ? candidates : [diff.key, ...candidates] as c (c)}<option
						value={c}
					>
						{keyLabel(c, s.format)}
					</option>{/each}
				<option value={VALUES}>{t('diff.byValues')}</option>
				<option value={POSITION}>{t('diff.byPosition')}</option>
			</select>
		</label>
		<span class="counts">
			{#each STATUSES.filter((st) => st !== 'expected' || diff.counts.expected) as st, i (st)}
				{#if i}<span aria-hidden="true">·</span>{/if}
				<span class="count {statusOptions.tones?.[st]}">
					{t(`diff.count.${st}` as const, {
						count: diff.counts[st],
						n: count(diff.counts[st])
					})}
				</span>
			{/each}
			{#if diff.counts.same}
				<button
					class="link"
					aria-pressed={showSame}
					aria-label={t('diff.showSame')}
					onclick={() => (showSame = !showSame)}
				>
					{showSame ? t('diff.hide') : t('diff.show')}
				</button>
			{/if}
		</span>
		<CompareMenu {rules} />
		<CopyDifferences {compared} />
	</div>
	<ComparisonNotes
		{comparison}
		{path}
		fields={alwaysDiffer}
		{keyNotes}
		{rules}
	/>
	{#if rows.length}
		<TableView
			{columns}
			{rows}
			{path}
			{depth}
			{labels}
			{comparison}
			columnOverrides={{ [STATUS]: statusOptions }}
			{compareItems}
			fieldOptions={tableOptions}
		/>
	{:else}
		<p class="none">{t('diff.noChanges')}</p>
	{/if}
	<ExpectedChangeEditor
		{rules}
		bind:target={expecting}
		at={menuAt}
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.diff {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 0.5rem;
		}
		.tools {
			gap: 0.25rem 0.75rem;
		}
		.swap,
		.field {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
		}
		.field {
			display: flex;
		}
		.swap :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		/* Each count in its status's color, as the Change column's chips, the dots between muted. */
		.counts {
			display: inline-flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0 0.375rem;
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
		}
		.count.good {
			color: var(--color-good-ink);
		}
		.count.bad {
			color: var(--color-bad-ink);
		}
		.count.warn {
			color: var(--color-changed-ink);
		}
		.count.neutral {
			color: var(--color-ink-soft);
		}
		.none {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
	}
</style>
