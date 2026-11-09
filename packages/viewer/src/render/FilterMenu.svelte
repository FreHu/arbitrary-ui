<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import IconCheck from '~icons/lucide/check';
	import {
		selectShown,
		splitTerms,
		toggleValues,
		type ColumnFilter,
		type ValueCount
	} from '@arbitrary-ui/core/infer/filters';
	import type { Extent } from '@arbitrary-ui/core/infer/guards';
	import type { ColumnKind, RawText } from '@arbitrary-ui/core/infer/table';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { fold } from '@arbitrary-ui/core/infer/fold';
	import { countFormatter } from './context';
	import { floating } from './floating';

	let {
		x,
		y,
		label,
		kind,
		values,
		range,
		days,
		unique,
		format,
		current,
		onchange,
		onclose
	}: {
		x: number;
		y: number;
		label: string;
		kind: ColumnKind;
		/** Distinct values with counts, for a checklist (text, chips, IDs). */
		values: ValueCount[];
		/** The column's smallest and largest number, as placeholders. */
		range?: Extent;
		/** The column's first and last calendar day, `yyyy-mm-dd`. */
		days?: { min: string; max: string };
		/**
		 * Set when nearly every value is distinct (an ID column): find values and duplicates
		 * instead of a checklist. `values` repeat in `rows` rows.
		 */
		unique?: { values: number; rows: number; distinct: number };
		/** A value as the column shows it. */
		format: (v: ValueCount) => string;
		current: ColumnFilter | undefined;
		/** `undefined` removes the filter. */
		onchange: (f: ColumnFilter | undefined) => void;
		onclose: () => void;
	} = $props();

	const count = countFormatter();

	let el: HTMLDivElement;
	onMount(() => {
		void tick().then(() =>
			el.querySelector<HTMLInputElement>('input')?.focus()
		);
	});

	/** A long checklist shows its most common values; the search finds the rest. */
	const SHOWN = 300;
	let search = $state('');
	const matching = $derived(
		search
			? values.filter((v) => fold(format(v)).includes(fold(search)))
			: values
	);
	const kept = (key: RawText) =>
		current?.kind !== 'values' || current.keep.has(key);

	const allKeys = $derived(values.map((v) => v.key));
	const toggleValue = (key: RawText, on: boolean) =>
		onchange(toggleValues(current, allKeys, [key], on));
	/** Selecting keeps what the search shows (see selectShown); clearing unticks it, the rest as is. */
	const setShown = (on: boolean) => {
		const shown = matching.map((v) => v.key);
		onchange(
			on
				? selectShown(current, allKeys, shown)
				: toggleValues(current, allKeys, shown, false)
		);
	};

	function setRange(which: 'min' | 'max', text: string) {
		const n = text.trim() === '' ? undefined : Number(text);
		if (n !== undefined && !Number.isFinite(n)) return;
		const range = current?.kind === 'range' ? current : undefined;
		const next = { min: range?.min, max: range?.max, [which]: n };
		onchange(
			next.min === undefined && next.max === undefined && !range?.except?.length
				? undefined
				: { kind: 'range', ...next, except: range?.except }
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
				: { kind: 'dates', ...next, except: dates?.except }
		);
	}

	let exact = $state(
		untrack(() => (current?.kind === 'match' ? current.exact : false))
	);
	function setTerms(text: string) {
		const terms = splitTerms(text);
		onchange(terms.length ? { kind: 'match', terms, exact } : undefined);
	}

	const input =
		'w-full min-w-0 rounded border border-line bg-surface px-2 py-1 text-sm';
	const link = 'text-xs text-accent hover:underline';
</script>

<div
	bind:this={el}
	role="dialog"
	aria-label={t('filter.title', { column: label })}
	tabindex="-1"
	onkeydown={(e) => e.key === 'Escape' && onclose()}
	use:floating={{ x, y, onclose }}
	class="au-filter fixed z-50 flex max-h-[min(70vh,28rem)] w-72 max-w-[calc(100vw-1rem)] flex-col gap-2 rounded-lg border border-line bg-surface p-3 text-sm shadow-lg"
