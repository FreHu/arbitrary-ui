<script lang="ts">
	// Shows a markdown file's headings as a narrow rail of dashes, one for each heading of the top
	// level, each at its heading's place in the file, the one being read marked. Pointed at, pressed or
	// tapped, it lists every heading (HeadingList) in a popup beside it, to go to one.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { MarkdownHeading } from '@arbitrary-ui/core/infer/markdown';
	import { floating } from '../floating';
	import HeadingList from './HeadingList.svelte';

	let {
		headings,
		dashes,
		listed,
		all = listed,
		current = -1,
		title = -1,
		pathOf,
		onpick,
		label
	}: {
		headings: MarkdownHeading[];
		/** Lists the dashes: a heading, by its place in `headings`, and where it sits, from 0 (the file's start) to 1. */
		dashes: { heading: number; at: number }[];
		/** Picks which the popup lists, by their place in `headings`, with nothing typed in its filter. */
		listed: number[];
		/** Picks which its filter searches. */
		all?: number[];
		/** Holds the heading being read, by its place in `headings`. */
		current?: number;
		/** Holds the document's title, listed first. */
		title?: number;
		pathOf?: (i: number) => string | undefined;
		onpick: (i: number) => void;
		/** Says what the list is, for a screen reader. */
		label: string;
	} = $props();

	/** Marks the dash of the section being read: the last at or above the heading being read. */
	const marked = $derived.by(() => {
		let at = -1;
		for (const d of dashes) if (d.heading <= current) at = d.heading;
		return at;
	});

	let rail = $state<HTMLButtonElement>();
	/** Holds where the popup opens, while it is open. */
	let open = $state<{ x: number; y: number }>();
	/** Holds the heading of the dash nearest the mouse on the rail, by its place in `headings`. */
	let pointed = $state<number>();
	let timer = 0;

	const rem = () =>
		parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

	/** Finds the heading of the dash nearest the height `y` on the screen, as the rail lays them out. */
	function dashAt(y: number) {
		if (!rail || !dashes.length) return undefined;
		const r = rail.getBoundingClientRect();
		// Inside 0.5rem at either end, as the dashes' `top` places them.
		const inset = 0.5 * rem();
		const at = (y - r.top - inset) / Math.max(1, r.height - 2 * inset);
		let near = dashes[0];
		for (const d of dashes)
			if (Math.abs(d.at - at) < Math.abs(near.at - at)) near = d;
		return near.heading;
	}

	/** Sets the popup's width, in rem: the list's entries wrap within it. */
	const WIDTH = 18;
	/** Sets the popup's tallest, in rem, which it opens around the pointer by. */
	const HEIGHT = 32;
	/** Opens the list beside the rail, its middle at the height `y`, or from the rail's top. */
	function show(y?: number) {
		clearTimeout(timer);
		if (open || !rail) return;
		const r = rail.getBoundingClientRect();
		// Beside the rail, on the side with room: the rail sits at the page's end.
		const x = r.left - WIDTH * rem() - 4;
		const tall = Math.min(innerHeight * 0.7, HEIGHT * rem());
		open = {
			x: x < 8 ? r.right + 4 : x,
			y: y === undefined ? r.top : Math.max(8, y - tall / 2)
		};
	}
	/** Closes the popup a moment after the pointer leaves: it may be on its way into it. */
	function leave() {
		clearTimeout(timer);
		timer = window.setTimeout(() => (open = undefined), 300);
	}
	const close = () => {
		clearTimeout(timer);
		open = undefined;
	};
	$effect(() => () => clearTimeout(timer));
</script>

<button
	bind:this={rail}
	type="button"
	class="au-heading-rail rail"
	aria-label={label}
	aria-expanded={!!open}
	title={t('document.railHint')}
	onclick={(e) => {
		// The mouse goes to the heading of the dash it points at, as a mark on a scroll bar does; a
		// key or a finger, which point at none, opens the list.
		if (
			e instanceof PointerEvent
			&& e.pointerType === 'mouse'
			&& pointed !== undefined
		) {
			close();
			onpick(pointed);
		} else if (open) close();
		else show();
	}}
	onpointermove={(e) => {
		if (e.pointerType !== 'mouse') return;
		pointed = dashAt(e.clientY);
		show(e.clientY);
	}}
	onpointerleave={(e) => {
		if (e.pointerType !== 'mouse') return;
		pointed = undefined;
		leave();
	}}
>
	{#each dashes as d (d.heading)}
		<span
			class={[
				'au-heading-dash dash',
				{ current: d.heading === marked, pointed: d.heading === pointed }
			]}
			style:--at={d.at}
		></span>
	{/each}
</button>
{#if open}
	<div
		class="au-heading-popup popup"
		role="dialog"
		aria-label={label}
		tabindex="-1"
		style:width="{WIDTH}rem"
		{@attach floating(() => ({
			x: open!.x,
			y: open!.y,
			onclose: close,
			anchor: rail,
			focus: '.au-heading-entry.current, .au-heading-entry',
			focusOnlyFromKeyboard: true
		}))}
		onpointerenter={() => clearTimeout(timer)}
		onpointerleave={(e) => {
			if (e.pointerType === 'mouse') leave();
		}}
	>
		<HeadingList
			{headings}
			{listed}
			{all}
			{current}
			{pointed}
			{title}
			{pathOf}
			onpick={(i) => {
				close();
				onpick(i);
			}}
			{label}
		/>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* As tall as what holds it. */
		.rail {
			position: relative;
			display: block;
			width: 1.5rem;
			height: 100%;
			min-height: 4rem;
			padding: 0;
			border: none;
			background: none;
			cursor: pointer;
			&:focus-visible {
				outline: 2px solid var(--color-focus);
				outline-offset: -2px;
				border-radius: var(--radius-sm);
			}
		}
		.dash {
			position: absolute;
			right: 0.25rem;
			width: 0.75rem;
			height: 2px;
			/* Inside 0.5rem at either end, so the first and last show whole. */
			top: calc(0.5rem - 1px + (100% - 1rem) * var(--at));
			border-radius: 1px;
			background: var(--color-ink-soft);
			opacity: 0.6;
			&.current {
				width: 1rem;
				background: var(--color-accent-solid);
				opacity: 1;
			}
		}
		.rail:hover .dash:not(.current) {
			opacity: 1;
		}
		/* The one a click goes to. */
		.dash.pointed {
			width: 1rem;
			background: var(--color-ink);
			opacity: 1;
		}
		.popup {
			display: flex;
			max-height: min(70vh, 32rem);
			flex-direction: column;
			padding: 0.5rem;
			/* Opened with the mouse it takes the keyboard itself (floating.ts), which needs no ring. */
			&:focus {
				outline: none;
			}
		}
	}
</style>
