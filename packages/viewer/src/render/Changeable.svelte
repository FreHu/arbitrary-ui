<script
	module
	lang="ts"
>
	// Shows a value, or the field it is being changed in (field-edits.svelte.ts). A snippet, not a
	// component: an object draws one for each field.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Snippet } from 'svelte';
	import type { FieldEdits } from './field-edits.svelte';
	import RenameField from './table/RenameField.svelte';

	export { changeable, changeButton };
</script>

<!-- `why` it can't be changed: then it has no button. -->
{#snippet changeable(
	edits: FieldEdits,
	id: string,
	label: string,
	value: unknown,
	why: string | undefined,
	shown: Snippet
)}
	{const edit = $derived(edits.at(id))}
	{#if edit}
		<RenameField
			{edit}
			ondone={edits.close}
		/>
	{:else}
		{@render shown()}
		{#if edits.able && why === undefined}
			{@render changeButton(label, value)}
		{/if}
	{/if}
{/snippet}

<!-- The keyboard's and a screen reader's way to change a value: it lies over the value, which shows its
     ring, and lets the pointer through to it. -->
{#snippet changeButton(label: string, value: unknown)}
	<button
		class="au-change"
		aria-label={t('value.changeValue', { name: label })}
		aria-pressed={typeof value === 'boolean' ? value : undefined}
	></button>
{/snippet}
