<script lang="ts">
	import type { Described } from './source-lines';
	import Cluster from './Cluster.svelte';
	import Diagram from './Diagram.svelte';
	import EdgeLabel from './EdgeLabel.svelte';
	import type { ClassDiagram, RelationEnd } from './classes';
	import { classesJob, type Row } from './classes-layout';
	import { DagreLayout, layingOut } from './layouts.svelte';
	import { LayoutMenu } from './layout-menu.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import { edgePath } from '@arbitrary-ui/viewer/render/diagram/edge-path';

	/**
	 * Draws a class diagram in the viewer's colors, laid out as a flowchart is: each class a box of
	 * three compartments, its relations ending as UML draws them. Right-click to lay it out another
	 * way, show its code, or take it along as SVG.
	 */
	let {
		diagram,
		described
	}: {
		diagram: ClassDiagram;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	const layout = new LayoutMenu(() => diagram.direction);

	const laidOut = new DagreLayout(
		() => svg && classesJob(diagram, measurer(svg), layout)
	);
	const placed = $derived(laidOut.shown.placed);

	const marker = (end: RelationEnd, side: 'start' | 'end') =>
		end === 'none' ? undefined : `url(#${uid}-${end}-${side})`;

	const PAD_X = 12;
</script>

{#snippet rows(list: Row[], left: number, top: number)}
	{#each list as r, k (k)}
		<g
			class={[
				'member',
				{ static: r.member?.static, abstract: r.member?.abstract }
			]}
			transform="translate({left},{top + r.y})"
		>
			<TextLines lines={r.lines} />
		</g>
	{/each}
{/snippet}

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.classes', {
		count: diagram.classes.length,
		n: String(diagram.classes.length)
	})}
	{...layingOut(laidOut.shown)}
	file="classes.svg"
	items={() => layout.items()}
>
	{#if placed}
		{#each placed.namespaces as c (c.id)}
			<Cluster cluster={c} />
		{/each}
		{#each placed.noteLines as points, i (i)}
			<path
				class="line dotted"
				d={edgePath(points, layout.curved)}
			/>
		{/each}
		{#each placed.relations as r, i (i)}
			<path
				class="edge line {r.line}"
				d={edgePath(r.points, layout.curved)}
				marker-start={marker(r.start, 'start')}
				marker-end={marker(r.end, 'end')}
			/>
		{/each}
		{#each placed.classes as c (c.id)}
			{const top = $derived(c.y - c.height / 2)}
			<g class="class-box">
				<rect
					class="box"
					x={c.x - c.width / 2}
					y={top}
					width={c.width}
					height={c.height}
					rx="3"
				/>
				{#each c.dividers as d, k (k)}
					<path
						class="box"
						d="M{c.x - c.width / 2},{top + d} h{c.width}"
					/>
				{/each}
				{#each c.header as h, k (k)}
					<g
						class={k === c.header.length - 1 ? 'name' : 'annotation'}
						transform="translate({c.x},{top + h.y})"
					>
						<TextLines lines={h.lines} />
					</g>
				{/each}
				{@render rows(c.rows, c.x - c.width / 2 + PAD_X, top)}
			</g>
		{/each}
		{#each placed.notes as n (n.id)}
			<g transform="translate({n.x},{n.y})">
				<rect
					class="note"
					x={-n.width / 2}
					y={-n.height / 2}
					width={n.width}
					height={n.height}
					rx="2"
				/>
				<TextLines lines={n.text.lines} />
			</g>
		{/each}
		{#each placed.relations as r, i (i)}
			{#if r.text}
				<EdgeLabel text={r.text} />
			{/if}
			{#each r.counts as c, k (k)}
				<text
					class="count"
					x={c.x}
					y={c.y}
				>
					{c.text}
				</text>
			{/each}
		{/each}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.member :global(text) {
			text-anchor: start;
		}
		.member.static :global(text) {
			text-decoration: underline;
		}
		.member.abstract :global(text) {
			font-style: italic;
		}
		.name :global(text) {
			font-weight: 600;
		}
		.annotation :global(text),
		.count {
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
		}
		/* Keeps a cardinality readable where a line passes under it. */
		.count {
			paint-order: stroke;
			stroke: var(--color-canvas);
			stroke-width: 3px;
		}
	}
</style>
