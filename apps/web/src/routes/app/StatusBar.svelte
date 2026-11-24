<script lang="ts">
	/**
	 * Shows the status bar under the panes: the find box, the plugins' items, and What's new. The
	 * matches open in a list just above it, as wide as the window, so nothing covers the data.
	 */
	import IconX from '~icons/lucide/x';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { load, save } from '@arbitrary-ui/core/input/storage';
	import { statusBarItems } from '@arbitrary-ui/viewer/plugins';
	import type { RenderSettings } from '@arbitrary-ui/viewer/render/context';
	import type { DocumentFind } from '@arbitrary-ui/viewer/render/document-find.svelte.ts';
	import FindBox from '@arbitrary-ui/viewer/render/FindBox.svelte';
	import FindResults from '@arbitrary-ui/viewer/render/FindResults.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import changelogText from '../../../../../CHANGELOG.md?raw';
	import ChangelogButton from '#web/changelog/ChangelogButton.svelte';
	import { parseChangelog } from '#web/changelog/changelog.ts';

	let {
		find,
		name,
		words,
		locale,
		disabled,
		input = $bindable(),
		dragging = $bindable(false)
	}: {
		/** Holds the find the box drives. */
		find: DocumentFind;
		/** Names what it searches, for the box's placeholder. */
		name?: string;
		/** Sets how the matches name their fields. */
		words: Pick<RenderSettings, 'hints' | 'schemaHints' | 'format'>;
		locale?: string;
		/** No pane shows the data: there is nothing to find in. */
		disabled: boolean;
		/** Holds the box, for Ctrl+F to go to. */
		input?: HTMLInputElement;
		/** Says whether the list's splitter is being dragged. */
		dragging?: boolean;
	} = $props();

	const changelog = parseChangelog(changelogText);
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
				use:tooltip={t('find.hideResultsTitle')}
			>
				<IconX aria-hidden="true" />
			</button>
		</div>
	{/if}
	<footer
		bind:this={bar}
		class="au-status-bar status-bar"
	>
		<div class="au-status-find find">
			<FindBox
				bind:query={find.query}
				bind:regex={find.regex}
				bind:input
				label={name ? t('find.placeholderIn', { name }) : t('find.placeholder')}
				status={find.status((n) => formatCount(n, locale))}
				busy={find.searching}
				onstop={() => find.stopSearch()}
				problem={find.problem}
				canStep={!!find.found?.paths.length}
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
		{#each statusBarItems() as Item, i (i)}<Item />{/each}
		<ChangelogButton entries={changelog} />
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
		}
		.find {
			width: 100%;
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
		}
	}
</style>
