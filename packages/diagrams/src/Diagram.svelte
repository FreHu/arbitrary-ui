<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Described } from './source-lines';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import { downloadFile } from '@arbitrary-ui/viewer/render/download';
	import {
		openAt,
		takeAlong,
		type MenuItem
	} from '@arbitrary-ui/viewer/render/menu';
	import PointerMenu from '@arbitrary-ui/viewer/render/PointerMenu.svelte';
	import { codeToggle } from './code-toggle.svelte';
	import { svgFile } from '@arbitrary-ui/viewer/render/charts/svg-file';

	/**
	 * Frames a drawn diagram: its SVG, the arrowheads its lines end in (`url(#{uid}-arrow-end)`),
	 * the look every diagram shares, and the right-click menu with the diagram's own lines above
	 * showing its code and taking it along as SVG. The diagram draws inside; until `svg` is bound
	 * there's nothing to measure its text against, so it draws nothing.
	 */
	let {
		svg = $bindable(),
		uid,
		label,
		described,
		width,
		height,
		file,
		items = () => [],
		children
	}: {
		svg?: SVGSVGElement;
		/** Starts the arrowheads' ids, unique on the page. */
		uid: string;
		/** Says what it is, for screen readers. */
		label: string;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`): its title wins over `label`. */
		described?: Described;
		width: number;
		height: number;
		/** Holds the name a download gets: `flowchart.svg`. */
		file: string;
		/** Lists the diagram's own menu lines. */
		items?: () => MenuItem[];
		children: Snippet;
	} = $props();

	let menu = $state<{ x: number; y: number }>();
	const showCode = codeToggle(() => svg);

	const menuItems = (): MenuItem[] => [
		...items(),
		showCode(),
		{ separator: true },
		takeAlong(
			'SVG',
			() => svg && void copyText(svgFile(svg), svg),
			() => svg && downloadFile(file, svgFile(svg), 'image/svg+xml')
		)
	];

	/** Lists the ends a line can have, at its start and at its end. */
	const ENDS = ['arrow', 'open', 'circle', 'cross'] as const;

	/** Finds where an end meets its line: a head's point at the line's end, a mark on it centered. */
	function tip(end: (typeof ENDS)[number], side: string): number {
		if (end === 'circle' || end === 'cross') return 5;
		return side === 'end' ? 9 : 1;
	}
</script>

<div
	class="diagram"
	role="presentation"
	oncontextmenu={(e) => (menu = openAt(e))}
>
	<svg
		bind:this={svg}
		role="img"
		aria-label={described?.title || label}
		{width}
		{height}
		viewBox="0 0 {width} {height}"
	>
		{#if described?.description}<desc>{described.description}</desc>{/if}
		<defs>
			{#each ['start', 'end'] as side (side)}
				{#each ENDS as end (end)}
					<marker
						id="{uid}-{end}-{side}"
						viewBox="0 0 10 10"
						refX={tip(end, side)}
						refY="5"
						markerWidth={end === 'cross' ? 8 : 7}
						markerHeight={end === 'cross' ? 8 : 7}
						orient={side === 'end' ? 'auto' : 'auto-start-reverse'}
					>
						{#if end === 'arrow'}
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
		.stroke {
			fill: none;
			stroke: var(--color-muted);
			stroke-width: 1.5;
		}
	}
</style>
