<script lang="ts">
	import type { FenceProps } from '@arbitrary-ui/viewer/plugins';
	import Flowchart from './Flowchart.svelte';
	import { readMermaid } from './mermaid';

	/** A ```mermaid block this plugin reads (mermaid.ts), drawn; the viewer shows any other as code. */
	let { code }: FenceProps = $props();

	const chart = $derived(readMermaid(code));
</script>

{#if chart}
	<Flowchart {chart} />
{/if}
