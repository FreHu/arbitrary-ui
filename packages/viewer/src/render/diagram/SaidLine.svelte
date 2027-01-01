<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Says a thing about a file under its name, in the list of an export's files. */
	let {
		warn,
		inset,
		children
	}: {
		/** Marks what whoever sends the file should look at twice. */
		warn: boolean;
		/** Holds how far in the file's name starts. */
		inset: string;
		children: Snippet;
	} = $props();
</script>

<p
	class={['said', { warn }]}
	style:--inset={inset}
>
	{@render children()}
</p>

<style>
	@layer reset, base, components;
	@layer components {
		.said {
			padding-inline: var(--inset) 0.5rem;
			padding-bottom: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			overflow-wrap: anywhere;
			&.warn {
				color: var(--color-warn);
			}
		}
	}
</style>
