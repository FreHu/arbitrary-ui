<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconOutline from '~icons/lucide/list-tree';
	import IconPreview from '~icons/lucide/eye';
	import IconStructure from '~icons/lucide/workflow';
	import { tooltip } from './tooltip.svelte.ts';
	import { DOCUMENT_VIEWS, VIEW_LABEL, type DocumentView } from './views';

	/**
	 * Picks how a host without panes shows the document: preview, outline or structure. In a line too narrow for its
	 * names, where the host makes it a container called `view-line`, it shows the view's icon alone.
	 */
	let {
		view = $bindable(),
		views = DOCUMENT_VIEWS,
		class: selectClass = ''
	}: {
		view: DocumentView;
		/** Lists the views to pick from. */
		views?: readonly DocumentView[];
		/** Sets the select's classes, to match the host's other buttons. */
		class?: string;
	} = $props();

	const ICONS = {
		preview: IconPreview,
		outline: IconOutline,
		structure: IconStructure
	};
	const Icon = $derived(ICONS[view]);
</script>

<!-- As wide as its longest name, whichever is picked: the buttons beside it stay where they are. -->
<span
	class="picker"
	{@attach tooltip(() => t(VIEW_LABEL[view]))}
>
	<select
		bind:value={view}
		class={selectClass}
		aria-label={t('common.showAs')}
	>
		{#each views as v (v)}
			<option value={v}>{t(VIEW_LABEL[v])}</option>
		{/each}
	</select>
	{#each views as v (v)}
		<select
			class="{selectClass} width"
			aria-hidden="true"
			tabindex="-1"
			disabled
		>
			<option>{t(VIEW_LABEL[v])}</option>
		</select>
	{/each}
	<span
		class="shown"
		aria-hidden="true"
	>
		<Icon />
	</span>
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.picker {
			display: inline-grid;
			& > * {
				grid-area: 1 / 1;
			}
		}
		.width {
			visibility: hidden;
		}
		.shown {
			display: none;
			place-items: center;
			pointer-events: none;
			color: var(--color-ink-soft);
			& > :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		@container view-line (width < 24rem) {
			.shown {
				display: grid;
			}
			.width {
				display: none;
			}
			select {
				width: 1.625rem;
				padding-inline: 0;
				overflow: hidden;
				/* The icon over it stands for its name; the list it opens keeps its words. */
				font-size: 0;
				&::picker-icon {
					display: none;
				}
			}
			option {
				font-size: var(--text-xs);
			}
		}
	}
</style>
