<!-- Shows what a selection bar does with what is picked, a table's rows or tiles: the host's commands on them all, Clear, and Done. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { RowCommand } from './row-commands';
	import type { RowSelection } from './selection.svelte';
	import { BUTTON } from './table-view';
	import { tooltip } from './tooltip';

	let {
		sel,
		commands
	}: {
		/** Holds what is picked, which Clear empties and Done leaves. */
		sel: RowSelection;
		/** Lists the host's commands on all the picked rows: delete them, forget them. */
		commands: readonly RowCommand[];
	} = $props();
</script>

{#each commands as c (c.label)}
	<button
		class={BUTTON}
		aria-keyshortcuts={c.key}
		use:tooltip={c.key}
		onclick={() => c.run?.()}
	>
		{c.label}
	</button>
{/each}
<button
	class={BUTTON}
	disabled={!sel.selected.size}
	onclick={() => sel.selected.clear()}
>
	{t('table.clearSelection')}
</button>
<button
	class={BUTTON}
	onclick={() => sel.setOn(false)}
>
	{t('table.doneSelecting')}
</button>
