<script lang="ts">
	import type { ValueCount } from '@arbitrary-ui/core/infer/filters';
	import type { ValueDistribution } from '@arbitrary-ui/core/infer/value-distribution';
	import type { Tone } from '@arbitrary-ui/core/infer/values';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter } from '../context';
	import { slotVar } from '../charts/palette';
	import { otherHolds } from '../charts/chart.svelte';
	import {
		binFigures,
		binText,
		type EdgeText,
		quartileTicks,
		shareColors,
		shareText,
		type DistributionPick
	} from './value-distribution';
	import { tooltip } from '../tooltip.svelte.ts';
	import '../palette.css';

	/**
	 * Draws how a column's values divide up, under its heading: a bar of shares, or bars of how its
	 * numbers or dates spread. What the column's filter drops is faint. A click filters to what was
	 * clicked; the filter menu offers the same from the keyboard, so the value distribution is left out of it.
	 */
	let {
		distribution,
		valueText,
		edgeText,
		toneOf,
		onpick
	}: {
		distribution: ValueDistribution;
		/** Writes a value as shown in its column. */
		valueText: (v: ValueCount) => string;
		/** Gives a value's chip tone, where the column shows it as a chip. */
		toneOf?: (v: ValueCount) => Tone | undefined;
		/** Writes a bin's edge: an amount, or a time in ms as a date. */
		edgeText: EdgeText;
		onpick: (p: DistributionPick) => void;
	} = $props();

	const count = countFormatter();
	const name = (v: ValueCount) =>
		v.key === '' ? t('common.empty') : valueText(v);
	const holds = otherHolds(name);
	const tip = (label: string, n: number, kept: number, of: number) =>
		shareText(label, n, kept, of, count);

	const colors = $derived(
		distribution.kind === 'shares'
			? shareColors(distribution.shares, toneOf)
			: []
	);

	const peak = $derived(
		distribution.kind === 'bins' ? Math.max(1, ...distribution.counts) : 1
	);

	const figures = $derived(
		distribution.kind === 'bins'
			? binFigures(distribution, edgeText, count)
			: ''
	);
	const ticks = $derived(
		distribution.kind === 'bins' ? quartileTicks(distribution) : []
	);
</script>

<!-- Pointer only: the filter menu holds every value, counted alike, for the keyboard and screen readers. -->
<div
	class={[
		'au-value-distribution value-distribution',
		{ bins: distribution.kind === 'bins' }
	]}
	aria-hidden="true"
>
	{#if distribution.kind === 'shares'}
		{#each distribution.shares as v, i (v.key)}
			{const label = $derived(
				tip(name(v), v.count, v.kept, distribution.total)
			)}
			<button
				tabindex="-1"
				class={['segment', { dropped: !v.kept }]}
				style:flex-grow={v.count}
				style:background-color={colors[i]}
				aria-label={label}
				{@attach tooltip(() => label)}
				onclick={() => onpick({ kind: 'share', key: v.key })}
			></button>
		{/each}
		{#if distribution.rest}
			{const rest = $derived(distribution.rest)}
			{const label = $derived(
				tip(
					t('group.other', { count: rest.folded.length }),
					rest.count,
					rest.kept,
					distribution.total
				)
			)}
			{const held = $derived(`${label}\n${holds(rest)}`)}
			<button
				tabindex="-1"
				class={['segment', { dropped: !rest.kept }]}
				style:flex-grow={rest.count}
				style:background-color="var({slotVar('other')})"
				aria-label={held}
				{@attach tooltip(() => held)}
				onclick={() => onpick({ kind: 'rest' })}
			></button>
		{/if}
	{:else}
		{#each distribution.counts as n, i (i)}
			{const from = $derived(distribution.edges[i])}
			{const to = $derived(distribution.edges[i + 1])}
			{const label = $derived(binText(distribution, i, edgeText, count))}
			<button
				tabindex="-1"
				class="bin"
				disabled={!n}
				aria-label={label}
				{@attach tooltip(() => (n ? `${label}\n${figures}` : figures))}
				onclick={() =>
					onpick({
						kind: 'bin',
						from,
						to,
						dates: distribution.dates,
						discrete: distribution.discrete,
						step: distribution.step
					})}
			>
				<span
					class="all"
					style:height="{(n / peak) * 100}%"
				>
					<span
						class="kept"
						style:height="{n ? (distribution.kept[i] / n) * 100 : 0}%"
					></span>
				</span>
			</button>
		{/each}
		{#each ticks as tick, i (i)}
			<span
				class={['tick', { median: tick.median }]}
				style:left="{tick.at * 100}%"
			></span>
		{/each}
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.value-distribution {
			display: flex;
			gap: 1px;
			height: 0.375rem;
			/* Below the funnel's 24px target (hooks.css, .au-th-filter), which reaches past the heading's
			   text by half of what it adds to the 0.875em funnel: a click there filters, not picks. */
			margin-top: max(0.25rem, (24px - 0.875em) / 2 + 0.25rem);
			/* A finger's target there is 44px high. */
			@media (pointer: coarse) {
				margin-top: calc((44px - 0.875em) / 2 + 0.25rem);
			}
			overflow: hidden;
			border-radius: 2px;
			font-weight: normal;
			&.bins {
				position: relative;
				height: 0.875rem;
				align-items: flex-end;
				border-radius: 0;
			}
		}
		/* The quartiles over the bars, the median stronger: a box plot drawn into the value distribution. Clicks pass through. */
		.tick {
			position: absolute;
			top: 0;
			bottom: 0;
			width: 1px;
			margin-inline-start: -0.5px;
			background-color: var(--color-text);
			opacity: 0.35;
			pointer-events: none;
			&.median {
				width: 2px;
				margin-inline-start: -1px;
				opacity: 0.8;
			}
		}
		.segment {
			flex-basis: 0;
			min-width: 2px;
			height: 100%;
			padding: 0;
			cursor: pointer;
		}
		.bin {
			display: flex;
			flex: 1 1 0;
			align-items: flex-end;
			height: 100%;
			padding: 0;
			cursor: pointer;
			&:disabled {
				cursor: default;
			}
		}
		.all {
			display: flex;
			align-items: flex-end;
			width: 100%;
			min-height: 1px;
			/* The rows the column's own filter leaves out, faint; the kept part drawn over them. */
			background-color: color-mix(in srgb, var(--cat-1) 30%, transparent);
		}
		.kept {
			width: 100%;
			background-color: var(--cat-1);
		}
		/* What the column's own filter leaves out: still there, faint. */
		.dropped {
			opacity: 0.3;
		}
		@media (hover: hover) {
			.segment:hover,
			.bin:not(:disabled):hover .all {
				outline: 1px solid var(--color-text);
				outline-offset: -1px;
			}
		}
	}
</style>
