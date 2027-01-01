<script
	lang="ts"
	generics="M extends string"
>
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '../tooltip.svelte.ts';

	/** Shows the ways a structure is drawn as one group of buttons, the one shown pressed. */
	let {
		modes,
		mode,
		onpick
	}: {
		modes: readonly { mode: M; name: string; title: string }[];
		mode: M;
		onpick: (mode: M) => void;
	} = $props();
</script>

<div
	class="button-group"
	role="group"
	aria-label={t('common.structure')}
>
	{#each modes as m (m.mode)}
		<button
			class="mode"
			aria-pressed={mode === m.mode}
			{@attach tooltip(() => m.title)}
			onclick={() => onpick(m.mode)}
		>
			{m.name}
		</button>
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.mode {
			padding-inline: 0.625rem;
			font-size: var(--text-xs);
		}
	}
</style>
