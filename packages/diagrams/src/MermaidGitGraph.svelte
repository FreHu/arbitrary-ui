<script lang="ts">
	import type { Described } from './source-lines';
	import Diagram from './Diagram.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
	import { slotVar } from '@arbitrary-ui/viewer/render/charts/palette';
	import type { GitGraph } from './gitgraph';
	import { DOT, placeGitGraph } from './gitgraph-layout';

	/**
	 * Draws a git graph in the viewer's colors: a lane per branch in the chart palette's colors, its
	 * name at the start, commits as dots on it, lines bending where a branch leaves and merges back,
	 * written ids and tags beside the dots. Right-click to show its code or take it along as SVG.
	 */
	let {
		graph,
		described
	}: {
		graph: GitGraph;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	const placed = $derived(svg && placeGitGraph(graph, measurer(svg, 160)));

	/** Returns a lane's color: the palette's, from the first again past its last. */
	const color = (lane: number) => `var(${slotVar(lane % MAX_SERIES)})`;
</script>

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.gitGraph', {
		count: graph.commits.length,
		n: String(graph.commits.length)
	})}
	width={placed?.width ?? 0}
	height={placed?.height ?? 0}
	file="git-graph.svg"
>
	{#if placed}
		{#each placed.lanes as lane, i (i)}
			<line
				class="lane"
				x1={lane.line.x1}
				y1={lane.line.y1}
				x2={lane.line.x2}
				y2={lane.line.y2}
				style:stroke={color(i)}
			/>
		{/each}
		{#each placed.edges as e, i (i)}
			<path
				class="branch-line"
				d={e.d}
				style:stroke={color(e.lane)}
			/>
		{/each}
		{#each placed.lanes as lane, i (i)}
			<g class="branch">
				<rect
					class="name"
					x={lane.box.x}
					y={lane.box.y}
					width={lane.box.width}
					height={lane.box.height}
					rx="4"
					style:stroke={color(i)}
				/>
				<g
					transform="translate({lane.box.x + lane.box.width / 2},{lane.box.y
						+ lane.box.height / 2})"
				>
					<TextLines lines={lane.name.lines} />
				</g>
			</g>
		{/each}
		{#each placed.commits as c, i (i)}
			<g
				class={[
					`commit ${c.type}`,
					{ merge: c.merge, 'cherry-pick': c.cherryPick }
				]}
				transform="translate({c.x},{c.y})"
				style:--lane={color(c.lane)}
			>
				{#if c.type === 'highlight'}
					<rect
						class="ring"
						x={-DOT}
						y={-DOT}
						width={DOT * 2}
						height={DOT * 2}
					/>
					<rect
						class="fill"
						x={-DOT + 4}
						y={-DOT + 4}
						width={DOT * 2 - 8}
						height={DOT * 2 - 8}
					/>
				{:else if c.merge && c.type === 'normal'}
					<circle
						class="ring"
						r={DOT}
					/>
					<circle
						class="fill"
						r={DOT - 4}
					/>
				{:else}
					<circle
						class="fill"
						r={DOT}
					/>
					{#if c.type === 'reverse'}
						<path
							class="cross"
							d="M-4,-4 L4,4 M4,-4 L-4,4"
						/>
					{:else if c.cherryPick}
						<circle
							class="pit"
							r="3"
						/>
					{/if}
				{/if}
			</g>
			{#if c.id}
				<g transform="translate({c.id.x},{c.id.y})">
					<!-- Keeps a branch's line leaving this commit from crossing its id. -->
					<rect
						class="label-back"
						x={-c.id.width / 2 - 2}
						y={-c.id.height / 2}
						width={c.id.width + 4}
						height={c.id.height}
						rx="2"
					/>
					<TextLines
						class="label"
						lines={c.id.lines}
					/>
				</g>
			{/if}
			{#each c.tags as tag, k (k)}
				<g class="tag">
					<rect
						x={tag.x}
						y={tag.y}
						width={tag.width}
						height={tag.height}
						rx="3"
					/>
					<g
						transform="translate({tag.x + tag.width / 2},{tag.y
							+ tag.height / 2})"
					>
						<TextLines lines={tag.text.lines} />
					</g>
				</g>
			{/each}
		{/each}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.lane {
			stroke-width: 1.5;
			stroke-dasharray: 2 5;
			opacity: 0.6;
		}
		.branch-line {
			fill: none;
			stroke-width: 3;
		}
		.name {
			fill: var(--color-surface);
			stroke-width: 2;
		}
		.fill {
			fill: var(--lane);
		}
		.ring {
			fill: var(--color-surface);
			stroke: var(--lane);
			stroke-width: 2;
		}
		.cross {
			stroke: var(--color-surface);
			stroke-width: 2;
		}
		.pit {
			fill: var(--color-surface);
		}
		.tag rect {
			fill: var(--color-subtle);
			stroke: var(--color-line-strong);
		}
	}
</style>
