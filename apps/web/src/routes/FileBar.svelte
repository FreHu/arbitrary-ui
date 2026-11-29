<script lang="ts">
	// Shows the bar over a live viewer on the site's pages: the file's name, where it opens in the app,
	// and a switch between the page the viewer makes of it and the file as written.
	import { resolve } from '$app/paths';
	import IconFile from '~icons/lucide/file';

	let {
		name,
		showText = $bindable(false),
		example
	}: {
		name: string;
		showText?: boolean;
		/** Names the app's example the file is, which a link opens in the app. */
		example?: string;
	} = $props();
</script>

<div class="file-bar">
	<IconFile class="file-icon" />
	<span class="file-name">{name}</span>
	{#if example}
		<a
			class="link open"
			href="{resolve('/app')}?example={example}"
		>
			Open this in the app
		</a>
	{/if}
	<button
		class="switch"
		aria-pressed={showText}
		onclick={() => (showText = !showText)}
	>
		{showText ? 'Show the page' : 'Show the file'}
	</button>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.file-bar {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.375rem 1rem;
			border-bottom: 1px solid var(--color-line-faint);
			/* The box's own surface, as the tabs above it have. */
			background-color: var(--color-surface);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.file-bar :global(.file-icon) {
			width: 1rem;
			height: 1rem;
			color: var(--color-muted);
		}
		.file-name {
			font-family: var(--font-mono);
		}
		/* At the bar's end, the link first, then the switch. */
		.open {
			margin-left: auto;
			padding: 0.125rem 0.5rem;
		}
		.switch {
			margin-left: auto;
			.open ~ & {
				margin-left: 0;
			}
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-md);
			color: var(--color-accent);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
	}
</style>
