<script lang="ts">
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import {
		markdownHeadings,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { headingIndexAt } from '@arbitrary-ui/core/infer/markdown/markdown-sections';
	import HeadingList from './HeadingList.svelte';
	import type { Reveal } from '../context';

	/**
	 * Shows the outline pane on a markdown file: its headings, every level, the one the reveal (the
	 * editor's cursor) is under marked, a click going to one. What the document holds is text, so
	 * its keys and values (`blocks`) would tell a reader nothing.
	 */
	let {
		doc,
		reveal,
		markPaths = false,
		ongo
	}: {
		doc: MarkdownDoc;
		reveal?: Reveal;
		/** A heading carries its path, for Alt+click to find it in the text. */
		markPaths?: boolean;
		/** Goes to a heading's element, by its path, where the host shows the document. */
		ongo?: (path: Path) => void;
	} = $props();

	const headings = $derived(markdownHeadings(doc));
	const every = $derived(headings.map((_, i) => i));
	/** Holds the heading last clicked or revealed. */
	let current = $derived(reveal ? headingIndexAt(doc, reveal.path) : -1);

	const pathOf = (i: number): Path => [
		'blocks',
		headings[i].block,
		'text',
		headings[i].part
	];
</script>

<div class="au-markdown-outline pane">
	{#if headings.length}
		<HeadingList
			{headings}
			listed={every}
			{current}
			filterable
			pathOf={markPaths ? (i) => stringify(pathOf(i)) : undefined}
			onpick={(i) => {
				current = i;
				ongo?.(pathOf(i));
			}}
			label={t('app.paneOutline')}
		/>
	{:else}
		<p class="none">{t('document.noHeadings')}</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.pane {
			display: flex;
			height: 100%;
			min-height: 0;
			flex-direction: column;
			padding: 0.5rem;
			:global(.au-heading-list) {
				flex: 1 1 0%;
				font-size: var(--text-sm);
				line-height: var(--text-sm--line-height);
			}
		}
		.none {
			color: var(--color-muted);
		}
	}
</style>
