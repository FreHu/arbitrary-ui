<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import IconInfo from '~icons/lucide/info';

	/**
	 * Shows a pane with nothing in it yet, saying what will be there: a large badge, its explanation under
	 * it, both centered. `icon` is the badge (information by default).
	 */
	let {
		icon: Icon = IconInfo,
		children
	}: {
		icon?: Component<{ class?: string }>;
		children: Snippet;
	} = $props();
</script>

<div class="empty-pane">
	<span
		class="badge"
		aria-hidden="true"
	>
		<Icon class="badge-icon" />
	</span>
	<p>{@render children()}</p>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.empty-pane {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 1rem;
			height: 100%;
			padding: 2rem;
			text-align: center;
			color: var(--color-muted);
		}
		.badge {
			display: flex;
			align-items: center;
			justify-content: center;
			width: 4rem;
			height: 4rem;
			border-radius: 50%;
			background-color: var(--color-tint);
		}
		.badge :global(.badge-icon) {
			width: 2rem;
			height: 2rem;
		}
		p {
			max-width: 22rem;
			margin: 0;
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
		}
	}
</style>
