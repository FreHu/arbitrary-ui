<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { hiddenText } from '../HiddenText.svelte';
	import { headingRows, topLevel } from './markdown-contents';
	import type { MarkdownHeading } from '@arbitrary-ui/core/infer/markdown';
	import { tick } from 'svelte';
	import { inBackground } from '../in-background';
	import { whenCut } from '../tooltip.svelte.ts';

	/**
	 * Shows a markdown file's headings as a list to go to, indented by level, the one being read marked,
	 * with a box that filters them by their words once they don't fit.
	 */
	let {
		headings,
		listed,
		all = listed,
		current = -1,
		pointed,
		title = -1,
		pathOf,
		onpick,
		label
	}: {
		headings: MarkdownHeading[];
		/** Picks which to list, by their place in `headings`, with nothing typed in the box. */
		listed: number[];
		/** Picks which the box filters, by their place in `headings`. */
		all?: number[];
		/** Holds the document's title, by its place in `headings`: listed first, at the top level's indent. */
		title?: number;
		/** Holds the one marked as being read, by its place in `headings`. */
		current?: number;
		/** Holds the one pointed at from elsewhere (a dash on HeadingRail): marked, and kept in the list's middle. */
		pointed?: number;
		/** Gives its `data-path`, for Alt+click to find it in the text. */
		pathOf?: (i: number) => string | undefined;
		onpick: (i: number) => void;
		/** Says what the list is, for a screen reader. */
		label: string;
	} = $props();

	let query = $state('');
	const rows = $derived(headingRows(headings, listed, all, query));
	const top = $derived(topLevel(headings, all, title));

	let list = $state<HTMLElement>();
	/**
	 * Tells whether the list, nothing typed, is longer than its room, so it scrolls: only then is the
	 * filter box there. Kept while something is typed, as what it filters to fits.
	 */
	let overflows = $state(false);
	const measure = () => {
		if (list && !query) overflows = list.scrollHeight > list.clientHeight + 1;
	};
	// Measured as the room changes (a pane resized, the folded list opened) and as the entries do.
	$effect(() => {
		if (!list) return;
		const seen = new ResizeObserver(measure);
		seen.observe(list);
		return () => seen.disconnect();
	});
	$effect(() => {
		void rows;
		inBackground(tick().then(measure));
	});
	// The entry being read stays in view in the list, which scrolls on its own: scrollIntoView
	// would scroll the page too. One pointed at from elsewhere sits in the list's middle instead.
	$effect(() => {
		const at = pointed ?? current;
		const middle = pointed !== undefined;
		void rows;
		inBackground(
			// A frame after the update: a list just opened in a popup is laid out only then.
			tick()
				.then(() => new Promise(requestAnimationFrame))
				.then(() => {
					if (!list) return;
					const el = list.querySelector<HTMLElement>(`[data-heading="${at}"]`);
					if (!el) {
						list.scrollTop = 0;
						return;
					}
					const box = list.getBoundingClientRect();
					const r = el.getBoundingClientRect();
					if (middle)
						list.scrollTop += r.top + r.height / 2 - (box.top + box.height / 2);
					else if (r.top < box.top) list.scrollTop -= box.top - r.top;
					else if (r.bottom > box.bottom)
						list.scrollTop += r.bottom - box.bottom;
				})
		);
	});
</script>

{#if overflows || query}
	<input
		type="search"
		class="form-control filter"
		placeholder={t('document.filterHeadings')}
		aria-label={t('document.filterHeadings')}
		bind:value={query}
	/>
{/if}
<ol
	bind:this={list}
	class="au-heading-list list"
	aria-label={label}
>
	{#each rows as i (i)}
		{const h = $derived(headings[i])}
		<li style:--depth={i === title ? 0 : h.level - top}>
			<button
				class={[
					'au-heading-entry entry',
					{ current: i === current, pointed: i === pointed }
				]}
				aria-current={i === current ? 'location' : undefined}
				data-heading={i}
				data-path={pathOf?.(i)}
				{@attach whenCut()}
				onclick={() => onpick(i)}
			>
				{@render hiddenText(h.text)}
			</button>
		</li>
	{:else}
		<li class="none">{t('document.noHeadingMatches')}</li>
	{/each}
</ol>

<style>
	@layer reset, base, components;
	@layer components {
		.filter {
			margin-bottom: 0.375rem;
			width: 100%;
			font-size: var(--text-xs);
		}
		.list {
			min-height: 0;
			overflow-y: auto;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		li {
			padding-left: calc(var(--depth, 0) * 0.75rem);
		}
		.entry {
			/* Two lines at most: a log's headings differ at their ends. */
			display: -webkit-box;
			width: 100%;
			overflow: hidden;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			min-height: 1.5rem;
			border-left: 2px solid var(--color-line);
			padding: 0.25rem 0.5rem;
			text-align: left;
			overflow-wrap: anywhere;
			color: var(--color-muted);
			&.current {
				border-left-color: var(--color-accent-solid);
				font-weight: 600;
				color: var(--color-ink);
			}
			/* Pointed at on the rail: where a click there goes. */
			&.pointed {
				background-color: var(--color-subtle);
				color: var(--color-ink);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
					color: var(--color-ink);
				}
			}
		}
		.none {
			padding: 0.1875rem 0.5rem;
			color: var(--color-muted);
		}
	}
</style>
