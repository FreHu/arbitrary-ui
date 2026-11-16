<script lang="ts">
	import type { FenceProps } from '@arbitrary-ui/viewer/plugins';
	import Flowchart from './Flowchart.svelte';
	import { readMermaid } from './mermaid';
	import SequenceDiagram from './SequenceDiagram.svelte';

	/** A ```mermaid block this plugin reads (mermaid.ts), drawn; the viewer shows any other as code. */
	let { code }: FenceProps = $props();

	const read = $derived(readMermaid(code));
</script>

{#if read?.kind === 'flowchart'}
	<Flowchart chart={read.chart} />
{:else if read?.kind === 'sequence'}
	<SequenceDiagram diagram={read.diagram} />
{/if}
