<script lang="ts">
	// Shows the landing page's last circle as read in the app: the Markdown note that holds the five
	// circles above, in the <arbitrary-ui> tag, its tables of records as cards by the note's options;
	// the bar over it shows the note as written instead, colored, the two cross-fading as the demo's do.
	import CodeText from './CodeText.svelte';
	import CrossFade from './CrossFade.svelte';
	import { NOTE, NOTE_OPTIONS, NOTE_NAME } from './descent';
	import FileBar from './FileBar.svelte';
	import TagView from './TagView.svelte';

	let showText = $state(false);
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
					<TagView
						text={NOTE}
						name={NOTE_NAME}
						options={NOTE_OPTIONS}
					/>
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
