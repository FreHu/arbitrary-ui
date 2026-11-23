<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { hiddenText } from './HiddenText.svelte';
	import { fold } from '@arbitrary-ui/core/infer/fold';
	import type { MarkdownHeading } from '@arbitrary-ui/core/infer/markdown';
	import { tick } from 'svelte';
	import { inBackground } from './in-background';

	/**
	 * Shows a markdown file's headings as a list to go to, indented by level, the one being read marked,
	 * with a box that filters them by their words for a long document.
	 */
	let {
		headings,
		listed,
		all = listed,
		current = -1,
		title = -1,
		filterable = false,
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
		filterable?: boolean;
		/** Gives its `data-path`, for Alt+click to find it in the text. */
		pathOf?: (i: number) => string | undefined;
		onpick: (i: number) => void;
		/** Says what the list is, for a screen reader. */
		label: string;
	} = $props();

	let query = $state('');
	const folded = $derived(fold(query.trim()));
	const rows = $derived(
		folded ? all.filter((i) => fold(headings[i].text).includes(folded)) : listed
	);
	const top = $derived(
		Math.min(...all.filter((i) => i !== title).map((i) => headings[i].level))
	);

	let list = $state<HTMLElement>();
	// The entry being read stays in view in the list, which scrolls on its own: scrollIntoView
	// would scroll the page too.
	$effect(() => {
		const at = current;
		void rows;
		inBackground(
			tick().then(() => {
				if (!list) return;
				const el = list.querySelector<HTMLElement>(`[data-heading="${at}"]`);
				if (!el) {
					list.scrollTop = 0;
					return;
				}
				const box = list.getBoundingClientRect();
				const r = el.getBoundingClientRect();
				if (r.top < box.top) list.scrollTop -= box.top - r.top;
				else if (r.bottom > box.bottom) list.scrollTop += r.bottom - box.bottom;
			})
		);
	});
</script>

{#if filterable}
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
		{@const h = headings[i]}
		<li style:--depth={i === title ? 0 : h.level - top}>
			<button
				class="au-heading-entry entry"
				class:current={i === current}
				aria-current={i === current ? 'location' : undefined}
				data-heading={i}
				data-path={pathOf?.(i)}
				title={h.text.length > 60 ? h.text : undefined}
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
