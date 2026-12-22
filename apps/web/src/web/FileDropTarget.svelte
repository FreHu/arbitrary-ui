<script lang="ts">
	// Takes files dropped anywhere in the window, and shows where they go while they're dragged over it.
	/** Tells whether a drag carries files, not text or a link. */
	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

	let {
		label,
		ondrop
	}: {
		/** Says what dropping does, over the page while files are dragged. */
		label: string;
		/** Receives the drop's data, in the drop event itself: its items can't be read after it. */
		ondrop: (data: DataTransfer) => void;
	} = $props();

	let dragging = $state(false);
</script>

<svelte:window
	ondragover={(e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dragging = true;
	}}
	ondragleave={(e) => {
		if (!e.relatedTarget) dragging = false;
	}}
	ondrop={(e) => {
		dragging = false;
		if (!hasFiles(e) || !e.dataTransfer) return;
		e.preventDefault();
		ondrop(e.dataTransfer);
	}}
/>

{#if dragging}
	<div class="drop-target">{label}</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.drop-target {
			pointer-events: none;
			position: fixed;
			inset: 0.75rem;
			z-index: 50;
			display: flex;
			align-items: center;
			justify-content: center;
			border: 2px dashed var(--color-accent-solid);
			border-radius: var(--radius-xl);
			background-color: color-mix(
				in oklab,
				var(--color-accent-soft) 80%,
				transparent
			);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: var(--weight-medium);
			color: var(--color-accent);
		}
	}
</style>
