<script
	lang="ts"
	module
>
	import type { ValueStrip } from '@arbitrary-ui/core/infer/value-strip';
	import type { RawText } from '@arbitrary-ui/core/infer/table';
	import type { Tone } from '@arbitrary-ui/core/infer/values';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Names what a click on the strip picked: a value, the folded rest, or a bin of numbers or dates. */
	export type StripPick =
		| { kind: 'share'; key: RawText }
		| { kind: 'rest' }
		| {
				kind: 'bin';
				from: number;
				to: number;
				dates: boolean;
				discrete: boolean;
		  };

	/** Returns a chip tone's colour: the one its chip is tinted with (hooks.css), at full strength. */
	export const toneColour = (tone: Tone) =>
		typeof tone === 'number'
			? `oklch(0.6 0.14 ${tone})`
			: {
					good: 'var(--color-good)',
					bad: 'var(--color-bad)',
					warn: 'var(--color-warn)',
					neutral: 'var(--color-muted)'
				}[tone];

	/**
	 * Writes bar `i`'s span and rows, for its tooltip: `100 – 200 · 1,204`. Whole numbers hold the
	 * bar's start up to the next edge less one, and a bar of one value is named alone: `3 · 99`.
	 */
	export function binText(
		bins: Extract<ValueStrip, { kind: 'bins' }>,
		i: number,
		edgeText: (n: number, dates: boolean) => string,
		count: (n: number) => string
	): string {
		const from = bins.edges[i];
		const last = bins.discrete ? bins.edges[i + 1] - 1 : bins.edges[i + 1];
		const n = count(bins.counts[i]);
		return last === from
			? t('table.stripValue', { value: edgeText(from, bins.dates), n })
			: t('table.stripBin', {
					from: edgeText(from, bins.dates),
					to: edgeText(last, bins.dates),
					n
				});
	}
</script>

<script lang="ts">
	import type { ValueCount } from '@arbitrary-ui/core/infer/filters';
	import { share } from './chart.svelte';
	import { countFormatter } from './context';
	import { seriesVar, slotVar } from './palette';
	import { tooltip } from './tooltip';
	import './palette.css';

	/**
	 * Draws how a column's values divide up, under its heading: a bar of shares, or bars of how its
	 * numbers or dates spread. What the column's filter drops is faint. A click filters to what was
	 * clicked; the filter menu offers the same from the keyboard, so the strip is left out of it.
	 */
	let {
		strip,
		valueText,
		edgeText,
		toneOf,
		onpick
	}: {
		strip: ValueStrip;
		/** Writes a value as its column shows it. */
		valueText: (v: ValueCount) => string;
		/** Gives a value's chip tone, where the column shows it as a chip. */
		toneOf?: (v: ValueCount) => Tone | undefined;
		/** Writes a bin's edge: an amount, or a time in ms as a date. */
		edgeText: (n: number, dates: boolean) => string;
		onpick: (p: StripPick) => void;
	} = $props();

	const count = countFormatter();
	const name = (v: ValueCount) =>
		v.key === '' ? t('common.empty') : valueText(v);
	const tip = (label: string, n: number, kept: number, of: number) =>
		kept
			? t('table.stripShare', {
					value: label,
					n: count(n),
					share: share(n, of)
				})
			: t('table.stripDropped', { value: label, n: count(n) });

	/**
	 * Colours each value as its chip in the cells: "cancelled" red in both. In a column of chips, a
	 * value shown as none (an empty cell) is neutral; a column with no chips takes the palette.
	 */
	const colours = $derived.by(() => {
		if (strip.kind !== 'shares') return [];
		const tones = strip.shares.map((v) => toneOf?.(v));
		return tones.some((t) => t !== undefined)
			? tones.map((t) => toneColour(t ?? 'neutral'))
			: strip.shares.map((_, i) => `var(${seriesVar(i)})`);
	});

	const peak = $derived(
		strip.kind === 'bins' ? Math.max(1, ...strip.counts) : 1
	);
</script>

<!-- Pointer only: the filter menu holds every value, counted alike, for the keyboard and screen readers. -->
<div
	class="au-value-strip value-strip"
	class:bins={strip.kind === 'bins'}
	aria-hidden="true"
>
	{#if strip.kind === 'shares'}
		{#each strip.shares as v, i (v.key)}
			{@const label = tip(name(v), v.count, v.kept, strip.total)}
			<button
				tabindex="-1"
				class="segment"
				class:dropped={!v.kept}
				style:flex-grow={v.count}
				style:background-color={colours[i]}
				aria-label={label}
				use:tooltip={label}
				onclick={() => onpick({ kind: 'share', key: v.key })}
			></button>
		{/each}
		{#if strip.rest}
			{@const rest = strip.rest}
			{@const label = tip(
				t('group.other', { count: rest.values }),
				rest.count,
				rest.kept,
				strip.total
			)}
			<button
				tabindex="-1"
				class="segment"
				class:dropped={!rest.kept}
				style:flex-grow={rest.count}
				style:background-color="var({slotVar('other')})"
				aria-label={label}
				use:tooltip={label}
				onclick={() => onpick({ kind: 'rest' })}
			></button>
		{/if}
	{:else}
		{#each strip.counts as n, i (i)}
			{@const from = strip.edges[i]}
			{@const to = strip.edges[i + 1]}
			{@const label = binText(strip, i, edgeText, count)}
			<button
				tabindex="-1"
				class="bin"
				disabled={!n}
				aria-label={label}
				use:tooltip={n ? label : undefined}
				onclick={() =>
					onpick({
						kind: 'bin',
						from,
						to,
						dates: strip.dates,
						discrete: strip.discrete
					})}
			>
				<span
					class="all"
					style:height="{(n / peak) * 100}%"
				>
					<span
						class="kept"
						style:height="{n ? (strip.kept[i] / n) * 100 : 0}%"
					></span>
				</span>
			</button>
		{/each}
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.value-strip {
			display: flex;
			gap: 1px;
			height: 0.375rem;
			/* Below the funnel's 24px target (hooks.css, .au-th-filter), which reaches past the heading's
			   text by half of what it adds to the 0.875em funnel: a click there filters, not picks. */
			margin-top: max(0.25rem, (24px - 0.875em) / 2 + 0.25rem);
			overflow: hidden;
			border-radius: 2px;
			font-weight: normal;
			&.bins {
				height: 0.875rem;
				align-items: flex-end;
				border-radius: 0;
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
