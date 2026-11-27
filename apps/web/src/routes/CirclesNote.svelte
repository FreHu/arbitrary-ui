<script lang="ts">
	// Shows the landing page's last circle as the app reads it: the Markdown note that holds the five
	// circles above, in the real viewer, its tables of records as cards by the note's options; the bar
	// over it shows the note as written instead, colored, the two cross-fading as the demo's do.
	import { parseAui } from '@arbitrary-ui/core/infer/aui';
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import { onMount } from 'svelte';
	import CodeText from './CodeText.svelte';
	import CrossFade from './CrossFade.svelte';
	import { NOTE, NOTE_OPTIONS, NOTE_NAME } from './descent';
	import FileBar from './FileBar.svelte';

	/** Holds the page's light or dark, read before the viewer sets its own on the html element. */
	let mode = $state<'light' | 'dark'>();
	let ready = $state(false);
	let showText = $state(false);
	onMount(() => {
		const theme = document.documentElement.dataset.theme;
		mode = theme === 'dark' || theme === 'light' ? theme : undefined;
		ready = true;
	});

	const doc = $derived<ViewerDoc>({
		text: NOTE,
		name: NOTE_NAME,
		auiOptions: parseAui(NOTE_OPTIONS).auiOptions,
		css: '',
		format: {},
		theme: '',
		language: 'en',
		// The page around it is the brand.
		brand: false,
		mode
	});
</script>

<div class="note-box">
	<FileBar
		name={NOTE_NAME}
		bind:showText
	/>
	<div class="stage">
		<CrossFade {showText}>
			{#snippet page()}
				<div class="inset">
					{#if ready}
						<Viewer {doc} />
					{/if}
				</div>
			{/snippet}
			{#snippet file()}
				<pre class="inset text"><CodeText
						text={NOTE}
						lang="markdown"
					/></pre>
			{/snippet}
		</CrossFade>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.note-box {
			overflow: hidden;
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
		}
		.stage {
			height: 46rem;
		}
		.inset {
			padding: 1rem;
		}
		.text {
			margin: 0;
			font-family: var(--font-mono);
			font-size: var(--text-sm);
			line-height: 1.6;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
		}
	}
</style>
