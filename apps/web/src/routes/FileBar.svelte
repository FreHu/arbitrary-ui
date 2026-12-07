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
	<!-- Beside the name it acts on: one word, its full meaning in the name and tooltip. -->
	<button
		class="switch"
		title={showText ? 'Show the page made of it' : 'Show the file as written'}
		aria-label={showText ? 'Show the page' : 'Show the file'}
		onclick={() => (showText = !showText)}
	>
		{showText ? 'Hide' : 'Show'}
	</button>
	{#if example}
		<a
			class="link open"
			href="{resolve('/app')}?example={example}"
		>
			Open this in the app
		</a>
	{/if}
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
		/* At the bar's end. */
		.open {
			margin-left: auto;
			padding: 0.125rem 0.5rem;
		}
		/* Small, after the file's name: a word that reads as a link. */
		.switch {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-accent);
			@media (hover: hover) {
				&:hover {
					text-decoration: underline;
				}
			}
		}
	}
</style>
