<!-- Shows a panel's strip above it: its name, then its buttons (PanelControls). The editor has a strip
     of its own (its tabs), which takes the buttons at its end. -->
<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import PanelControls from './PanelControls.svelte';

	let props: ComponentProps<typeof PanelControls> = $props();
</script>

<div class="panel-strip">
	<span class="name">{props.name}</span>
	<PanelControls {...props} />
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.panel-strip {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			min-height: 2.25rem;
			padding: 0 0.25rem 0 0.75rem;
			border-bottom: 1px solid var(--color-line);
			flex: none;
		}
		.name {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 600;
			letter-spacing: 0.04em;
			text-transform: uppercase;
			color: var(--color-muted);
		}
	}
</style>
