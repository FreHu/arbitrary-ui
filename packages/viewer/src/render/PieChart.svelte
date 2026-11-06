<script
	lang="ts"
	module
>
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	export interface Slice {
		label: string;
		value: number;
		/** Formatted value for the legend and tooltip. */
		display: string;
		/** The folded tail, drawn neutral. */
		other?: boolean;
	}

	/**
	 * One slice per validated palette slot. Folding is for a small tail only, so it waits until
	 * the slots run out; a big "Other" is reported, not hidden.
	 */
	export const MAX_SLICES = 8;
	/** Above this share, "Other" swallows the answer and the chart says so. */
	export const OTHER_WARN = 0.25;

	export function foldSlices(
		slices: Slice[],
		format: (n: number) => string
	): Slice[] {
		const positive = slices.filter(
			(s) => Number.isFinite(s.value) && s.value > 0
		);
		if (positive.length <= MAX_SLICES) return positive;
		const sorted = [...positive].sort((a, b) => b.value - a.value);
		const kept = sorted.slice(0, MAX_SLICES - 1);
		const rest = sorted.slice(MAX_SLICES - 1);
		const value = rest.reduce((n, s) => n + s.value, 0);
		return [
			...kept,
			{
				label: t('chart.other', { count: rest.length }),
				value,
				display: format(value),
				other: true
			}
		];
	}
</script>

<script lang="ts">
	import { PointerTip, seriesFill, share } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import './palette.css';

	let { slices, title }: { slices: Slice[]; title: string } = $props();

	const R = 80;
	const C = 100;
	const total = $derived(slices.reduce((n, s) => n + s.value, 0));
	const hasOther = $derived(!!slices.at(-1)?.other);

	/** Slot colour by position; colours follow the fixed categorical order, "Other" is neutral. */
	const fill = (i: number) => seriesFill(i, slices.length, !!hasOther);

	const arcs = $derived.by(() => {
		let a = -Math.PI / 2;
		return slices.map((s) => {
			const sweep = total ? (s.value / total) * Math.PI * 2 : 0;
			const start = a;
			a += sweep;
			const end = a;
			const p = (t: number) => `${C + R * Math.cos(t)} ${C + R * Math.sin(t)}`;
			const large = sweep > Math.PI ? 1 : 0;
			return {
				d: `M ${C} ${C} L ${p(start)} A ${R} ${R} 0 ${large} 1 ${p(end)} Z`,
				full: sweep >= Math.PI * 2 - 1e-9
			};
		});
	});

	const otherShare = $derived(
		hasOther && total ? slices.at(-1)!.value / total : 0
	);

	const pct = (v: number) => share(v, total);

	const tip = new PointerTip<number>();
</script>

{#if otherShare > OTHER_WARN}
	<!-- A pie whose biggest slice is "Other" answers nothing; say so instead of drawing it. -->
	<p class="au-pie max-w-md text-xs text-amber-700 dark:text-amber-400">
		{t('chart.pieTooManyGroups', { share: pct(slices.at(-1)!.value) })}
	</p>
{:else}
	<figure class="au-pie flex flex-wrap items-center gap-6">
		<div
			class="relative"
			bind:this={tip.box}
		>
			<svg
				viewBox="0 0 200 200"
				class="size-44 overflow-visible"
				role="img"
				aria-label="{title}: {slices
					.map((s) => `${s.label} ${pct(s.value)}`)
					.join(', ')}"
			>
				{#each slices as s, i (s.label)}
					{#if arcs[i].full}
						<circle
							cx={C}
							cy={C}
							r={R}
							fill={fill(i)}
							class="slice"
							class:dim={tip.active !== undefined && tip.active !== i}
							role="presentation"
							{...tip.on(i)}
						/>
					{:else}
						<!-- The surface-coloured stroke is the 2px gap that separates neighbouring slices. -->
						<path
							d={arcs[i].d}
							fill={fill(i)}
							class="slice"
							class:dim={tip.active !== undefined && tip.active !== i}
							role="presentation"
							{...tip.on(i)}
						/>
					{/if}
				{/each}
			</svg>
			{#if tip.active !== undefined && tip.at}
				{@const s = slices[tip.active]}
				<ChartTip
					left={tip.at.x + 12}
					top={tip.at.y + 12}
				>
					<div class="font-medium text-ink">
						{s.label}
					</div>
					<div class="text-ink-soft tabular-nums">
						{s.display} · {pct(s.value)}
					</div>
				</ChartTip>
			{/if}
		</div>

		<figcaption class="min-w-0 text-sm">
			<div class="mb-2 text-xs font-medium text-muted">{title}</div>
			<ul class="flex flex-col gap-1">
				{#each slices as s, i (s.label)}
					<li
						class="flex items-center gap-2 rounded px-1 tabular-nums {tip.active
						=== i
							? 'bg-tint'
							: ''}"
						{...tip.on(i, false)}
					>
						<span
							class="size-2.5 shrink-0 rounded-sm"
							style:background={fill(i)}
						></span>
						<span class="truncate text-ink-soft">
							{s.label}
						</span>
						<span class="ml-auto pl-4 text-ink-soft">
							{s.display}
						</span>
						<span class="w-12 text-right text-muted">{pct(s.value)}</span>
					</li>
				{/each}
			</ul>
		</figcaption>
	</figure>
{/if}

<style>
	.slice {
		stroke: var(--cat-surface);
		stroke-width: 2;
		stroke-linejoin: round;
		transition: opacity 120ms;
	}
	.slice.dim {
		opacity: 0.35;
	}
</style>
