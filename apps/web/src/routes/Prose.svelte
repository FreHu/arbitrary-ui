<script lang="ts">
	// A line of the site's copy, with what sits between backticks shown as code: `<arbitrary-ui>`.
	let { text }: { text: string } = $props();

	const parts = $derived(text.split(/(`[^`]+`)/));
	const CODE = 'rounded bg-tint px-1 py-0.5 font-mono text-[0.9em] text-ink';
</script>

<!-- One line: a line break inside <code> would show as a space in it. -->
<!-- prettier-ignore -->
{#each parts as part, i (i)}{#if part.length > 1 && part.startsWith('`') && part.endsWith('`')}<code class={CODE}>{part.slice(1, -1)}</code>{:else}{part}{/if}{/each}
