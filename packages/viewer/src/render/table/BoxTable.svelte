<script lang="ts">
	import { onMount } from 'svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { Unnested } from '@arbitrary-ui/core/infer/unnest';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import ChartCloseButton from '../charts/ChartCloseButton.svelte';
	import Value from '../Value.svelte';
	import { settings } from '../context';

	/**
	 * Shows the objects a box of the diagram stands for as the preview would show a list of them: a table
	 * with its charts, filters and column menus. A modal in the top layer, over the diagram; Esc closes it.
	 */
	let {
		name,
		found,
		path,
		onclose
	}: {
		/** Names the box: the key that leads to it. */
		name: string;
		/** Holds its objects, as rows saying what each sits under, with where each came from. */
		found: Unnested;
		/** Holds where the list of them sits, as written in an option, so the options for `$.orders[]` reach the table. */
		path: Path;
		onclose: () => void;
	} = $props();

	const s = settings();
	const heading = $props.id();
	const title = $derived(
		t('structure.tableTitle', {
			name,
			count: found.rows.length,
			n: formatCount(found.rows.length, s.format.locale)
		})
	);
	let dialog = $state<HTMLDialogElement>();
	onMount(() => dialog?.showModal());
</script>

<dialog
	bind:this={dialog}
	class="au-box-table modal box-table"
	aria-labelledby={heading}
	{onclose}
>
	<header>
		<h2 id={heading}>{title}</h2>
		<ChartCloseButton
			{title}
			onclose={() => dialog?.close()}
		/>
	</header>
	<Value
		value={found.rows}
		from={found}
		{path}
	/>
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.box-table {
			width: min(80rem, calc(100vw - 2rem));
			max-height: calc(100vh - 2rem);
			padding: 1rem;
			overflow: auto;
		}
		header {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 1rem;
			margin-bottom: 0.75rem;
		}
		h2 {
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
			font-weight: 600;
		}
	}
</style>
