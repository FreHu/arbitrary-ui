<script lang="ts">
	import ChartTitle from './ChartTitle.svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { OTHER_WARN, largestSlicesFirst, type Slice } from './pie-slices';
	import { shareRows } from './csv-item';
	import { PointerTip, otherHolds, seriesFill, share } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from '../menu';
	import { BUTTON } from '../table/table-view';
	import '../palette.css';

	/**
	 * Draws a pie, its legend beside it. Right-click to put the slices largest first or take it along as
	 * an image or its values as CSV; `menu` adds the caller's own lines above those.
	 */
	let {
		slices: given,
		title,
		menu: extra,
		ontreemap,
		onpick,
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
		/** Filters the table to the rows behind the clicked slice. */
		onpick?: (slice: Slice) => void;
		/** Names and describes it for screen readers in the author's words (a diagram's `accTitle`, `accDescr`). */
		described?: { title?: string; description?: string };
	} = $props();

	let largestFirst = $state(false);
	let figure = $state<HTMLElement>();

	/** Lists the slices in the order the reader chose, "Other" last whatever the order. */
	const slices = $derived(largestFirst ? largestSlicesFirst(given) : given);

	/** Turns the slices into CSV: each one's name, amount and share of the whole. */
	const csvRows = () => shareRows(t('chart.pieSlice'), slices, pct);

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
	const holds = otherHolds();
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
		{...tip.keys()}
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
					{const common = $derived({
						fill: fill(i),
						class: `slice${tip.active !== undefined && tip.active !== i ? ' dim' : ''}${onpick ? ' clickable' : ''}`,
						role: 'presentation' as const,
						onclick: () => onpick?.(s),
						...tip.on(i)
					})}
					{#if arcs[i].full}
						<circle
							cx={C}
							cy={C}
							r={R}
							{...common}
						/>
					{:else}
						<!-- The surface-colored stroke is the 2px gap that separates neighbouring slices. -->
						<path
							d={arcs[i].d}
							{...common}
						/>
					{/if}
				{/each}
			</svg>
			{#if tip.active !== undefined && tip.at}
				{const s = $derived(slices[tip.active])}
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
					{#if holds(s)}
						<div class="tip-note">{holds(s)}</div>
					{/if}
				</ChartTip>
			{/if}
		</div>

		<figcaption class="caption">
			<ChartTitle {title} />
			<ul class="entries">
				{#each slices as s, i (s.label)}
					<li
						class={['entry', { on: tip.active === i, clickable: !!onpick }]}
						title={holds(s)}
						onclick={() => onpick?.(s)}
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
		.caption :global(.chart-title) {
			display: block;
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
		.clickable {
			cursor: pointer;
		}
	}
</style>
