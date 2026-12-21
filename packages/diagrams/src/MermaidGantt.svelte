<script lang="ts">
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import Diagram from './Diagram.svelte';
	import type { Gantt } from './gantt';
	import { BAR, placeGantt, type PlacedBar } from './gantt-layout';
	import { t } from './i18n/index';
	import type { Described } from './source-lines';

	/**
	 * Draws a Gantt chart in the viewer's colors: a bar per task on a time axis, its sections in bands,
	 * done tasks muted, critical ones in the danger color, milestones as diamonds, the days it skips
	 * shaded and a line at today. Right-click to show its code or take it along as SVG.
	 */
	let {
		gantt,
		described
	}: {
		gantt: Gantt;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	/**
	 * Gives now as the chart counts dates: the wall-clock time here, read as UTC. A chart of times
	 * alone puts every one on 1970-01-01, and so today's time too.
	 */
	function now(): number {
		const d = new Date();
		return gantt.dateless
			? Date.UTC(1970, 0, 1, d.getHours(), d.getMinutes(), d.getSeconds())
			: Date.UTC(
					d.getFullYear(),
					d.getMonth(),
					d.getDate(),
					d.getHours(),
					d.getMinutes(),
					d.getSeconds()
				);
	}

	const placed = $derived.by(() => {
		if (!svg) return undefined;
		const line = measurer(svg, Infinity);
		return placeGantt(gantt, measurer(svg), (s) => line(s).width, now());
	});

	/** Names a bar's look by its tags: `done`, `active`, `crit`. */
	const look = (b: PlacedBar) =>
		['done', 'active', 'crit'].filter((k) => b.task[k as 'done']).join(' ');
</script>

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.gantt', {
		count: gantt.tasks.length,
		n: String(gantt.tasks.length)
	})}
	width={placed?.width ?? 0}
	height={placed?.height ?? 0}
	file="gantt.svg"
>
	{#if placed}
		{const { plot } = $derived(placed)}
		{#each placed.sections as s, i (i)}
			{#if s.banded}
				<rect
					class="band"
					x="0"
					y={s.y}
					width={placed.width}
					height={s.height}
				/>
			{/if}
			{#if s.name.lines.length}
				<g transform="translate({plot.x / 2},{s.y + s.height / 2})">
					<TextLines
						class="section"
						lines={s.name.lines}
					/>
				</g>
			{/if}
		{/each}
		{#each placed.excluded as e, i (i)}
			<rect
				class="skipped"
				x={e.x}
				y={plot.y}
				width={e.width}
				height={plot.height}
			/>
		{/each}
		{#each placed.ticks as tick, i (i)}
			<line
				class="grid"
				x1={tick.x}
				x2={tick.x}
				y1={plot.y}
				y2={plot.y + plot.height}
			/>
			{#each placed.axes as y (y)}
				<text
					class="tick"
					x={tick.x}
					{y}
				>
					{tick.label}
				</text>
			{/each}
		{/each}
		<line
			class="axis"
			x1={plot.x}
			x2={plot.x + plot.width}
			y1={plot.y + plot.height}
			y2={plot.y + plot.height}
		/>
		{#each placed.bars as b, i (i)}
			<g class="task {look(b)}">
				{#if b.task.milestone}
					<path
						class="milestone"
						d="M{b.x + BAR / 2},{b.y} l{BAR / 2},{BAR / 2} l{-BAR / 2},{BAR
							/ 2} l{-BAR / 2},{-BAR / 2} Z"
					/>
				{:else}
					<rect
						class="bar"
						x={b.x}
						y={b.y}
						width={b.width}
						height={BAR}
						rx="3"
					/>
				{/if}
				<text
					class={b.label.inside ? 'inside' : 'beside'}
					x={b.label.x}
					y={b.label.y}
					style:text-anchor={b.label.anchor}
				>
					{b.task.name}
				</text>
			</g>
		{/each}
		{#each placed.markers as m, i (i)}
			<line
				class="marker"
				x1={m.x}
				x2={m.x}
				y1={m.y + 8}
				y2={plot.y + plot.height}
			/>
			<text
				class="marker-name"
				x={m.x}
				y={m.y}
			>
				{m.name}
			</text>
		{/each}
		{#if placed.today !== undefined}
			<line
				class="today"
				x1={placed.today}
				x2={placed.today}
				y1={plot.y}
				y2={plot.y + plot.height}
			/>
		{/if}
		{#if placed.title}
			<text
				class="title"
				x={placed.title.x}
				y={placed.title.y}
			>
				{gantt.title}
			</text>
		{/if}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.band {
			fill: var(--color-subtle);
		}
		.section {
			fill: var(--color-ink-soft);
			font-weight: 600;
		}
		.skipped {
			fill: var(--color-line);
			opacity: 0.45;
		}
		.grid {
			stroke: var(--color-line-faint);
		}
		.axis {
			stroke: var(--color-line-strong);
		}
		.tick {
			fill: var(--color-muted);
			font-size: var(--text-xs);
		}
		.title {
			font-weight: 600;
		}
		.bar,
		.milestone {
			fill: var(--color-accent-solid);
			stroke: var(--color-accent-solid);
			stroke-width: 1.25;
		}
		.inside {
			fill: var(--color-on-accent);
		}
		.beside {
			fill: var(--color-ink);
		}
		.active .bar {
			fill: var(--color-accent-soft);
		}
		.active .inside {
			fill: var(--color-ink);
		}
		.done :is(.bar, .milestone) {
			fill: var(--color-tint);
			stroke: var(--color-line-strong);
		}
		.done .inside {
			fill: var(--color-ink-soft);
		}
		.done .beside {
			fill: var(--color-ink-soft);
		}
		.crit :is(.bar, .milestone) {
			fill: var(--color-bad-tint);
			stroke: var(--color-bad-solid);
			stroke-width: 2;
		}
		.crit .inside {
			fill: var(--color-bad-ink);
		}
		.crit.active .bar {
			fill: var(--color-bad-soft);
		}
		.crit.done .bar {
			fill: var(--color-tint);
		}
		.crit.done .inside {
			fill: var(--color-ink-soft);
		}
		.crit .milestone {
			fill: var(--color-bad-solid);
		}
		.marker {
			stroke: var(--color-ink-soft);
			stroke-dasharray: 4 3;
		}
		.marker-name {
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
		}
		.today {
			stroke: var(--color-warn);
			stroke-width: 2;
		}
	}
</style>
