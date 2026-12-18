<script lang="ts">
	import type { Snippet } from 'svelte';
	import { copyText } from '../clipboard';
	import { downloadFile } from '../download';
	import { openAt, takeAlong, type MenuItem } from '../menu';
	import PointerMenu from '../PointerMenu.svelte';
	import { svgFile } from '../charts/svg-file';

	/**
	 * Frames a drawn diagram (a flow from data, a Mermaid chart): its SVG, the ends its lines can have
	 * (`url(#{uid}-arrow-end)`), the look every diagram shares, and the right-click menu, the
	 * diagram's own lines above taking it along as SVG. The diagram draws inside; until `svg` is bound
	 * there's nothing to measure its text against, so it draws nothing.
	 */
	let {
		svg = $bindable(),
		uid,
		label,
		description,
		width,
		height,
		file,
		items = () => [],
		children
	}: {
		svg?: SVGSVGElement;
		/** Starts the line ends' ids, unique on the page. */
		uid: string;
		/** Says what it is, for screen readers. */
		label: string;
		/** Says more, for screen readers, when the diagram's source does (Mermaid's `accDescr`). */
		description?: string;
		width: number;
		height: number;
		/** Holds the name a download gets: `flowchart.svg`. */
		file: string;
		/** Lists the diagram's own menu lines, above taking it along. */
		items?: () => MenuItem[];
		children: Snippet;
	} = $props();

	let menu = $state<{ x: number; y: number }>();

	const menuItems = (): MenuItem[] => {
		const own = items();
		return [
			...own,
			...(own.length ? [{ separator: true as const }] : []),
			takeAlong(
				'SVG',
				() => svg && void copyText(svgFile(svg), svg),
				() => svg && downloadFile(file, svgFile(svg), 'image/svg+xml')
			)
		];
	};

	/**
	 * Lists the ends a line can have, at its start and at its end. A class diagram's: a hollow triangle
	 * (inheritance), a filled diamond (composition), a hollow one (aggregation).
	 */
	const ENDS = [
		'arrow',
		'open',
		'circle',
		'cross',
		'triangle',
		'diamond',
		'diamond-open'
	] as const;

	/**
	 * Finds where an end meets its line: a head's point at the line's end, a mark on it centered. At
	 * the start the marker is turned around (`auto-start-reverse`), so its point is the same.
	 */
	function tip(end: (typeof ENDS)[number]): number {
		if (end === 'circle' || end === 'cross') return 5;
		if (end === 'triangle' || end === 'diamond' || end === 'diamond-open')
			return 9.5;
		return 9;
	}

	/** Sizes an end, in line widths: a class diagram's are drawn larger, as UML draws them. */
	function size(end: (typeof ENDS)[number]): number {
		if (end === 'cross') return 8;
		if (end === 'diamond' || end === 'diamond-open') return 11;
		return end === 'triangle' ? 9 : 7;
	}
</script>

<div
	class="au-diagram diagram"
	role="presentation"
	oncontextmenu={(e) => (menu = openAt(e))}
>
	<svg
		bind:this={svg}
		role="img"
		aria-label={label}
		{width}
		{height}
		viewBox="0 0 {width} {height}"
	>
		{#if description}<desc>{description}</desc>{/if}
		<defs>
			{#each ['start', 'end'] as side (side)}
				{#each ENDS as end (end)}
					<marker
						id="{uid}-{end}-{side}"
						viewBox="0 0 10 10"
						refX={tip(end)}
						refY="5"
						markerWidth={size(end)}
						markerHeight={size(end)}
						orient={side === 'end' ? 'auto' : 'auto-start-reverse'}
					>
						{#if end === 'triangle'}
							<path
								d="M0.5,1 L9.5,5 L0.5,9 Z"
								class="hollow"
							/>
						{:else if end === 'diamond' || end === 'diamond-open'}
							<path
								d="M0.5,5 L5,2.5 L9.5,5 L5,7.5 Z"
								class={end === 'diamond' ? 'head' : 'hollow'}
							/>
						{:else if end === 'arrow'}
							<path
								d="M0,0 L10,5 L0,10 Z"
								class="head"
							/>
						{:else if end === 'open'}
							<path
								d="M1,1 L9,5 L1,9"
								class="stroke"
							/>
						{:else if end === 'circle'}
							<circle
								cx="5"
								cy="5"
								r="4"
								class="head"
							/>
						{:else}
							<path
								d="M1,1 L9,9 M9,1 L1,9"
								class="stroke"
							/>
						{/if}
					</marker>
				{/each}
			{/each}
		</defs>
		{@render children()}
	</svg>
</div>
<PointerMenu
	bind:at={menu}
	items={menuItems}
/>

<style>
	@layer reset, base, components;
	@layer components {
		.diagram {
			overflow-x: auto;
		}
		svg {
			display: block;
			max-width: 100%;
			height: auto;
			margin-inline: auto;
			font-size: var(--text-sm);
		}
		/* Styles alike what each diagram draws inside: its own components' elements. */
		svg :global {
			text {
				fill: var(--color-ink);
				text-anchor: middle;
				dominant-baseline: central;
			}
			.box {
				fill: var(--color-surface);
				stroke: var(--color-line-strong);
				stroke-width: 1.25;
			}
			.frame {
				fill: var(--color-subtle);
				stroke: var(--color-line);
			}
			.frame-title {
				fill: var(--color-muted);
				font-size: var(--text-xs);
			}
			.line {
				fill: none;
				stroke: var(--color-muted);
				stroke-width: 1.5;
			}
			.line.dotted {
				stroke-dasharray: 3 4;
			}
			.line.thick {
				stroke-width: 3;
			}
			.label-back {
				fill: var(--color-canvas);
			}
			.label {
				fill: var(--color-ink-soft);
			}
			/* Styles a state diagram's start and end, a fork's bar. */
			.dot {
				fill: var(--color-ink-soft);
			}
			.note {
				fill: var(--color-warn-soft);
				stroke: var(--color-warn-line);
			}
		}
		.head {
			fill: var(--color-muted);
		}
		.hollow {
			fill: var(--color-surface);
			stroke: var(--color-muted);
			stroke-width: 0.8;
		}
		.stroke {
			fill: none;
			stroke: var(--color-muted);
			stroke-width: 1.5;
		}
	}
</style>
