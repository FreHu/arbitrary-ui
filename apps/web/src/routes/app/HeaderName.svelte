<script lang="ts">
	/**
	 * Shows, in the top bar, where what shows sits: the folders above it, each a click from showing in
	 * Files, or else the open document's name. Left and Right move between its folders, Home and End to the ends.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { arrowsBetweenButtons } from '@arbitrary-ui/viewer/render/tab-keys';
	import {
		tooltip,
		whenCut
	} from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import type { Folders, TrailStep } from './folders.svelte.ts';
	import IconHouse from '~icons/lucide/house';
	import './top-bar.css';

	let {
		folders,
		trail,
		name,
		path,
		id
	}: {
		folders: Folders;
		/** Sets the path's id: the top bar's is `trail`; the Files pane's own has none. */
		id?: string;
		/** Lists the steps of the path: where Files is, or where the open document sits. */
		trail: readonly TrailStep[];
		/** Names what shows, when no folder does. */
		name?: string;
		/** Holds the open file's path in its folder, for the tooltip. */
		path?: string;
	} = $props();
</script>

<!-- The icon alone shortens the path; its name stays for a screen reader, and shows on hover. -->
{#snippet label(step: TrailStep)}
	{#if step.home}
		<IconHouse
			class="line-icon"
			aria-hidden="true"
		/>
		<span class="sr-only">{step.name}</span>
	{:else}
		{step.name}
	{/if}
{/snippet}

{#if trail.length}
	<nav
		{id}
		class="trail"
		{@attach arrowsBetweenButtons}
		aria-label={t('app.folderPath')}
	>
		<ol>
			{#each trail as step, i (i)}
				<li>
					{#if step.folder}
						{const to = $derived(step.folder)}
						<button
							class={['link', { here: step.here, reach: step.home }]}
							{@attach tooltip(() =>
								step.here ? t('app.filesHere') : step.home && step.name
							)}
							onclick={() => folders.show(to.id, to.dir)}
						>
							{@render label(step)}
						</button>
					{:else}
						<span
							aria-current="page"
							{@attach path === step.name
								? whenCut()
								: tooltip(() => (step.home ? step.name : path))}
						>
							{@render label(step)}
						</span>
					{/if}
				</li>
			{/each}
		</ol>
	</nav>
{:else if name}
	<span
		class="top-bar-text file-name"
		{@attach path === name ? whenCut() : tooltip(() => path)}
	>
		{name}
	</span>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.file-name {
			color: var(--color-muted);
		}
		.trail {
			min-width: 0;
			overflow: hidden;
			& ol {
				display: flex;
				align-items: center;
				min-width: 0;
			}
			/* The folders give way first, so what shows keeps its name longest. */
			& li {
				display: flex;
				flex-shrink: 4;
				min-width: 0;
				white-space: nowrap;
				&:last-child {
					flex-shrink: 1;
				}
			}
			& li + li::before {
				content: '›';
				padding-inline: 0.375rem;
				color: var(--color-muted);
			}
			& .link,
			& [aria-current] {
				overflow: hidden;
				text-overflow: ellipsis;
			}
			& .link {
				color: var(--color-muted);
			}
			/* Home's area under a finger reaches past the icon, up to the next step. */
			& .reach {
				overflow: visible;
			}
			@media (pointer: coarse) {
				overflow: clip visible;
				margin-inline-start: -0.875rem;
				padding-inline-start: 0.875rem;
			}
			/* The folder Files shows, beside the document. */
			& .link.here {
				color: var(--color-ink-soft);
				text-decoration: underline;
				text-decoration-color: var(--color-accent-solid);
				text-decoration-thickness: 2px;
				text-underline-offset: 0.3em;
			}
		}
	}
</style>
