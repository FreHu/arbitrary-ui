<script
	lang="ts"
	module
>
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { MAX_SERIES } from '@arbitrary-ui/core/infer/bars';

	export interface Slice {
		label: string;
		value: number;
		/** Holds the value formatted for the legend and tooltip. */
		display: string;
		/** Marks the folded tail, drawn neutral. */
		other?: boolean;
	}

	/** Above this share, "Other" swallows the answer and a pie that can offer a treemap says so. */
	export const OTHER_WARN = 0.25;

	export function foldSlices(
		slices: Slice[],
		format: (n: number) => string
	): Slice[] {
		const positive = slices.filter(
			(s) => Number.isFinite(s.value) && s.value > 0
		);
		// One slice per palette slot. Folding is for a small tail only, so it waits until the
		// slots run out; a big "Other" is reported, not hidden.
		if (positive.length <= MAX_SERIES) return positive;
		const sorted = [...positive].sort((a, b) => b.value - a.value);
		const kept = sorted.slice(0, MAX_SERIES - 1);
		const rest = sorted.slice(MAX_SERIES - 1);
		const value = rest.reduce((n, s) => n + s.value, 0);
		return [
			...kept,
			{
				label: t('group.other', { count: rest.length }),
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
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from './menu';
	import { BUTTON } from './table-view';
	import './palette.css';

	/**
	 * Draws a pie, its legend beside it. Right-click to put the slices largest first or take it along as
	 * a picture or its values as CSV; `menu` adds the caller's own lines above those.
	 */
	let {
		slices: given,
		title,
		menu: extra,
		ontreemap,
		described
	}: {
		slices: Slice[];
		title: string;
		menu?: () => MenuItem[];
		/**
		 * Shows the groups as a treemap instead, offered in place of the pie when "Other" would take
		 * more than `OTHER_WARN`. Without it the pie is always drawn.
		 */
		ontreemap?: () => void;
		/** Names and describes it for screen readers in the author's words (a diagram's `accTitle`, `accDescr`). */
		described?: { title?: string; description?: string };
	} = $props();

	let largestFirst = $state(false);
	let figure = $state<HTMLElement>();

	/** Lists the slices in the order the reader chose, "Other" last whatever the order. */
	const slices = $derived(
		largestFirst
			? [...given].sort(
					(a, b) => Number(!!a.other) - Number(!!b.other) || b.value - a.value
				)
			: given
	);

	/** Turns the slices into CSV: each one's name, amount and share of the whole. */
	const csvRows = () => [
		[t('chart.pieSlice'), t('chart.pieValue'), t('chart.pieShare')],
		...slices.map((s) => [s.label, s.value, pct(s.value)])
	];

	const menuItems = (): MenuItem[] => [
		...(extra?.() ?? []),
		{
			label: t('chart.pieOrder'),
			options: [false, true].map((largest) => ({
				label: largest ? t('chart.pieLargestFirst') : t('chart.pieWritten'),
				checked: largestFirst === largest,
				onclick: () => (largestFirst = largest)
			}))
		},
		{ separator: true }
	];

	const R = 80;
	const C = 100;
	const total = $derived(slices.reduce((n, s) => n + s.value, 0));
	const hasOther = $derived(!!slices.at(-1)?.other);

	/** Picks the slot color by position; colors follow the fixed categorical order, "Other" is neutral. */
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

{#if ontreemap && otherShare > OTHER_WARN}
	<!-- A pie whose biggest slice is "Other" answers nothing; offer the treemap instead of drawing it.
	     Without one to offer (a Markdown pie), the pie is drawn, "Other" and all. -->
	<div class="au-pie too-many">
		<p class="warning">
			{t('chart.pieTooManyGroups', { share: pct(slices.at(-1)!.value) })}
		</p>
		<button
			class={BUTTON}
			onclick={ontreemap}
		>
			{t('chart.pieShowTreemap')}
		</button>
	</div>
{:else}
	<figure
		class="au-pie pie"
		bind:this={figure}
	>
		<div
			class="plot"
			bind:this={tip.box}
		>
			<svg
				viewBox="0 0 200 200"
				role="img"
				aria-label={described?.title
					|| `${title}: ${slices.map((s) => `${s.label} ${pct(s.value)}`).join(', ')}`}
			>
				{#if described?.description}<desc>{described.description}</desc>{/if}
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
						<!-- The surface-colored stroke is the 2px gap that separates neighbouring slices. -->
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
					<div class="tip-head">
						{s.label}
					</div>
					<div class="tip-line">
						{s.display} · {pct(s.value)}
					</div>
				</ChartTip>
			{/if}
		</div>

		<figcaption class="caption">
			<div class="chart-title title">{title}</div>
			<ul class="entries">
				{#each slices as s, i (s.label)}
					<li
						class="entry"
						class:on={tip.active === i}
						{...tip.on(i, false)}
					>
						<span
							class="swatch"
							style:background={fill(i)}
						></span>
						<span class="name">
							{s.label}
						</span>
						<span class="value">
							{s.display}
						</span>
						<span class="share">{pct(s.value)}</span>
					</li>
				{/each}
			</ul>
		</figcaption>
	</figure>
{/if}
<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
	items={menuItems}
/>

<style>
	@layer reset, base, components;
	@layer components {
		.too-many {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem 0.75rem;
		}
		.warning {
			max-width: 28rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-warn);
		}
		.pie {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 1.5rem;
		}
		.plot {
			position: relative;
		}
		svg {
			width: 11rem;
			height: 11rem;
			overflow: visible;
		}
		.slice {
			stroke: var(--cat-surface);
			stroke-width: 2;
			stroke-linejoin: round;
			transition: opacity 120ms;
		}
		.slice.dim {
			opacity: 0.35;
		}
		.caption {
			min-width: 0;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.title {
			margin-bottom: 0.5rem;
		}
		.entries {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.entry {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding-inline: 0.25rem;
			border-radius: var(--radius-sm);
			font-variant-numeric: tabular-nums;
			&.on {
				background-color: var(--color-tint);
			}
		}
		.name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			color: var(--color-ink-soft);
		}
		.value {
			margin-left: auto;
			padding-left: 1rem;
			color: var(--color-ink-soft);
		}
		.share {
			width: 3rem;
			text-align: right;
			color: var(--color-muted);
		}
	}
</style>
