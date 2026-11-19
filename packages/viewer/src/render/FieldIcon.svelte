<script lang="ts">
	import { FIELD_ICON, type FieldKind } from './field-kinds';

	/**
	 * Shows the kind of value a field holds, as a small icon before its label; from the page's IconSprite.
	 * An empty field keeps the space blank, so its label lines up with the others.
	 */
	let { kind }: { kind: FieldKind | undefined } = $props();
</script>

<svg
	class="au-kind"
	data-kind={kind}
	aria-hidden="true"
>
	{#if kind}<use href="#au-icon-{FIELD_ICON[kind]}" />{/if}
</svg>