>
	<div class="flex items-baseline gap-2">
		<span class="min-w-0 flex-1 truncate font-semibold">
			{t('filter.title', { column: label })}
		</span>
		<button
			class={link}
			disabled={!current}
			onclick={() => onchange(undefined)}
		>
			{t('filter.clear')}
		</button>
	</div>

	{#if kind === 'measure'}
		<div class="flex items-center gap-2">
			<input
				class={input}
				type="number"
				aria-label={t('filter.atLeast')}
				placeholder={range ? `≥ ${range.min}` : t('filter.minPlaceholder')}
				value={current?.kind === 'range' ? (current.min ?? '') : ''}
				oninput={(e) => setRange('min', e.currentTarget.value)}
			/>
			<span class="text-muted">–</span>
			<input
				class={input}
				type="number"
				aria-label={t('filter.atMost')}
				placeholder={range ? `≤ ${range.max}` : t('filter.maxPlaceholder')}
				value={current?.kind === 'range' ? (current.max ?? '') : ''}
				oninput={(e) => setRange('max', e.currentTarget.value)}
			/>
		</div>
	{:else if kind === 'date'}
		<div class="flex items-center gap-2">
			<input
				class={input}
				type="date"
				aria-label={t('filter.from')}
				min={days?.min}
				max={days?.max}
				value={current?.kind === 'dates' ? (current.from ?? '') : ''}
				onchange={(e) => setDay('from', e.currentTarget.value)}
			/>
			<span class="text-muted">–</span>
			<input
				class={input}
				type="date"
				aria-label={t('filter.to')}
				min={days?.min}
				max={days?.max}
				value={current?.kind === 'dates' ? (current.to ?? '') : ''}
				onchange={(e) => setDay('to', e.currentTarget.value)}
			/>
		</div>
	{:else if unique}
		<!-- Every value distinct: the questions are "is X here?" and "is anything doubled?". -->
		<textarea
			class="{input} resize-y font-mono text-xs"
			rows="2"
			aria-label={t('filter.findValues')}
			placeholder={t('filter.findPlaceholder')}
			value={current?.kind === 'match' ? current.terms.join('\n') : ''}
			oninput={(e) => setTerms(e.currentTarget.value)}></textarea>
		<label class="flex items-center gap-2 text-xs text-muted">
			<input
				type="checkbox"
				bind:checked={exact}
				onchange={() =>
					current?.kind === 'match' && onchange({ ...current, exact })}
				class="accent-accent-solid"
			/>
			{t('filter.exactMatch')}
		</label>
		<div class="border-t border-line-faint pt-2">
			{#if unique.values === 0}
				<p class="text-xs text-emerald-700 dark:text-emerald-400">
					{t('filter.allUnique', {
						count: unique.distinct,
						n: count(unique.distinct)
					})}
					<IconCheck
						class="inline size-3.5 align-[-0.15em]"
						aria-hidden="true"
					/>
				</p>
			{:else}
				<label class="flex items-center gap-2">
					<input
						type="checkbox"
						checked={current?.kind === 'duplicates'}
						onchange={(e) =>
							onchange(
								e.currentTarget.checked ? { kind: 'duplicates' } : undefined
							)}
						class="accent-accent-solid"
					/>
					<span>
						{t('filter.duplicatesOnly')}
						<span class="text-xs text-muted">
							· {t('filter.duplicateCounts', {
								count: unique.values,
								n: count(unique.values),
								rowCount: unique.rows,
								rows: count(unique.rows)
							})}
						</span>
					</span>
				</label>
			{/if}
		</div>
	{:else}
		<input
			class={input}
			type="search"
			placeholder={t('filter.searchValues', {
				count: values.length,
				n: count(values.length)
			})}
			bind:value={search}
		/>
		<div class="flex gap-3">
			<button
				class={link}
				onclick={() => setShown(true)}
			>
				{search ? t('filter.selectShown') : t('filter.selectAll')}
			</button>
			<button
				class={link}
				onclick={() => setShown(false)}
			>
				{search ? t('filter.clearShown') : t('filter.clearAll')}
			</button>
		</div>
		<ul class="-mx-1 min-h-0 overflow-y-auto">
			{#each matching.slice(0, SHOWN) as v (v.key)}
				<li>
					<label
						class="flex cursor-pointer items-baseline gap-2 rounded px-1 py-0.5 hover:bg-tint"
					>
						<input
							type="checkbox"
							checked={kept(v.key)}
							onchange={(e) => toggleValue(v.key, e.currentTarget.checked)}
							class="accent-accent-solid"
						/>
						<span
							class="min-w-0 flex-1 truncate {v.key === ''
								? 'text-muted italic'
								: ''}"
						>
							{v.key === '' ? t('common.empty') : format(v)}
						</span>
						<span class="text-xs text-muted tabular-nums">{v.count}</span>
					</label>
				</li>
			{:else}
				<li class="px-1 py-2 text-xs text-muted">
					{t('filter.noMatches')}
				</li>
			{/each}
		</ul>
		{#if matching.length > SHOWN}
			<p class="text-xs text-muted">
				{t('filter.moreValues', {
					count: matching.length - SHOWN,
					n: count(matching.length - SHOWN)
				})}
			</p>
		{/if}
	{/if}
</div>
