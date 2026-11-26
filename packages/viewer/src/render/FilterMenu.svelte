<script lang="ts">
	import { tooltip } from './tooltip';
	import { untrack } from 'svelte';
	import IconCheck from '~icons/lucide/check';
	import {
		asChecklist,
		EMPTY_KINDS,
		emptyKindName,
		selectShown,
		splitTerms,
		toggleValues,
		type ColumnFilter,
		type EmptyCounts,
		type EmptyKind,
		type ValueCount
	} from '@arbitrary-ui/core/infer/filters';
	import type { Extent } from '@arbitrary-ui/core/infer/guards';
	import type { ColumnKind, RawText } from '@arbitrary-ui/core/infer/table';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { fold } from '@arbitrary-ui/core/infer/fold';
	import type { ValueStrip } from '@arbitrary-ui/core/infer/value-strip';
	import { edgeDay } from '@arbitrary-ui/core/infer/value-strip';
	import { DAY_MS } from '@arbitrary-ui/core/infer/time-units';
	import { countFormatter } from './context';
	import { floating } from './floating';
	import DateField from './DateField.svelte';
	import RangeBars from './RangeBars.svelte';
	import { binText } from './ValueStrip.svelte';

	let {
		x,
		y,
		label,
		kind,
		values,
		range,
		days,
		unique,
		empties,
		format,
		bins,
		edgeText,
		current: applied,
		onchange: apply,
		onclose,
		ongroup,
		ontotal,
		onchart,
		onmore
	}: {
		/** Holds how a number or date column spreads, for picking a span by dragging across it. */
		bins?: Extract<ValueStrip, { kind: 'bins' }>;
		/** Writes a bar's edge: an amount as its column shows it, a time in ms as its day. */
		edgeText?: (n: number, dates: boolean) => string;
		/** Counts the column's empty cells by kind, and the filled ones. */
		empties: EmptyCounts;
		x: number;
		y: number;
		label: string;
		kind: ColumnKind;
		/** Lists distinct values with counts, for a checklist (text, chips, IDs). */
		values: ValueCount[];
		/** Gives the column's smallest and largest number, as placeholders. */
		range?: Extent;
		/** Gives the column's first and last calendar day, `yyyy-mm-dd`. */
		days?: { min: string; max: string };
		/**
		 * Switches to finding values and duplicates instead of a checklist when nearly every value
		 * is distinct (an ID column). `values` repeat in `rows` rows.
		 */
		unique?: { values: number; rows: number; distinct: number };
		/** Writes a value as the column shows it. */
		format: (v: ValueCount) => string;
		current: ColumnFilter | undefined;
		/** Sets the filter once the menu closes; `undefined` removes it. */
		onchange: (f: ColumnFilter | undefined) => void;
		onclose: () => void;
		ongroup?: () => void;
		ontotal?: { on: boolean; toggle: () => void };
		onchart?: { on: boolean; toggle: () => void };
		onmore?: (x: number, y: number) => void;
	} = $props();

	/**
	 * Holds the filter as edited here. The table takes it when the menu closes, so unticking five
	 * values filters the rows once, not five times. Esc closes without it.
	 */
	let current = $state(untrack(() => applied));
	const onchange = (f: ColumnFilter | undefined) => (current = f);
	let cancelled = false;
	function close() {
		if (!cancelled && current !== applied) apply(current);
		onclose();
	}
	function act(fn: () => void) {
		close();
		fn();
	}
	function openMore() {
		const mx = x;
		const my = y;
		const fn = onmore;
		close();
		fn?.(mx, my);
	}
	function keys(e: KeyboardEvent) {
		if (e.key === 'Escape') cancelled = true;
		// Enter in the box of terms starts a new line; anywhere else it applies.
		else if (
			e.key === 'Enter'
			&& !(e.target instanceof HTMLTextAreaElement)
			&& !(e.target instanceof HTMLButtonElement)
		) {
			e.preventDefault();
			close();
		}
	}

	const count = countFormatter();

	/** A long checklist shows its most common values; the search finds the rest. */
	const SHOWN = 300;
	let search = $state('');
	/** Names the checklist's search box, for a screen reader too: a placeholder alone goes once typed in. */
	const searchLabel = $derived(
		t('filter.searchValues', { count: values.length, n: count(values.length) })
	);
	const matching = $derived(
		search
			? values.filter((v) => fold(format(v)).includes(fold(search)))
			: values
	);
	const allKeys = $derived(values.map((v) => v.key));
	/** Turns the filter into a checklist: an empty or not-empty one ticks what it keeps. */
	const checklist = $derived(asChecklist(current, allKeys));
	const kept = (key: RawText) =>
		checklist?.kind !== 'values' || checklist.keep.has(key);

	const toggleValue = (key: RawText, on: boolean) =>
		onchange(toggleValues(checklist, allKeys, [key], on));
	/** Selecting keeps what the search shows (see selectShown); clearing unticks it, the rest as is. */
	const setShown = (on: boolean) => {
		const shown = matching.map((v) => v.key);
		onchange(
			on
				? selectShown(checklist, allKeys, shown)
				: toggleValues(checklist, allKeys, shown, false)
		);
	};

	const emptyTotal = $derived(
		empties.missing + empties.null + empties.emptyString
	);
	/** Lists the kinds of empty the column has: only these are offered. */
	const presentKinds = $derived(EMPTY_KINDS.filter((k) => empties[k] > 0));
	const KIND_TITLES = {
		missing: 'filter.missingTitle',
		null: 'filter.nullTitle',
		emptyString: 'filter.emptyStringTitle'
	} as const;
	/** Ticking every kind again is the plain empty filter. */
	function toggleKind(k: EmptyKind, on: boolean) {
		const of =
			current?.kind === 'empty' && current.of ? current.of : presentKinds;
		const next = presentKinds.filter((p) => (p === k ? on : of.includes(p)));
		onchange(
			next.length === presentKinds.length
				? { kind: 'empty' }
				: { kind: 'empty', of: next }
		);
	}

	function setRange(which: 'min' | 'max', text: string) {
		const n = text.trim() === '' ? undefined : Number(text);
		if (n !== undefined && !Number.isFinite(n)) return;
		const range = current?.kind === 'range' ? current : undefined;
		const next = {
			min: range?.min,
			max: range?.max,
			[which]: n
		};
		onchange(
			next.min === undefined && next.max === undefined && !range?.except?.length
				? undefined
				: {
						kind: 'range',
						...next,
						except: range?.except
					}
		);
	}

	function setDay(which: 'from' | 'to', day: string) {
		const dates = current?.kind === 'dates' ? current : undefined;
		const next = {
			from: dates?.from,
			to: dates?.to,
			[which]: day || undefined
		};
		onchange(
			!next.from && !next.to && !dates?.except?.length
				? undefined
				: {
						kind: 'dates',
						...next,
						except: dates?.except
					}
		);
	}

	/** Keeps the days from bar `first`'s start to bar `last`'s end, dragged across the bars: whole days each. */
	function setDays(first: number, last: number) {
		if (!bins) return;
		const dates = current?.kind === 'dates' ? current : undefined;
		onchange({
			kind: 'dates',
			from: edgeDay(bins.edges[first]),
			to: edgeDay(bins.edges[last + 1] - 1),
			except: dates?.except
		});
	}
	/** Keeps the amounts from bar `first`'s start to bar `last`'s end; whole numbers stop one below the next. */
	function setSpan(first: number, last: number) {
		if (!bins) return;
		const range = current?.kind === 'range' ? current : undefined;
		const top = bins.edges[last + 1];
		onchange({
			kind: 'range',
			min: bins.edges[first],
			max: bins.discrete ? top - 1 : top,
			except: range?.except
		});
	}
	/** Gives the span the filter keeps in the bars' units: amounts, or a day's midnight in UTC for dates (see edgeDay). */
	const picked = $derived.by(() => {
		if (current?.kind === 'range') return { lo: current.min, hi: current.max };
		if (current?.kind === 'dates')
			return {
				lo: current.from ? Date.parse(current.from) : undefined,
				hi: current.to ? Date.parse(current.to) + DAY_MS - 1 : undefined
			};
		return undefined;
	});
	/** Writes bar `i`'s span and count, as the strip under the heading does. */
	const barLabel = (i: number) =>
		bins && edgeText ? binText(bins, i, edgeText, count) : '';

	let exact = $state(
		untrack(() => (current?.kind === 'match' ? current.exact : false))
	);
	function setTerms(text: string) {
		const terms = splitTerms(text);
		onchange(
			terms.length
				? {
						kind: 'match',
						terms,
						exact
					}
				: undefined
		);
	}
