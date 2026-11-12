<script lang="ts">
	// A sidebar section whose heading folds it away; it stays folded on the next visit.
	import { untrack, type Snippet } from 'svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { load, save } from '@arbitrary-ui/core/input/storage';

	let {
		id,
		title,
		icon,
		actions,
		children
	}: {
		/** Names the remembered state. */
		id: string;
		title: string;
		icon?: Snippet;
		/** Buttons at the heading's right end, outside the fold toggle. */
		actions?: Snippet;
		children: Snippet;
	} = $props();

	const key = untrack(() => `arbitrary-ui:sidebar:${id}`);
	let open = $state(load(key) !== 'closed');
	$effect(() => save(key, open ? 'open' : 'closed'));
</script>

<section aria-label={title}>
	<h2
		class="flex items-center px-1 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase"
	>
		<button
			class="flex flex-1 shrink-0 items-center gap-1.5 rounded px-1 py-0.5 text-left whitespace-nowrap uppercase hover:text-ink-soft"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<IconChevronRight
				class="size-3 shrink-0 transition-transform {open ? 'rotate-90' : ''}"
				aria-hidden="true"
			/>
			{@render icon?.()}
			{title}
		</button>
		{#if open}{@render actions?.()}{/if}
	</h2>
	{#if open}{@render children()}{/if}
</section>
