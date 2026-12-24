<script
	module
	lang="ts"
>
	import {
		load as loadSetting,
		save as saveSetting
	} from '@arbitrary-ui/core/input/storage';

	const HINT_KEY = 'arbitrary-ui:diagram-zoom-hint';
	/** Remembers that the reader zoomed a diagram's pane once: the hint that says how goes for good. */
	const hint = $state({ seen: loadSetting(HINT_KEY) === 'seen' });
	function hintSeen() {
		if (hint.seen) return;
		hint.seen = true;
		saveSetting(HINT_KEY, 'seen');
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from '../clipboard';
	import { downloadFile } from '../download';
	import { openAt, takeAlong, type MenuItem } from '../menu';
	import PointerMenu from '../PointerMenu.svelte';
	import MaximizeButton from '../MaximizeButton.svelte';
	import {
		makeMaximizable,
		restoreOnEscape,
		toggleOnShortcut
	} from '../maximize.svelte.ts';
	import { svgFile } from '../charts/svg-file';
	import Minimap from './Minimap.svelte';
	import { MIN_FIT, PanZoom } from './pan-zoom.svelte';
	import ZoomBar from './ZoomBar.svelte';
	import { chordText } from '../key-list';

	/**
	 * Frames a drawn diagram (a flow from data, a Mermaid chart): its SVG, the ends its lines can have
	 * (`url(#{uid}-arrow-end)`), the look every diagram shares, and the right-click menu, the
	 * diagram's own lines above taking it along as SVG. The diagram draws inside; until `svg` is bound
	 * there's nothing to measure its text against, so it draws nothing.
	 *
	 * One too wide for its column to be read there gets a pane in the page instead of shrinking: it
	 * pans and zooms (pan-zoom.svelte.ts), and can fill the window.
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

	// A diagram the column shows at a size that can be read stays in it, shrunk if need be. A wider
	// one is shown in a pane at that size, moved and zoomed as a whole.
	let column = $state(0);
	let innerHeight = $state(0);
	let maximized = $state(false);
	// Filling the window, the frame is as wide as the window: it keeps its pane there.
	const paned = $derived(maximized || (column > 0 && width * MIN_FIT > column));
	/** Keeps this much room above and below the diagram in its pane: the buttons sit there. */
	const BAND = 44;
	// Starts at its left, and at its top unless it's shorter than the pane: then in the middle.
	const view = new PanZoom(
		() => ({ width, height }),
		(scale, r) => ({
			dx: 16,
			dy: Math.max(16, (r.height - height * scale) / 2)
		})
	);
	/** Holds what fills the window: the pane, its buttons and minimap. */
	let frame = $state<HTMLElement>();
	let shown: ReturnType<typeof makeMaximizable> | undefined;
	$effect(() => {
		if (!paned || !frame) return;
		const m = makeMaximizable(frame, false);
		shown = m;
		return () => {
			m.update(false);
			m.destroy();
			shown = undefined;
			maximized = false;
		};
	});
	function setMaximized(on: boolean) {
		maximized = on;
		shown?.update(on);
		view.moved = false;
		frame?.querySelector<HTMLElement>('.fill')?.focus();
	}
	/**
	 * Sets the pane's height: most of the window at most, less where the diagram is shorter at the
	 * floor, with room for the buttons below it.
	 */
	const paneHeight = $derived(
		Math.min(
			Math.round(innerHeight * 0.7),
			Math.ceil(height * MIN_FIT + 2 * BAND)
		)
	);
	// Fits it when it gets a pane, and again while the reader hasn't moved it: the pane resized
	// (the column, the window, filling the window).
	$effect(() => {
		if (!paned) return;
		void [view.paneWidth, view.paneHeight, width, height];
		if (!view.moved) requestAnimationFrame(view.fit);
	});

	/** Zooms at the pointer with Ctrl or ⌘ held, which a trackpad's pinch sends too; the plain wheel scrolls the page. */
	function onwheel(e: WheelEvent) {
		if (!paned || !(e.ctrlKey || e.metaKey)) return;
		view.wheel(e);
		hintSeen();
	}
	function onpointerdown(e: PointerEvent) {
		if (!paned || e.button !== 0 || e.altKey) return;
		if ((e.target as Element).closest('button, a')) return;
		view.grab(e);
	}
	function onpointermove(e: PointerEvent) {
		view.follow(e);
		if (view.pinching) hintSeen();
	}
	function onkeydown(e: KeyboardEvent) {
		if (paned) view.key(e);
	}

	/**
	 * Fills the minimap with a copy of the drawing, and copies it again when the drawing changes. A
	 * copy, not a `<use>` of it: the page's styles don't reach what a `<use>` shows, which then
	 * draws black. Its text is left out: too small to read there, and the browser's search would
	 * find each word twice.
	 */
	function copyDrawing(into: SVGGElement) {
		const from = svg?.querySelector<SVGGElement>(':scope > g.look');
		if (!from) return;
		let queued = 0;
		const copy = () => {
			queued = 0;
			const c = from.cloneNode(true) as SVGGElement;
			for (const el of c.querySelectorAll('text, foreignObject')) el.remove();
			for (const el of [c, ...c.querySelectorAll('[id]')])
				el.removeAttribute('id');
			into.replaceChildren(c);
		};
		copy();
		const changed = new MutationObserver(() => {
			queued ||= requestAnimationFrame(copy);
		});
		changed.observe(from, {
			subtree: true,
			childList: true,
			attributes: true,
			characterData: true
		});
		return () => {
			changed.disconnect();
			cancelAnimationFrame(queued);
		};
	}
</script>

<svelte:window
	bind:innerHeight
	onkeydown={(e) => {
		if (!paned) return;
		if (maximized) restoreOnEscape(e, frame, () => setMaximized(false));
		toggleOnShortcut(e, frame, () => setMaximized(!maximized));
	}}
/>

<!-- Paned, the pane takes the keyboard to move and zoom the diagram. Unpaned, these are plain boxes
     around the SVG, so it shows as it always did. -->
<div
	bind:this={frame}
	bind:clientWidth={column}
	class={['au-diagram diagram', { paned }]}
	role="presentation"
	oncontextmenu={(e) => (menu = openAt(e))}
>
	<!-- Paned, it takes the arrow keys to move the diagram, as the structure view's drawing does: an
	     application, which Svelte doesn't count as interactive. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		bind:this={view.pane}
		bind:clientWidth={view.paneWidth}
		bind:clientHeight={view.paneHeight}
		class="pane"
		style:height={paned && !maximized ? `${paneHeight}px` : undefined}
		role={paned ? 'application' : undefined}
		tabindex={paned ? 0 : undefined}
		aria-label={paned ? t('chart.diagramPane') : undefined}
		{onwheel}
		{onpointerdown}
		{onpointermove}
		onpointerup={view.release}
		onpointercancel={view.release}
		{onkeydown}
	>
		<div
			class="drawing"
			style:transform={paned
				? `translate(${view.dx}px, ${view.dy}px) scale(${view.scale})`
				: undefined}
			style:width={paned ? `${width}px` : undefined}
			style:height={paned ? `${height}px` : undefined}
		>
			{@render drawing()}
		</div>
	</div>
	{#if paned}
		{#if view.overflowing}
			<!-- The pane's keys and buttons do it by keyboard. -->
			<Minimap
				{view}
				{width}
				{height}
				class="au-diagram-map"
			>
				{#snippet children(mapScale)}
					<g
						transform="scale({mapScale})"
						{@attach copyDrawing}
					/>
				{/snippet}
			</Minimap>
		{/if}
		<ZoomBar {view}>
			{#snippet before()}
				{#if !hint.seen}
					<span
						class="hint keys-only"
						aria-hidden="true"
					>
						{t('chart.zoomHint', { key: chordText('Ctrl') })}
					</span>
				{/if}
			{/snippet}
			{#snippet after()}
				<MaximizeButton
					class="zoom-button fill"
					{maximized}
					onclick={() => setMaximized(!maximized)}
				/>
			{/snippet}
		</ZoomBar>
	{/if}
</div>
<PointerMenu
	bind:at={menu}
	items={menuItems}
/>

{#snippet drawing()}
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
		<g class="look">{@render children()}</g>
	</svg>
{/snippet}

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
		/* Too wide for the column: a pane the diagram moves in at its own size. */
		.paned {
			position: relative;
			overflow: hidden;
			& .pane {
				position: relative;
				overflow: hidden;
				border: 1px solid var(--color-line);
				border-radius: var(--radius-md);
				cursor: grab;
				user-select: none;
				/* A finger's swipe up or down scrolls the page; across, or two fingers, move the diagram. */
				touch-action: pan-y;
				&:active {
					cursor: grabbing;
				}
				&:focus-visible {
					outline: 2px solid var(--color-accent);
					outline-offset: -2px;
				}
			}
			& .drawing {
				position: absolute;
				top: 0;
				left: 0;
				transform-origin: top left;
			}
			& svg {
				max-width: none;
				margin: 0;
			}
		}
		:global(.au-maximized) > .paned {
			height: 100%;
			& .pane {
				height: 100%;
			}
		}
		/* Before the buttons, until the reader first zooms. */
		.hint {
			align-self: center;
			margin-right: 0.25rem;
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-md);
			background-color: color-mix(
				in oklab,
				var(--color-surface) 90%,
				transparent
			);
			font-size: var(--text-xs);
			color: var(--color-muted);
			pointer-events: none;
			/* A phone has no wheel: two fingers zoom there. */
			@media (hover: none) {
				display: none;
			}
		}
		/* Styles alike what each diagram draws inside: its own components' elements. On the group that
		   holds them, which the minimap copies with them. */
		.look :global {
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
