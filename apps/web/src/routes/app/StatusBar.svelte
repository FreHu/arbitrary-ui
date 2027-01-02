<script lang="ts">
	/**
	 * Shows the status bar under the panes: the find box, filling the window with a pane, the plugins'
	 * items, and the license badge. The
	 * matches open in a list just above it, as wide as the window, so nothing covers the data.
	 */
	import IconX from '~icons/lucide/x';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { load, save } from '@arbitrary-ui/core/input/storage';
	import { statusBarItems } from '@arbitrary-ui/viewer/plugins';
	import type { RenderSettings } from '@arbitrary-ui/viewer/render/context';
	import type { DocumentFind } from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
	import DocumentFindBox from '@arbitrary-ui/viewer/render/find/DocumentFindBox.svelte';
	import FindResults from '@arbitrary-ui/viewer/render/find/FindResults.svelte';
	import MaximizeButton from '@arbitrary-ui/viewer/render/MaximizeButton.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';

	let {
		find,
		name,
		words,
		locale,
		disabled,
		findHidden = false,
		input = $bindable(),
		dragging = $bindable(false),
		filled,
		onfill,
		licensee,
		onlicense
	}: {
		/** Names the company whose valid license key the app holds; unset, there is no badge. */
		licensee?: string;
		/** Opens the settings, where the key goes. */
		onlicense: () => void;
		/** Says a pane fills the window: the button restores it. */
		filled: boolean;
		/** Fills the window with the pane last worked in, or restores it. */
		onfill: () => void;
		/** Holds the find the box drives. */
		find: DocumentFind;
		/** Names what it searches, for the box's placeholder. */
		name?: string;
		/** Sets how the matches name their fields. */
		words: Pick<RenderSettings, 'auiOptions' | 'schemaOptions' | 'format'>;
		locale?: string;
		/** No pane shows the data: there is nothing to find in. */
		disabled: boolean;
		/** Leaves the search out: what shows has nothing worth finding (the home page's tiles). */
		findHidden?: boolean;
		/** Holds the box, for Ctrl+F to go to. */
		input?: HTMLInputElement;
		/** Says whether the list's splitter is being dragged. */
		dragging?: boolean;
	} = $props();

	const KEY = 'arbitrary-ui:results-height';

	/**
	 * Holds the list of matches above the box: opened by typing or going into the box, it covers
	 * nothing, so it stays while the reader looks at the data; Esc or its button puts it away.
	 */
	let listOpen = $state(false);
	const listId = $props.id();
	/** Holds the list's height, in px. */
	let height = $state(Number(load(KEY)) || 224);
	$effect(() => save(KEY, String(Math.round(height))));
	let bar = $state<HTMLElement>();
	const listShown = $derived(listOpen && !!find.found?.hits.length);
</script>

<div
	class="bottom screen-only"
	role="search"
	onfocusin={() => (listOpen = true)}
	oninput={() => (listOpen = true)}
>
	{#if listShown}
		<Splitter
			bind:value={height}
			bind:dragging
			across
			min={96}
			max={640}
			reset={224}
			step={16}
			at={(e) => (bar?.getBoundingClientRect().top ?? innerHeight) - e.clientY}
			label={t('app.resizeResults')}
			title={t('app.resizeSplitTitle')}
		/>
		<div
			class="au-find-panel results"
			style:max-height="min({height}px, 50dvh)"
		>
			<FindResults
				{find}
				id={listId}
				{words}
				rows
			/>
			<button
				class="icon-button hide-results"
				onclick={() => (listOpen = false)}
				aria-label={t('find.hideResults')}
				{@attach tooltip(() => t('find.hideResultsTitle'))}
			>
				<IconX aria-hidden="true" />
			</button>
		</div>
	{/if}
	<footer
		bind:this={bar}
		class="au-status-bar status-bar"
	>
		<!-- Here rather than on each pane: one button, taking none of the panes' width.
		     It leads the bar, so it keeps its place with a search box beside it or without. -->
		<MaximizeButton
			maximized={filled}
			onclick={onfill}
			label={t('app.fillPane')}
			title={t('app.fillPaneTitle')}
			restoreTitle={t('app.restorePaneTitle')}
			class="icon-button"
		/>
		{#if !findHidden}
			<div class="au-status-find find">
				<DocumentFindBox
					{find}
					bind:input
					label={name
						? t('find.placeholderIn', { name })
						: t('find.placeholder')}
					count={(n) => formatCount(n, locale)}
					stoppable
					onstep={(by) => {
						listOpen = true;
						find.step(by);
					}}
					onescape={() => {
						if (listShown) listOpen = false;
						else find.query = '';
					}}
					ondown={() => {
						listOpen = true;
						// Into the list, as a menu's arrow does.
						document
							.getElementById(listId)
							?.querySelector<HTMLElement>('.au-find-current, .au-find-hit')
							?.focus();
					}}
					controls={listShown ? listId : undefined}
					{disabled}
				/>
			</div>
		{/if}
		{#each statusBarItems() as Item, i (i)}<Item />{/each}
		<!-- Only under a key: whoever sees a self-hosted copy sees whose license it runs under. -->
		{#if licensee}
			<button
				class="au-license-badge license"
				onclick={onlicense}
				{@attach tooltip(() => t('license.badgeTitle'))}
			>
				{t('license.badgeLicensed', { licensee })}
			</button>
		{/if}
	</footer>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.bottom {
			display: flex;
			flex-direction: column;
			flex-shrink: 0;
		}
		.status-bar {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			padding: 0.25rem 0.625rem;
			border-top: 1px solid var(--color-line);
			background-color: var(--color-surface);
			@media (width >= 40rem) {
				padding-inline: 1rem;
			}
			/* As tall as its buttons' 44px targets, which would else reach over the bar above. */
			@media (pointer: coarse) {
				min-height: 2.75rem;
			}
		}
		/* The first button, Maximize, stands in the rail's column, as wide as the rail's buttons and
		   centred as they are. On a phone the rail is a bar along the bottom: no column to stand in. */
		@media (width >= 48rem) {
			.status-bar > :global(button:first-child) {
				display: flex;
				width: 2.25rem;
				justify-content: center;
				/* Less the rail's border, and the bar's own padding at this width. */
				margin-left: calc((var(--rail-width) - 1px - 2.25rem) / 2 - 1rem);
			}
		}
		.license {
			flex-shrink: 0;
			margin-inline-start: auto;
			padding: 0.25rem 0.5rem;
			border-radius: var(--radius-md);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			white-space: nowrap;
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
					background-color: var(--color-subtle);
				}
			}
		}
		.find {
			width: 100%;
			/* Its field gives way to the buttons beside the box. */
			min-width: 0;
			@media (width >= 40rem) {
				width: 24rem;
			}
		}
		.results {
			position: relative;
			display: flex;
			min-height: 0;
			flex-direction: column;
			border-top: 1px solid var(--color-line);
			background-color: var(--color-surface);
		}
		.results > :global(ul) {
			flex: 1;
			padding-right: 2.5rem;
			/* At its end, the wheel stops here rather than scrolling what's around. */
			overscroll-behavior: contain;
		}
		.hide-results {
			position: absolute;
			top: 0.25rem;
			right: 0.5rem;
			/* Its reach ends at the screen's edge. */
			@media (pointer: coarse) {
				right: 0.75rem;
			}
		}
	}
</style>