</script>

<div
	role="dialog"
	aria-label={t('filter.title', { column: label })}
	tabindex="-1"
	onkeydowncapture={keys}
	use:floating={{
		x,
		y,
		onclose: close,
		focus: 'input'
	}}
	class="au-filter popup popup-form filter"
>
	<div class="head">
		<span class="title">
			{t('filter.title', { column: label })}
		</span>
		<button
			class="link small"
			disabled={!current && !applied}
			onclick={() => {
				onchange(undefined);
				close();
			}}
		>
			{t('filter.clear')}
		</button>
	</div>

	{#if kind === 'measure'}
		{#if bins}
			<RangeBars
				{bins}
				{picked}
				label={barLabel}
				onpick={setSpan}
			/>
		{/if}
		<div class="pair">
			<input
				class="form-control popup-field"
				type="number"
				aria-label={t('filter.atLeast')}
				placeholder={range ? `≥ ${range.min}` : t('filter.minPlaceholder')}
				value={current?.kind === 'range' ? (current.min ?? '') : ''}
				oninput={(e) => setRange('min', e.currentTarget.value)}
			/>
			<span class="dash">–</span>
			<input
				class="form-control popup-field"
				type="number"
				aria-label={t('filter.atMost')}
				placeholder={range ? `≤ ${range.max}` : t('filter.maxPlaceholder')}
				value={current?.kind === 'range' ? (current.max ?? '') : ''}
				oninput={(e) => setRange('max', e.currentTarget.value)}
			/>
		</div>
	{:else if kind === 'date'}
		{#if bins}
			<RangeBars
				{bins}
				{picked}
				label={barLabel}
				onpick={setDays}
			/>
		{/if}
		<div class="pair days">
			<DateField
				label={t('filter.from')}
				min={days?.min}
				max={days?.max}
				value={current?.kind === 'dates' ? current.from : undefined}
				onchange={(day) => setDay('from', day ?? '')}
			/>
			<span class="dash">–</span>
			<DateField
				label={t('filter.to')}
				min={days?.min}
				max={days?.max}
				value={current?.kind === 'dates' ? current.to : undefined}
				onchange={(day) => setDay('to', day ?? '')}
			/>
		</div>
	{:else if unique}
		<!-- Every value distinct: the questions are "is X here?" and "is anything doubled?". -->
		<textarea
			class="form-control popup-field terms"
			rows="2"
			aria-label={t('filter.findValues')}
			placeholder={t('filter.findPlaceholder')}
			value={current?.kind === 'match' ? current.terms.join('\n') : ''}
			oninput={(e) => setTerms(e.currentTarget.value)}></textarea>
		<label class="check-label hint">
			<input
				type="checkbox"
				bind:checked={exact}
				onchange={() =>
					current?.kind === 'match' && onchange({ ...current, exact })}
				class="checkbox"
			/>
			{t('filter.exactMatch')}
		</label>
		<div class="section">
			{#if unique.values === 0}
				<p class="unique">
					{t('filter.allUnique', {
						count: unique.distinct,
						n: count(unique.distinct)
					})}
					<IconCheck
						class="icon line-icon"
						aria-hidden="true"
					/>
				</p>
			{:else}
				<label class="check-label">
					<input
						type="checkbox"
						checked={current?.kind === 'duplicates'}
						onchange={(e) =>
							onchange(
								e.currentTarget.checked ? { kind: 'duplicates' } : undefined
							)}
						class="checkbox"
					/>
					<span>
						{t('filter.duplicatesOnly')}
						<span class="hint">
							· {t('filter.duplicateCounts', {
								count: unique.values,
								n: count(unique.values),
								itemCount: unique.rows,
								items: count(unique.rows)
							})}
						</span>
					</span>
				</label>
			{/if}
		</div>
	{:else}
		<input
			class="form-control popup-field"
			type="search"
			placeholder={searchLabel}
			aria-label={searchLabel}
			bind:value={search}
		/>
		<div class="links">
			<button
				class="link small"
				onclick={() => setShown(true)}
			>
				{search ? t('filter.selectShown') : t('filter.selectAll')}
			</button>
			<button
				class="link small"
				onclick={() => setShown(false)}
			>
				{search ? t('filter.clearShown') : t('filter.clearAll')}
			</button>
		</div>
		<ul class="values">
			{#each matching.slice(0, SHOWN) as v (v.key)}
				<li>
					<label class="check-label value">
						<input
							type="checkbox"
							checked={kept(v.key)}
							onchange={(e) => toggleValue(v.key, e.currentTarget.checked)}
							class="checkbox"
						/>
						<span
							class="name"
							class:empty={v.key === ''}
						>
							{v.key === '' ? t('common.empty') : format(v)}
						</span>
						<span class="hint count">{v.count}</span>
					</label>
					<button
						class="link small only"
						aria-label={t('filter.onlyValue', {
							value: v.key === '' ? t('common.empty') : format(v)
						})}
						onclick={() => onchange(selectShown(undefined, allKeys, [v.key]))}
					>
						{t('filter.only')}
					</button>
				</li>
			{:else}
				<li class="hint none">
					{t('filter.noMatches')}
				</li>
			{/each}
		</ul>
		{#if matching.length > SHOWN}
			<p class="hint">
				{t('filter.moreValues', {
					count: matching.length - SHOWN,
					n: count(matching.length - SHOWN)
				})}
			</p>
		{/if}
	{/if}

	{#if emptyTotal || current?.kind === 'empty' || current?.kind === 'notEmpty'}
		<!-- Spreadsheets' "is empty" and "is not empty", for every kind of column. -->
		<div class="section empties">
			<label class="check-label">
				<input
					type="checkbox"
					checked={current?.kind === 'empty'}
					onchange={(e) =>
						onchange(e.currentTarget.checked ? { kind: 'empty' } : undefined)}
					class="checkbox"
				/>
				<span class="grow">{t('filter.emptyOnly')}</span>
				<span class="hint count">{count(emptyTotal)}</span>
			</label>
			{#if current?.kind === 'empty' && presentKinds.length > 1}
				<!-- The table shows each differently (—, null, ""): an API can mean different things by them. -->
				{#each presentKinds as k (k)}
					<label
						class="check-label kind"
						use:tooltip={t(KIND_TITLES[k])}
					>
						<input
							type="checkbox"
							checked={!current.of || current.of.includes(k)}
							disabled={current.of?.length === 1 && current.of[0] === k}
							onchange={(e) => toggleKind(k, e.currentTarget.checked)}
							class="checkbox"
						/>
						<span
							class="grow"
							class:literal={k !== 'missing'}
						>
							{emptyKindName(k)}
						</span>
						<span class="hint count">
							{count(empties[k])}
						</span>
					</label>
				{/each}
			{/if}
			<label class="check-label">
				<input
					type="checkbox"
					checked={current?.kind === 'notEmpty'}
					onchange={(e) =>
						onchange(
							e.currentTarget.checked ? { kind: 'notEmpty' } : undefined
						)}
					class="checkbox"
				/>
				<span class="grow">{t('filter.notEmptyOnly')}</span>
				<span class="hint count">
					{count(empties.filled)}
				</span>
			</label>
		</div>
	{/if}

	<!-- The table changes only once the menu closes, which nothing else on the page says. -->
	<p class="hint applies">{t('filter.appliesOnClose')}</p>
	{#if ongroup || ontotal || onchart || onmore}
		<div class="actions">
			{#if ongroup}
				<button
					type="button"
					class="link small"
					onclick={() => act(ongroup)}
				>
					{t('menu.group')}
				</button>
			{/if}
			{#if ontotal}
				<button
					type="button"
					class="link small"
					aria-pressed={ontotal.on}
					onclick={() => act(ontotal.toggle)}
				>
					{t('menu.total')}
				</button>
			{/if}
			{#if onchart}
				<button
					type="button"
					class="link small"
					aria-pressed={onchart.on}
					onclick={() => act(onchart.toggle)}
				>
					{t('filter.chart')}
				</button>
			{/if}
			{#if onmore}
				<button
					type="button"
					class="link small more"
					onclick={openMore}
				>
					{t('table.more')} ▸
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.filter {
			width: 18rem;
		}
		.head {
			display: flex;
			align-items: baseline;
			gap: 0.5rem;
		}
		.title {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-weight: 600;
		}
		.small,
		.hint {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.hint {
			color: var(--color-muted);
		}
		.count {
			font-variant-numeric: tabular-nums;
		}
		.pair {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			/* Each day field has a line under it saying what it read: the dash stays on the fields' text. */
			&.days {
				align-items: baseline;
			}
		}
		.dash {
			color: var(--color-muted);
		}
		/* Scoped, so it wins over the shared .popup-field's font. */
		.terms {
			resize: vertical;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.section {
			padding-top: 0.5rem;
			border-top: 1px solid var(--color-line-faint);
		}
		.unique {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-good);
			& :global(.icon) {
				--line-icon-size: 1.125em;
			}
		}
		.links {
			display: flex;
			gap: 0.75rem;
		}
		.values {
			min-height: 0;
			margin-inline: -0.25rem;
			overflow-y: auto;
		}
		.value {
			padding: 0.125rem 0.25rem;
			border-radius: var(--radius-sm);
			cursor: pointer;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
		.values li {
			position: relative;
			display: flex;
			align-items: center;
			& .value {
				flex: 1;
				min-width: 0;
			}
		}
		.only {
			padding-inline: 0.5rem;
		}
		/* With a pointer: over the count, while the pointer or the keyboard is on its line. */
		@media (hover: hover) {
			.only {
				position: absolute;
				inset-block: 0;
				right: 0.25rem;
				background-color: var(--color-tint);
				opacity: 0;
				&:focus-visible {
					opacity: 1;
				}
			}
			.values li:hover .only {
				opacity: 1;
			}
		}
		.name {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			&.empty {
				color: var(--color-muted);
				font-style: italic;
			}
		}
		.none {
			padding: 0.5rem 0.25rem;
		}
		.applies {
			padding-top: 0.5rem;
			border-top: 1px solid var(--color-line-faint);
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.75rem;
			padding-top: 0.5rem;
			border-top: 1px solid var(--color-line-faint);
		}
		.actions [aria-pressed='true'] {
			font-weight: 600;
		}
		.actions .more {
			margin-inline-start: auto;
		}
		.empties {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.kind {
			margin-left: 1.5rem;
		}
		.grow {
			flex: 1;
		}
		/* An empty kind shown as the data writes it: null, "". */
		.literal {
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
	}
</style>
