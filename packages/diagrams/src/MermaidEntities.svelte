<script lang="ts">
	import type { Described } from './source-lines';
	import Diagram from './Diagram.svelte';
	import type { Cardinality, EntityDiagram } from './entities';
	import { entitiesJob } from './entities-layout';
	import { DagreLayout, layingOut } from './layouts.svelte';
	import EdgeLabel from './EdgeLabel.svelte';
	import { LayoutMenu } from './layout-menu.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import { edgePath } from '@arbitrary-ui/viewer/render/diagram/edge-path';

	/**
	 * Draws an entity relationship diagram in the viewer's colors: each entity a box with its
	 * attributes in a table, each relationship a line with crow's feet saying how many take part
	 * at each end, dashed when it doesn't identify. Right-click to lay it out another way, show its
	 * code, or take it along as SVG.
	 */
	let {
		diagram,
		described
	}: {
		diagram: EntityDiagram;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	let svg = $state<SVGSVGElement>();
	const layout = new LayoutMenu(() => diagram.direction);
	const laidOut = new DagreLayout(
		() => svg && entitiesJob(diagram, measurer(svg), layout)
	);
	const placed = $derived(laidOut.shown.placed);
	const uid = $props.id();

	/** Lists each end a relationship can have: the most that take part drawn next to the box, the least further out. */
	const ENDS: Cardinality[] = [
		'zero-or-one',
		'exactly-one',
		'zero-or-more',
		'one-or-more'
	];

	const end = (c: Cardinality) => `url(#${uid}-er-${c})`;
</script>

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.entities', {
		count: diagram.entities.length,
		n: String(diagram.entities.length)
	})}
	{...layingOut(laidOut.shown)}
	file="entities.svg"
	items={() => layout.items()}
>
	<defs>
		<!-- Drawn as the line arrives from the left at the box's edge (x 24); turned to each end. -->
		{#each ENDS as c (c)}
			<marker
				id="{uid}-er-{c}"
				viewBox="0 0 26 18"
				refX="24"
				refY="9"
				markerWidth="26"
				markerHeight="18"
				markerUnits="userSpaceOnUse"
				orient="auto-start-reverse"
			>
				{#if c.endsWith('more')}
					<path
						class="er-mark"
						d="M24,2 L12,9 L24,16"
					/>
				{:else}
					<path
						class="er-mark"
						d="M18,3 V15"
					/>
				{/if}
				{#if c.startsWith('zero')}
					<circle
						class="er-zero"
						cx="7"
						cy="9"
						r="4"
					/>
				{:else}
					<path
						class="er-mark"
						d="M9,3 V15"
					/>
				{/if}
			</marker>
		{/each}
	</defs>
	{#if placed}
		<g class="er">
			{#each placed.relationships as r, i (i)}
				<path
					class="edge line {r.identifying ? 'solid' : 'dotted'}"
					d={edgePath(r.points, layout.curved)}
					marker-start={end(r.fromEnd)}
					marker-end={end(r.toEnd)}
				/>
			{/each}
			{#each placed.entities as e (e.id)}
				{const left = $derived(-e.width / 2)}
				{const top = $derived(-e.height / 2)}
				<g
					class="entity"
					transform="translate({e.x},{e.y})"
				>
					<rect
						class="box"
						x={left}
						y={top}
						width={e.width}
						height={e.height}
					/>
					{#if e.rows.length}
						<rect
							class="head"
							x={left}
							y={top}
							width={e.width}
							height={e.header}
						/>
						{#each e.rows as row, k (k)}
							{#if k % 2}
								<rect
									class="stripe"
									x={left}
									y={top + row.y - row.height / 2}
									width={e.width}
									height={row.height}
								/>
							{/if}
						{/each}
						{#each e.dividers as d (d)}
							<line
								class="divider"
								x1={left + d}
								x2={left + d}
								y1={top + e.header}
								y2={-top}
							/>
						{/each}
						<line
							class="divider"
							x1={left}
							x2={-left}
							y1={top + e.header}
							y2={top + e.header}
						/>
					{/if}
					<rect
						class="outline"
						x={left}
						y={top}
						width={e.width}
						height={e.height}
					/>
					<g transform="translate(0,{top + e.header / 2})">
						<TextLines
							class="title"
							lines={e.title}
						/>
					</g>
					{#each e.rows as row, k (k)}
						{#each row.cells as cell (cell.column)}
							<g transform="translate({left + cell.x},{top + row.y})">
								<TextLines
									class="cell {cell.column}"
									lines={cell.lines}
								/>
							</g>
						{/each}
					{/each}
				</g>
			{/each}
			{#each placed.relationships as r, i (i)}
				{#if r.text}
					<EdgeLabel text={r.text} />
				{/if}
			{/each}
		</g>
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.er-mark {
			fill: none;
			stroke: var(--color-muted);
			stroke-width: 1.5;
		}
		.er-zero {
			fill: var(--color-canvas);
			stroke: var(--color-muted);
			stroke-width: 1.5;
		}
		.head {
			fill: var(--color-tint);
		}
		.outline {
			fill: none;
			stroke: var(--color-line-strong);
			stroke-width: 1.25;
		}
		.stripe {
			fill: var(--color-subtle);
		}
		.divider {
			stroke: var(--color-line);
		}
		.er :global {
			.title {
				font-weight: 600;
			}
			.cell {
				text-anchor: start;
			}
			.cell.type,
			.cell.comment {
				fill: var(--color-ink-soft);
			}
			.cell.keys {
				fill: var(--color-muted);
				font-size: var(--text-xs);
				font-weight: 600;
			}
		}
	}
</style>
