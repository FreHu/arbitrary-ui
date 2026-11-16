<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t as appWords } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import ContextMenu from '@arbitrary-ui/viewer/render/ContextMenu.svelte';
	import { downloadFile } from '@arbitrary-ui/viewer/render/download';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import IconCopy from '~icons/lucide/copy';
	import IconDownload from '~icons/lucide/download';
	import { t } from './i18n/index';
	import { svgFile } from './svg-file';

	/**
	 * A drawn diagram's frame: its SVG, the arrowheads its lines end in (`url(#{uid}-arrow-end)`),
	 * the look every diagram shares, and the right-click menu with the diagram's own lines above
	 * showing its code and taking it along as SVG. The diagram draws inside; until `svg` is bound
	 * there's nothing to measure its text against, so it draws nothing.
	 */
	let {
		svg = $bindable(),
		uid,
		label,
		width,
		height,
		file,
		items = () => [],
		children
	}: {
		svg?: SVGSVGElement;
		/** Starts the arrowheads' ids, unique on the page. */
		uid: string;
		/** What it is, for screen readers. */
		label: string;
		width: number;
		height: number;
		/** The name a download gets: `flowchart.svg`. */
		file: string;
		/** The diagram's own menu lines. */
		items?: () => MenuItem[];
		children: Snippet;
	} = $props();

	let codeShown = $state(false);
	let menu = $state<{ x: number; y: number }>();

	/** The block's code, under the diagram while the reader asks for it (the figure hides it otherwise). */
	$effect(() => {
		svg?.closest('figure')?.toggleAttribute('data-drawn', !codeShown);
	});

	const menuItems = (): MenuItem[] => [
		...items(),
		{
			label: t('diagrams.showCode'),
			checked: codeShown,
			keepOpen: true,
			onclick: () => (codeShown = !codeShown)
		},
		{ separator: true },
		{
			label: 'SVG',
			options: [
				{
					label: appWords('common.copy'),
					icon: IconCopy,
					onclick: () => svg && void copyText(svgFile(svg), svg)
				},
				{
					label: appWords('menu.download'),
					icon: IconDownload,
					onclick: () =>
						svg && downloadFile(file, svgFile(svg), 'image/svg+xml')
				}
			]
		}
	];

	/** The ends a line can have, at its start and at its end. */
	const ENDS = ['arrow', 'open', 'circle', 'cross'] as const;

	/** Where an end meets its line: a head's point at the line's end, a mark on it centred. */
	function tip(end: (typeof ENDS)[number], side: string): number {
		if (end === 'circle' || end === 'cross') return 5;
		return side === 'end' ? 9 : 1;
	}
</script>

<div
	class="diagram"
	role="presentation"
	oncontextmenu={(e) => {
		e.preventDefault();
		menu = { x: e.clientX, y: e.clientY };
	}}
>
	<svg
		bind:this={svg}
		role="img"
		aria-label={label}
		{width}
		{height}
		viewBox="0 0 {width} {height}"
	>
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
{#if menu}
	<ContextMenu
		x={menu.x}
		y={menu.y}
		items={menuItems()}
		onclose={() => (menu = undefined)}
	/>
{/if}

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
		/* What each diagram draws inside: its own components' elements, styled alike here. */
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
			/* A state diagram's start and end, a fork's bar. */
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
