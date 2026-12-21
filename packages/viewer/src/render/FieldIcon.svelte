<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { FIELD_ICON, type FieldKind } from './field-kinds';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows the kind of value a field holds, as a small icon before its label; from the page's IconSprite.
	 * Hovered, it names the kind ("Date and time"); screen readers get the field's label and value instead.
	 * An empty field keeps the space blank, so its label lines up with the others.
	 */
	let { kind }: { kind: FieldKind | undefined } = $props();

	// The `other` kind takes the message's own `other` line, which its arguments' type doesn't list.
	const named = $derived(
		kind && t('value.fieldKind', { kind: kind as Exclude<FieldKind, 'other'> })
	);
</script>

<svg
	class="au-kind"
	data-kind={kind}
	aria-hidden="true"
	{@attach tooltip(() => named)}
>
	{#if kind}<use href="#au-icon-{FIELD_ICON[kind]}" />{/if}
</svg>
