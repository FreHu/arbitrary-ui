<script lang="ts">
	// Shows a line of the site's copy, with what sits between backticks shown as code: `<arbitrary-ui>`.
	let { text }: { text: string } = $props();

	const parts = $derived(text.split(/(`[^`]+`)/));
</script>

<!-- One line: a line break inside <code> would show as a space in it. -->
<!-- prettier-ignore -->
{#each parts as part, i (i)}{#if part.length > 1 && part.startsWith('`') && part.endsWith('`')}<code class="code">{part.slice(1, -1)}</code>{:else}{part}{/if}{/each}

<style>
	@layer reset, base, components;
	@layer components {
		.code {
			padding: 0.125rem 0.25rem;
			border-radius: var(--radius-sm);
			background-color: var(--color-tint);
			font-family: var(--font-mono);
			font-size: 0.9em;
			color: var(--color-ink);
		}
	}
</style>
