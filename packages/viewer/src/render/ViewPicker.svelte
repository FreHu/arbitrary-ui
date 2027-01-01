<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { DOCUMENT_VIEWS, VIEW_LABEL, type DocumentView } from './views';

	/** Picks how a host without panes shows the document: preview, outline or structure. */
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
</script>

<!-- As wide as its longest name, whichever is picked: the buttons beside it stay where they are. -->
<span class="picker">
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
	}
</style>
