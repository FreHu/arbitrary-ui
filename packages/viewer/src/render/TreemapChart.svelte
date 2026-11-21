<script lang="ts">
	import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { MAX_SERIES } from '@arbitrary-ui/core/infer/bars';
	import { PointerTip, share } from './chart.svelte';
	import { textWidth } from './chart-rows.svelte';
	import ChartMenu from './ChartMenu.svelte';
	import ChartTip from './ChartTip.svelte';
	import type { MenuItem } from './menu';
	import { slotVar } from './palette';
	import type { Slice } from './PieChart.svelte';
	import './palette.css';

	/**
	 * Draws each group as a rectangle sized by its share of the whole, the biggest first (squarified, so
	 * they stay near square): every group however many, where a pie would fold the tail into "Other".
	 * The biggest take the palette's colours, the rest its neutral one. Right-click to take it along
	 * as a picture or its values as CSV; `menu` adds the caller's own lines above those.
	 */
	let {
		cells: given,
		title,
		menu: extra
	}: {
		cells: Slice[];
		title: string;
		menu?: () => MenuItem[];
	} = $props();

	let figure = $state<HTMLElement>();
	let width = $state(0);
	/** Holds a label, measured for the font the cells' words are drawn in. */
	let probe = $state<SVGTextElement>();

	/** Lists the cells worth a rectangle (a positive amount), biggest first. */
	const cells = $derived(
		given
			.filter((c) => Number.isFinite(c.value) && c.value > 0)
			.sort((a, b) => b.value - a.value)
	);
	const total = $derived(cells.reduce((n, c) => n + c.value, 0));
	/** Sets the plot's height by its width: wide, but tall enough for the small cells to read. */
	const height = $derived(
		Math.round(Math.min(360, Math.max(220, width * 0.45)))
	);

	const boxes = $derived.by(() => {
		if (!width) return [];
		type Node = { cell?: Slice; children?: Node[] };
		const root = hierarchy<Node>({
			children: cells.map((cell) => ({ cell }))
		}).sum((d) => d.cell?.value ?? 0);
		const laid = treemap<Node>()
			.size([width, height])
			.paddingInner(2)
			.tile(treemapSquarify)(root);
		return laid.leaves().map((l) => ({
			cell: l.data.cell!,
			x: l.x0,
			y: l.y0,
			w: l.x1 - l.x0,
			h: l.y1 - l.y0
		}));
	});

	/** Gives the biggest cells a colour of their own each; the tail shares the neutral one. */
	const fill = (i: number) =>
		`var(${slotVar(i < MAX_SERIES - 1 ? i : 'other')})`;

	const measure = $derived(textWidth(probe));
	/** Cuts `text` to fit `room` pixels, ending in `…` where it had to. */
	function fit(text: string, room: number): string {
		if (measure(text) <= room) return text;
		let lo = 0;
		let hi = text.length;
		while (lo < hi) {
			const mid = Math.ceil((lo + hi) / 2);
			if (measure(`${text.slice(0, mid)}…`) <= room) lo = mid;
			else hi = mid - 1;
		}
		return lo ? `${text.slice(0, lo)}…` : '';
	}
	/** Sets the room a cell needs before it shows its name, and before it shows its amount under it. */
	const NAME = { w: 36, h: 18 };
	const AMOUNT_H = 34;
	const PAD = 6;

	const pct = (v: number) => share(v, total);

	/** Turns the cells into CSV: each one's name, amount and share of the whole. */
	const csvRows = () => [
		[t('chart.csvGroup'), t('chart.pieValue'), t('chart.pieShare')],
		...cells.map((c) => [c.label, c.value, pct(c.value)])
	];

	const tip = new PointerTip<number>();
</script>

<figure
	class="au-treemap treemap"
	bind:this={figure}
>
	<figcaption class="chart-title title">{title}</figcaption>
	<div
		class="plot"
		bind:this={tip.box}
		bind:clientWidth={width}
	>
		<svg
			viewBox="0 0 {width || 1} {height}"
			width={width || undefined}
			{height}
			role="img"
			aria-label="{title}: {cells
				.map((c) => `${c.label} ${pct(c.value)}`)
				.join(', ')}"
		>
			<!-- Measures the cells' words in the font they are drawn in; never shown. -->
			<text
				bind:this={probe}
				class="name"
				visibility="hidden"
				aria-hidden="true"
			>
				M
			</text>
			{#each boxes as b, i (b.cell.label)}
				{@const name =
					b.w >= NAME.w && b.h >= NAME.h
						? fit(b.cell.label, b.w - PAD * 2)
						: ''}
				<g
					class="cell"
					class:dim={tip.active !== undefined && tip.active !== i}
					role="presentation"
					{...tip.on(i)}
				>
					<rect
						x={b.x}
						y={b.y}
						width={b.w}
						height={b.h}
						rx="3"
						fill={fill(i)}
					/>
					{#if name}
						<text
							class="name"
							x={b.x + PAD}
							y={b.y + PAD + 11}
						>
							{name}
						</text>
						<!-- Whole or not at all: a cut amount ("$33…") reads as a smaller one. -->
						{#if b.h >= AMOUNT_H && measure(b.cell.display) <= b.w - PAD * 2}
							<text
								class="amount"
								x={b.x + PAD}
								y={b.y + PAD + 26}
							>
								{b.cell.display}
							</text>
						{/if}
					{/if}
				</g>
			{/each}
		</svg>
		{#if tip.active !== undefined && tip.at && cells[tip.active]}
			{@const c = cells[tip.active]}
			<ChartTip
				left={tip.at.x + 12}
				top={tip.at.y + 12}
			>
				<div class="tip-head">{c.label}</div>
				<div class="tip-line">{c.display} · {pct(c.value)}</div>
			</ChartTip>
		{/if}
	</div>
</figure>
<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
	items={() => [...(extra?.() ?? [])]}
/>

<style>
	@layer reset, base, components;
	@layer components {
		.treemap {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			min-width: 0;
		}
		.title {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.plot {
			position: relative;
			width: 100%;
		}
		svg {
			display: block;
		}
		.cell {
			transition: opacity 120ms;
			&.dim {
				opacity: 0.35;
			}
		}
		/* White on the palette's colours, a faint dark edge so it reads on the light ones too. */
		.name,
		.amount {
			fill: #fff;
			paint-order: stroke;
			stroke: rgb(0 0 0 / 0.25);
			stroke-width: 2px;
			font-size: 11px;
			pointer-events: none;
		}
		.name {
			font-weight: 600;
		}
		.amount {
			font-variant-numeric: tabular-nums;
		}
	}
</style>
