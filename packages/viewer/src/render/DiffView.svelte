<script lang="ts">
	import { tooltip } from './tooltip';
	import IconArrowLeftRight from '~icons/lucide/arrow-left-right';
	import {
		diffRows,
		keyCandidates,
		type RowStatus
	} from '@arbitrary-ui/core/infer/diff';
	import { internalKey } from '@arbitrary-ui/core/infer/guards';
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import {
		columnKey,
		type ColumnKey,
		type Row
	} from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, settings } from './context';
	import { BUTTON, SELECT } from './table-view';
	import TableView from './TableView.svelte';
	import CompareMenu from './CompareMenu.svelte';
	import CopyDifferences from './CopyDifferences.svelte';
	import { expectedSeen, rowChanges } from '@arbitrary-ui/core/infer/patch';
	import { ComparisonRules } from './comparison-rules.svelte';
	import {
		compareFieldItems,
		namesInside,
		sidePattern
	} from './compare-field-items';
	import NoteEditor from './NoteEditor.svelte';
	import type { MenuItem } from './menu';
	import type { CellValue } from '@arbitrary-ui/core/infer/aui';
	import { isCellValue } from '@arbitrary-ui/core/infer/aui';
	import { EACH } from '@arbitrary-ui/core/infer/aui';
	import ComparisonNotes from './ComparisonNotes.svelte';
	import {
		alwaysDiffering,
		type ComparedPlace
	} from '@arbitrary-ui/core/infer/compare-suggest';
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
		sides: 2
	});
	const candidates = $derived(keyCandidates(before, after));
	/** Holds the reader's key: a column, `null` for by position, unset for the options' or the best. */
	let chosen = $state<string | null>();
	const diff = $derived(
		diffRows(
			before,
			after,
			chosen === undefined || chosen === null || candidates.includes(chosen)
				? chosen
				: undefined,
			rules.rules,
			rules.expected
		)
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
	/** Holds what each changed cell held before, an expected change's too. */
	const previous = $derived(
		new Map(
			shown
				.filter((r) => r.changed.length || r.expected.length)
				.map((r) => [
					r.key,
					Object.fromEntries(
						[...r.changed, ...r.expected].map((c) => [c, r.before![c]])
					)
				])
		)
	);
	/** Holds, per item, the cells that changed as expected, each with its note. */
	const expectedCells = $derived(
		new Map(
			shown
				.filter((r) => r.expected.length)
				.map((r) => [
					r.key,
					Object.fromEntries(
						r.expected.map((c) => [
							c,
							rules.expected?.[String(r.key)]?.[c]?.note
						])
					)
				])
		)
	);

	/** Remembers where the last menu opened, for the box an expected change is written in. */
	let menuAt = $state({ x: 0, y: 0 });
	/** Holds the expected change being written: on which item and field, from what to what. */
	let expecting = $state<{
		key: string;
		field: string;
		from: CellValue;
		to: CellValue;
		title: string;
	}>();

	/** Lists a changed value's line that marks its change as expected, or edits the one that is. */
	function expectItems(field: string, row: Row['key'] | undefined): MenuItem[] {
		const r =
			row === undefined ? undefined : diff.rows.find((x) => x.key === row);
		if (!r?.before || !r.after) return [];
		const was = r.expected.includes(field);
		if (!was && !r.changed.includes(field)) return [];
		const from = r.before[field];
		const to = r.after[field];
		if (!isCellValue(from) || !isCellValue(to)) return [];
		return [
			{
				label: was ? t('compare.expectedEdit') : t('compare.expectedAdd'),
				onclick: () =>
					(expecting = {
						key: String(r.key),
						field,
						from,
						to,
						title: t('compare.expectedBox', {
							field: keyLabel(field, s.format),
							item: String(r.key),
							from: String(from),
							to: String(to)
						})
					})
			}
		];
	}

	/** Holds, per item, the cells a rule lets pass, each with what it held before. */
	const passed = $derived(
		new Map(
			shown
				.filter((r) => r.passed.length)
				.map((r) => [
					r.key,
					Object.fromEntries(r.passed.map((c) => [c, r.before![c]]))
				])
		)
	);
	/** Counts the items, shown or not, with a difference a rule lets pass. */
	const passedItems = $derived(diff.rows.filter((r) => r.passed.length).length);

	const onlyIn = $derived(
		new Map(
			shown
				.filter((r) => r.status === 'added' || r.status === 'removed')
				.map((r) => [r.key, r.status === 'added' ? 'after' : 'before'] as const)
		)
	);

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
				under: ruleOptions(rules.rules?.([field])),
				locale: s.format.locale
			}),
			...expectItems(field, row)
		];
	}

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
		return alwaysDiffering(places).filter(
			(f) => rules.fieldRule(f.field) === undefined
		);
	});

	/** Holds the field names found inside the items' values: a rule on such a name reaches there too. */
	const nestedNames = $derived(
		namesInside([...before, ...after].flatMap((r) => Object.values(r)))
	);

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
			use:tooltip={t('diff.swapTitle')}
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
				value={diff.key ?? ''}
				onchange={(e) => (chosen = e.currentTarget.value || null)}
			>
				{#each candidates as c (c)}<option value={c}>
						{keyLabel(c, s.format)}
					</option>{/each}
				<option value="">{t('diff.byPosition')}</option>
			</select>
		</label>
		<span class="counts">
			{STATUSES.filter((st) => st !== 'expected' || diff.counts.expected)
				.map((st) =>
					t(`diff.count.${st}` as const, {
						count: diff.counts[st],
						n: count(diff.counts[st])
					})
				)
				.join(' · ')}
		</span>
		<label class="field">
			<input
				type="checkbox"
				bind:checked={showSame}
			/>
			{t('diff.showSame')}
		</label>
		<CompareMenu {rules} />
		<CopyDifferences
			compared={() => ({
				before: beforeName,
				after: afterName,
				changes: rowChanges(before, diff, rules.rules),
				columns: diff.columns,
				expected: expectedSeen(diff, rules.expected)
			})}
		/>
	</div>
	<ComparisonNotes
		missed={diff.missed}
		passed={passedItems}
		fields={alwaysDiffer}
		{rules}
	/>
	{#if rows.length}
		<TableView
			{columns}
			{rows}
			{path}
			{depth}
			{labels}
			{previous}
			{onlyIn}
			columnOverrides={{ [STATUS]: statusOptions }}
			{compareItems}
			{passed}
			expected={expectedCells}
			fieldOptions={{
				...(fieldOptions?.notes && { notes: fieldOptions.notes }),
				...(diff.key !== undefined && { compare: { by: diff.key } })
			}}
		/>
	{:else}
		<p class="none">{t('diff.noChanges')}</p>
	{/if}
	{#if expecting}
		{@const ex = expecting}
		<NoteEditor
			x={menuAt.x}
			y={menuAt.y}
			title={ex.title}
			text={rules.expected?.[ex.key]?.[ex.field]?.note ?? ''}
			onsave={(note) => {
				rules.expect(ex.key, ex.field, {
					from: ex.from,
					to: ex.to,
					...(note.trim() && { note: note.trim() })
				});
				expecting = undefined;
			}}
			onremove={rules.expected?.[ex.key]?.[ex.field]
				? () => {
						rules.expect(ex.key, ex.field, undefined);
						expecting = undefined;
					}
				: undefined}
			onclose={() => (expecting = undefined)}
		/>
	{/if}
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
		.counts {
			font-variant-numeric: tabular-nums;
		}
		.none {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
	}
</style>
