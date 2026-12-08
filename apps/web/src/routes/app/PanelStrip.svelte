<!-- Shows a panel's strip above it: its name, its own tools (Files: how the folder shows, New file),
     then its buttons (PanelControls). The editor has a strip of its own (its tabs), which takes the
     buttons at its end. -->
<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import PanelControls from './PanelControls.svelte';

	let {
		tools,
		...controls
	}: ComponentProps<typeof PanelControls> & {
		/** Holds the panel's own tools, after its name. */
		tools?: Snippet;
	} = $props();
</script>

<div class="panel-strip">
	<!-- A panel with tools of its own (Files) is plain from them: its name would only take their room.
	     Its pane keeps the name for screen readers. -->
	{#if !tools}<span class="caps-title">{controls.name}</span>{/if}
	{#if tools}<div class="tools">{@render tools()}</div>{/if}
	<PanelControls {...controls} />
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.panel-strip {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.375rem 0.5rem;
			min-height: 2.25rem;
			padding: 0.25rem 0.25rem 0.25rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
			flex: none;
		}
		.tools {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.375rem;
		}
	}
</style>
