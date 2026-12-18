<script lang="ts">
	import { slotVar } from '@arbitrary-ui/viewer/render/charts/palette';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import Diagram from './Diagram.svelte';
	import { t } from './i18n/index';
	import type { Described } from './source-lines';
	import type { Timeline } from './timeline';
	import { placeTimeline, type PlacedBox } from './timeline-layout';

	/**
	 * Draws a Mermaid timeline in the viewer's colors: its periods left to right along a line, each
	 * period's events stacked under it, each section a band behind its periods in a color of the
	 * chart palette. Right-click to show its code or take it along as SVG.
	 */
	let {
		timeline,
		described
	}: {
		timeline: Timeline;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	const placed = $derived.by(() => {
		const el = svg;
		if (!el) return undefined;
		// One measurer per width a text wraps at: a column's, a band's, the title's.
		const byWidth: Record<number, ReturnType<typeof measurer>> = {};
		return placeTimeline(timeline, (text, wrapAt) =>
			(byWidth[wrapAt] ??= measurer(el, wrapAt))(text)
		);
	});

	const count = $derived(
		timeline.sections.reduce((n, s) => n + s.periods.length, 0)
	);

	/** Returns a palette slot's color as a CSS value. */
	const color = (slot: number) => `var(${slotVar(slot)})`;
</script>

{#snippet box(b: PlacedBox, className: string)}
	<rect
		class={className}
		x={b.x}
		y={b.y}
		width={b.width}
		height={b.height}
		rx="4"
	/>
	<g transform="translate({b.x + b.width / 2},{b.y + b.height / 2})">
		<TextLines lines={b.text.lines} />
	</g>
{/snippet}

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.timeline', { count, n: String(count) })}
	width={placed?.width ?? 0}
	height={placed?.height ?? 0}
	file="timeline.svg"
>
	{#if placed}
		{#each placed.bands as b, i (i)}
			<g
				class="band"
				style:--series={color(b.slot)}
			>
				<rect
					class="band-back"
					x={b.x}
					y={b.y}
					width={b.width}
					height={b.height}
					rx="6"
				/>
				<g transform="translate({b.x + b.width / 2},{b.textY})">
					<TextLines lines={b.text.lines} />
				</g>
			</g>
		{/each}
		{#if placed.title}
			<g
				class="title"
				transform="translate({placed.title.x},{placed.title.y})"
			>
				<TextLines lines={placed.title.text.lines} />
			</g>
		{/if}
		{#each placed.periods as p, i (i)}
			{#if p.events.length}
				<line
					class="line dotted"
					x1={p.x + p.width / 2}
					x2={p.x + p.width / 2}
					y1={p.y + p.height}
					y2={p.bottom}
				/>
			{/if}
		{/each}
		<line
			class="line axis"
			x1={placed.axis.x1}
			x2={placed.axis.x2}
			y1={placed.axis.y}
			y2={placed.axis.y}
			marker-end="url(#{uid}-arrow-end)"
		/>
		{#each placed.periods as p, i (i)}
			<g
				class="period"
				style:--series={color(p.slot)}
			>
				<g class="period-label">
					{@render box(p, 'period-box')}
				</g>
				{#each p.events as e, k (k)}
					<g class="event">
						{@render box(e, 'event-box')}
					</g>
				{/each}
			</g>
		{/each}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.band-back {
			fill: color-mix(in oklab, var(--series) 10%, transparent);
			stroke: color-mix(in oklab, var(--series) 45%, transparent);
		}
		:is(.band, .title, .period-label) :global(text) {
			font-weight: 600;
		}
		.period-box {
			fill: color-mix(in oklab, var(--series) 28%, var(--color-surface));
			stroke: var(--series);
			stroke-width: 1.25;
		}
		.event-box {
			fill: var(--color-surface);
			stroke: var(--series);
			stroke-width: 1.25;
		}
	}
</style>
