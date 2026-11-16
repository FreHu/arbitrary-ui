<script lang="ts">
	import { getAllContexts } from 'svelte';
	import type { FenceProps } from '../plugins';

	/** A plugin's drawing of a fenced block, in specs: what it was given, and whether the page's context reached it. */
	let { code, lang }: FenceProps = $props();
	const context = getAllContexts().size > 0;
</script>

<output
	class="fence-testing"
	data-context={context}>{lang}: {code}</output
>
